import type { AssetDescriptor, AssetLoaderPort } from '@wgs/contracts';

interface AssetRecord<TLoadedAsset> {
  readonly descriptor: AssetDescriptor;
  references: number;
  state: 'loading' | 'loaded' | 'unloading';
  readonly loadPromise: Promise<TLoadedAsset>;
  value?: TLoadedAsset;
  unloadPromise?: Promise<void>;
}

export interface AssetLease<TLoadedAsset = unknown> {
  readonly assetId: string;
  /** The exact runtime resource loaded by the configured AssetLoaderPort. */
  readonly value: TLoadedAsset;
  /** Repeated calls share one operation/result, including unload failure. Other leases retain ownership. */
  release(): Promise<void>;
}

export interface AssetBundle {
  readonly id: string;
  readonly assets: readonly AssetDescriptor[];
}

export interface AssetBundleLease<TLoadedAsset = unknown> {
  readonly bundleId: string;
  /** Returns a loaded resource owned by this bundle lease. */
  get(assetId: string): TLoadedAsset;
  /** Closes access immediately; repeated calls await the same cleanup and retain its errors. */
  release(): Promise<void>;
}

/**
 * Engine-neutral, reference-counted asset lifetime manager.
 * The injected loader decides how an asset is loaded and destroyed; leases expose its loaded value.
 */
export class AssetManager<TLoadedAsset = unknown> {
  private readonly records = new Map<string, AssetRecord<TLoadedAsset>>();
  private disposed = false;
  private disposeOperation?: Promise<void>;

  constructor(private readonly loader: AssetLoaderPort<TLoadedAsset>) {}

  async acquire(asset: AssetDescriptor): Promise<AssetLease<TLoadedAsset>> {
    this.assertActive();
    this.validateDescriptor(asset);

    let record = this.records.get(asset.id);
    if (record?.state === 'unloading') {
      await record.unloadPromise;
      return this.acquire(asset);
    }

    if (record && !this.isSameAsset(record.descriptor, asset)) {
      throw new Error(`Asset id "${asset.id}" is already registered with a different descriptor.`);
    }

    if (!record) {
      const descriptor = Object.freeze({
        ...asset,
        metadata: asset.metadata ? Object.freeze({ ...asset.metadata }) : undefined,
      });
      const loadPromise = Promise.resolve().then(async () => {
        const value = await this.loader.load(descriptor);
        createdRecord.value = value;
        return value;
      });
      const createdRecord: AssetRecord<TLoadedAsset> = {
        descriptor,
        references: 0,
        state: 'loading',
        loadPromise,
      };
      record = createdRecord;
      this.records.set(asset.id, record);
    }

    record.references += 1;
    try {
      await record.loadPromise;
      if (this.disposed) {
        throw new Error('AssetManager was disposed while an asset was loading.');
      }
      record.state = 'loaded';
    } catch (error) {
      record.references = Math.max(0, record.references - 1);
      if (record.references === 0 && this.records.get(asset.id) === record) {
        this.records.delete(asset.id);
      }
      throw error;
    }

    let releaseOperation: Promise<void> | undefined;
    return {
      assetId: asset.id,
      value: record.value as TLoadedAsset,
      // Publish before any loader hook runs, including reentrant calls to release().
      release: () =>
        (releaseOperation ??= Promise.resolve().then(() => this.releaseRecord(record!))),
    };
  }

  async acquireBundle(bundle: AssetBundle): Promise<AssetBundleLease<TLoadedAsset>> {
    this.assertActive();
    if (!bundle.id.trim()) throw new Error('Asset bundle id cannot be empty.');
    const ids = bundle.assets.map((asset) => asset.id);
    if (new Set(ids).size !== ids.length) {
      throw new Error(`Asset bundle "${bundle.id}" contains duplicate asset ids.`);
    }

    // Start all bundle loads together, then wait for every result so rollback also
    // releases resources whose load completed after another asset had already failed.
    const results = await Promise.allSettled(bundle.assets.map((asset) => this.acquire(asset)));
    const leases = results.flatMap((result) =>
      result.status === 'fulfilled' ? [result.value] : [],
    );
    const failures = results.flatMap((result) =>
      result.status === 'rejected' ? [result.reason] : [],
    );
    if (failures.length > 0) {
      try {
        await this.releaseAll(leases);
      } catch (releaseError) {
        failures.push(releaseError);
      }
      if (failures.length === 1) throw failures[0];
      throw new AggregateError(
        failures,
        `Asset bundle "${bundle.id}" failed to acquire and roll back.`,
      );
    }

    let released = false;
    let releaseOperation: Promise<void> | undefined;
    const leaseById = new Map(leases.map((lease) => [lease.assetId, lease]));
    return {
      bundleId: bundle.id,
      get: (assetId: string): TLoadedAsset => {
        if (released) throw new Error(`Asset bundle "${bundle.id}" has already been released.`);
        const lease = leaseById.get(assetId);
        if (!lease) throw new Error(`Asset "${assetId}" is not part of bundle "${bundle.id}".`);
        return lease.value;
      },
      release: () => {
        if (!releaseOperation) {
          released = true;
          releaseOperation = Promise.resolve().then(() => this.releaseAll(leases));
        }
        return releaseOperation;
      },
    };
  }

  dispose(): Promise<void> {
    if (this.disposeOperation) return this.disposeOperation;
    if (this.disposed) return Promise.resolve();
    this.disposed = true;
    const operation = this.performDispose();
    this.disposeOperation = operation;
    return operation;
  }

  get loadedAssetCount(): number {
    return [...this.records.values()].filter((record) => record.state === 'loaded').length;
  }

  get referenceCount(): number {
    return [...this.records.values()].reduce((total, record) => total + record.references, 0);
  }

  private async performDispose(): Promise<void> {
    const records = [...this.records.values()].reverse();
    const errors: unknown[] = [];

    for (const record of records) {
      try {
        const value = await record.loadPromise;
        if (record.state !== 'unloading') {
          record.state = 'unloading';
          const unloadPromise = Promise.resolve().then(() =>
            this.loader.unload(record.descriptor, value),
          );
          record.unloadPromise = unloadPromise;
          await unloadPromise;
        } else {
          await record.unloadPromise;
        }
      } catch (error) {
        errors.push(error);
      }
    }

    this.records.clear();
    if (errors.length > 0) throw new AggregateError(errors, 'One or more assets failed to unload.');
  }

  private async releaseRecord(record: AssetRecord<TLoadedAsset>): Promise<void> {
    if (record.references <= 0) return;
    record.references -= 1;
    if (record.references > 0) return;

    if (record.state === 'loading') await record.loadPromise;
    if (record.references > 0) return;

    if (record.state === 'unloading') {
      await record.unloadPromise;
      return;
    }

    record.state = 'unloading';
    const unloadPromise = Promise.resolve().then(() =>
      this.loader.unload(record.descriptor, record.value as TLoadedAsset),
    );
    record.unloadPromise = unloadPromise;
    try {
      await unloadPromise;
      if (this.records.get(record.descriptor.id) === record) {
        this.records.delete(record.descriptor.id);
      }
    } catch (error) {
      // Keep a zero-reference loaded record so a later acquire can reuse it safely.
      record.state = 'loaded';
      record.unloadPromise = undefined;
      throw error;
    }
  }

  private async releaseAll(leases: readonly AssetLease<TLoadedAsset>[]): Promise<void> {
    const errors: unknown[] = [];
    for (const lease of [...leases].reverse()) {
      try {
        await lease.release();
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.length > 0)
      throw new AggregateError(errors, 'One or more asset leases failed to release.');
  }

  private validateDescriptor(asset: AssetDescriptor): void {
    if (!asset.id.trim()) throw new Error('Asset id cannot be empty.');
    if (!asset.type.trim()) throw new Error(`Asset "${asset.id}" type cannot be empty.`);
    if (!asset.source.trim()) throw new Error(`Asset "${asset.id}" source cannot be empty.`);
  }

  private isSameAsset(left: AssetDescriptor, right: AssetDescriptor): boolean {
    return (
      left.type === right.type &&
      left.source === right.source &&
      JSON.stringify(left.metadata ?? {}) === JSON.stringify(right.metadata ?? {})
    );
  }

  private assertActive(): void {
    if (this.disposed) throw new Error('AssetManager has been disposed.');
  }
}
