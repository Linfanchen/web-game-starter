import { describe, expect, it, vi } from 'vitest';
import { AssetManager } from './asset-manager.js';

function deferred() {
  let resolve!: () => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<void>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

const texture = { id: 'ui.atlas', type: 'texture-atlas', source: '/assets/ui.json' } as const;

describe('AssetManager', () => {
  it.each(['asset', 'bundle'] as const)(
    'keeps concurrent %s releases pending until unloading finishes',
    async (kind) => {
      const gate = deferred();
      const entered = deferred();
      const unload = vi.fn(() => {
        entered.resolve();
        return gate.promise;
      });
      const manager = new AssetManager({ load: async () => undefined, unload });
      const lease =
        kind === 'asset'
          ? await manager.acquire(texture)
          : await manager.acquireBundle({ id: 'level', assets: [texture] });
      const first = lease.release();
      const second = lease.release();
      let completed = false;
      const observed = second.then(() => {
        completed = true;
      });
      try {
        if ('get' in lease) expect(() => lease.get(texture.id)).toThrow('already been released');
        await entered.promise;
        await Promise.resolve();
        expect(completed).toBe(false);
        expect(second).toBe(first);
      } finally {
        gate.resolve();
        await Promise.all([first, second, observed]);
      }
      expect(lease.release()).toBe(first);
      expect(unload).toHaveBeenCalledTimes(1);
      expect(manager.referenceCount).toBe(0);
      expect(manager.loadedAssetCount).toBe(0);
    },
  );

  it.each([
    ['asset', 'sync'],
    ['asset', 'async'],
    ['bundle', 'sync'],
    ['bundle', 'async'],
  ] as const)(
    'retains %s release failure after a %s unload error for concurrent and later callers',
    async (kind, timing) => {
      const failure = new Error('unload failed');
      const gate = deferred();
      const unload = vi.fn(() => {
        if (timing === 'sync') throw failure;
        return gate.promise;
      });
      const manager = new AssetManager({ load: async () => undefined, unload });
      const lease =
        kind === 'asset'
          ? await manager.acquire(texture)
          : await manager.acquireBundle({ id: 'level', assets: [texture] });
      const first = lease.release();
      const second = lease.release();
      const settled = Promise.allSettled([first, second]);
      if (timing === 'async') gate.reject(failure);
      const results = await settled;
      expect(results[0].status).toBe('rejected');
      expect(results[1].status).toBe('rejected');
      if (results[0].status !== 'rejected' || results[1].status !== 'rejected')
        throw new Error('Release lost its failure.');
      expect(results[1].reason).toBe(results[0].reason);
      if (kind === 'asset') expect(results[0].reason).toBe(failure);
      else expect((results[0].reason as AggregateError).errors).toEqual([failure]);
      expect(second).toBe(first);
      const later = lease.release();
      expect(later).toBe(first);
      await expect(later).rejects.toBe(results[0].reason);
      expect(unload).toHaveBeenCalledTimes(1);
      expect(manager.referenceCount).toBe(0);
    },
  );

  it.each(['asset', 'bundle'] as const)(
    'publishes the %s release operation before reentrant loader hooks',
    async (kind) => {
      let reentered: Promise<void> | undefined;
      const unload = vi.fn(() => {
        reentered = lease.release();
      });
      const manager = new AssetManager({ load: async () => undefined, unload });
      const lease =
        kind === 'asset'
          ? await manager.acquire(texture)
          : await manager.acquireBundle({ id: 'level', assets: [texture] });
      const operation = lease.release();
      await operation;
      expect(reentered).toBe(operation);
      expect(unload).toHaveBeenCalledTimes(1);
    },
  );

  it('continues releasing a bundle after an unload failure and recovers the resource through a new lease', async () => {
    const other = { id: 'other', type: 'image', source: '/other.png' };
    const failure = new Error('other unload failed');
    const calls: string[] = [];
    const load = vi.fn(async () => ({}));
    let fail = true;
    const manager = new AssetManager({
      load,
      unload: (asset) => {
        calls.push(asset.id);
        if (asset.id === 'other' && fail) throw failure;
      },
    });
    const lease = await manager.acquireBundle({ id: 'level', assets: [texture, other] });
    let thrown: unknown;
    try {
      await lease.release();
    } catch (error) {
      thrown = error;
    }
    expect(calls).toEqual(['other', texture.id]);
    expect(thrown).toBeInstanceOf(AggregateError);
    expect((thrown as AggregateError).errors).toEqual([failure]);
    await expect(lease.release()).rejects.toBe(thrown);
    expect(calls).toHaveLength(2);
    expect(manager.referenceCount).toBe(0);
    expect(manager.loadedAssetCount).toBe(1);
    fail = false;
    const retry = await manager.acquire(other);
    expect(load).toHaveBeenCalledTimes(2);
    await retry.release();
    expect(calls).toEqual(['other', texture.id, 'other']);
    expect(manager.loadedAssetCount).toBe(0);
  });

  it.each(['lease-first', 'manager-first'] as const)(
    'shares underlying unloading with manager disposal: %s',
    async (order) => {
      const gate = deferred();
      const entered = deferred();
      const unload = vi.fn(() => {
        entered.resolve();
        return gate.promise;
      });
      const manager = new AssetManager({ load: async () => undefined, unload });
      const lease = await manager.acquire(texture);
      const first = order === 'lease-first' ? lease.release() : manager.dispose();
      await entered.promise;
      const second = order === 'lease-first' ? manager.dispose() : lease.release();
      let completed = false;
      const observed = Promise.all([first, second]).then(() => {
        completed = true;
      });
      try {
        await Promise.resolve();
        expect(completed).toBe(false);
      } finally {
        gate.resolve();
        await observed;
      }
      expect(unload).toHaveBeenCalledTimes(1);
      expect(manager.referenceCount).toBe(0);
      expect(manager.loadedAssetCount).toBe(0);
    },
  );

  it('deduplicates concurrent loads and unloads after the final lease releases', async () => {
    const load = vi.fn(async () => undefined);
    const unload = vi.fn(async () => undefined);
    const manager = new AssetManager({ load, unload });

    const [first, second] = await Promise.all([manager.acquire(texture), manager.acquire(texture)]);
    expect(load).toHaveBeenCalledTimes(1);
    expect(manager.referenceCount).toBe(2);

    await first.release();
    expect(unload).not.toHaveBeenCalled();
    await second.release();
    expect(unload).toHaveBeenCalledTimes(1);
    expect(manager.loadedAssetCount).toBe(0);
  });

  it('releases already-acquired assets if a bundle load fails', async () => {
    const manager = new AssetManager({
      load: async (asset) => {
        if (asset.id === 'broken') throw new Error('load failed');
      },
      unload: vi.fn(async () => undefined),
    });
    await expect(
      manager.acquireBundle({
        id: 'level-1',
        assets: [texture, { id: 'broken', type: 'image', source: '/broken.png' }],
      }),
    ).rejects.toThrow('load failed');
    expect(manager.referenceCount).toBe(0);
  });

  it('unloads once after concurrent leases are released', async () => {
    const unload = vi.fn(async () => undefined);
    const manager = new AssetManager({ load: async () => undefined, unload });
    const [first, second] = await Promise.all([manager.acquire(texture), manager.acquire(texture)]);
    await Promise.all([first.release(), second.release()]);
    expect(unload).toHaveBeenCalledTimes(1);
  });

  it('shares the in-flight dispose operation', async () => {
    let finishUnload!: () => void;
    const unloadGate = new Promise<void>((resolve) => {
      finishUnload = resolve;
    });
    const manager = new AssetManager({
      load: async () => undefined,
      unload: async () => unloadGate,
    });
    await manager.acquire(texture);
    const first = manager.dispose();
    const second = manager.dispose();
    expect(first).toBe(second);
    finishUnload();
    await Promise.all([first, second]);
  });

  it('rejects reuse of an asset id with a different descriptor', async () => {
    const manager = new AssetManager({
      load: async () => undefined,
      unload: async () => undefined,
    });
    const lease = await manager.acquire(texture);
    await expect(manager.acquire({ ...texture, source: '/other.json' })).rejects.toThrow(
      'different descriptor',
    );
    await lease.release();
  });

  it('rejects an in-flight acquisition when disposal begins and unloads the loaded asset', async () => {
    let finishLoad!: () => void;
    const loadGate = new Promise<void>((resolve) => {
      finishLoad = resolve;
    });
    const unload = vi.fn(async () => undefined);
    const manager = new AssetManager({ load: async () => loadGate, unload });
    const acquisition = manager.acquire(texture);
    const disposal = manager.dispose();
    finishLoad();
    await expect(acquisition).rejects.toThrow('disposed while an asset was loading');
    await disposal;
    expect(unload).toHaveBeenCalledTimes(1);
  });

  it('is idempotently disposable and rejects new acquisitions after disposal', async () => {
    const unload = vi.fn(async () => undefined);
    const manager = new AssetManager({ load: async () => undefined, unload });
    await manager.acquire(texture);
    await manager.dispose();
    await manager.dispose();
    expect(unload).toHaveBeenCalledTimes(1);
    await expect(manager.acquire(texture)).rejects.toThrow('disposed');
  });
});

it('exposes the loaded resource through a typed lease and passes it to unload', async () => {
  const resource = { textureKey: 'ui-atlas' };
  const unloaded: unknown[] = [];
  const manager = new AssetManager<typeof resource>({
    load: async () => resource,
    unload: async (_asset, loaded) => {
      unloaded.push(loaded);
    },
  });

  const lease = await manager.acquire(texture);
  expect(lease.value).toBe(resource);
  await lease.release();
  expect(unloaded).toEqual([resource]);
});

it('exposes bundle resources by asset id and prevents access after release', async () => {
  const manager = new AssetManager<{ id: string }>({
    load: async (asset) => ({ id: asset.id }),
    unload: async () => undefined,
  });
  const bundle = await manager.acquireBundle({ id: 'level-1', assets: [texture] });

  expect(bundle.get('ui.atlas')).toEqual({ id: 'ui.atlas' });
  expect(() => bundle.get('missing')).toThrow('not part of bundle');
  await bundle.release();
  expect(() => bundle.get('ui.atlas')).toThrow('already been released');
});

it('loads bundle assets concurrently and rolls back all successful acquisitions on failure', async () => {
  let loadCount = 0;
  let markBothStarted!: () => void;
  const bothStarted = new Promise<void>((resolve) => {
    markBothStarted = resolve;
  });
  let releaseLoads!: () => void;
  const gate = new Promise<void>((resolve) => {
    releaseLoads = resolve;
  });
  const unloaded: string[] = [];
  const manager = new AssetManager<{ id: string }>({
    load: async (asset) => {
      loadCount += 1;
      if (loadCount === 2) markBothStarted();
      await gate;
      if (asset.id === 'broken') throw new Error('broken asset');
      return { id: asset.id };
    },
    unload: async (_asset, loaded) => {
      unloaded.push(loaded.id);
    },
  });

  const acquisition = manager.acquireBundle({
    id: 'parallel-level',
    assets: [texture, { id: 'broken', type: 'image', source: '/broken.png' }],
  });
  await bothStarted;
  expect(loadCount).toBe(2);
  releaseLoads();
  await expect(acquisition).rejects.toThrow('broken asset');
  expect(unloaded).toEqual(['ui.atlas']);
  expect(manager.referenceCount).toBe(0);
});
