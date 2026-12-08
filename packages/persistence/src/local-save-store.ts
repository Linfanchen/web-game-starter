import type { SaveMigratorPort, SaveStorePort, StoragePort } from '@wgs/contracts';

export type StorageLike = StoragePort;

interface SaveEnvelope<TData> {
  readonly schemaVersion: number;
  /** Monotonic write revision. Missing on legacy V1.3.0 envelopes. */
  readonly revision?: number;
  readonly savedAt: number;
  readonly data: TData;
}

export type SaveMigrator<TData> = SaveMigratorPort<TData>;

interface ParsedCandidate {
  readonly raw: string;
  readonly envelope: SaveEnvelope<unknown>;
  readonly key: 'primary' | 'pending';
}

/** Versioned local save storage with revision-aware recovery for interrupted writes. */
export class LocalSaveStore implements SaveStorePort {
  constructor(
    private readonly storage: StorageLike,
    private readonly now: () => number = Date.now,
  ) {}

  save<TData>(key: string, data: TData, schemaVersion = 1): void {
    this.validateKey(key);
    this.validateVersion(schemaVersion);
    if (data === undefined) throw new Error('Save data cannot be undefined.');

    const savedAt = this.now();
    if (!Number.isFinite(savedAt)) throw new Error('Save timestamp must be finite.');

    const primary = this.parseEnvelope(this.storage.getItem(key));
    const pending = this.parseEnvelope(this.storage.getItem(this.pendingKey(key)));
    const previousRevision = Math.max(primary?.revision ?? 0, pending?.revision ?? 0);
    const revision = previousRevision + 1;
    if (!Number.isSafeInteger(revision)) throw new Error('Save revision exceeded the safe integer range.');

    const envelope: SaveEnvelope<TData> = { schemaVersion, revision, savedAt, data };
    const serialized = JSON.stringify(envelope);
    if (serialized === undefined) throw new Error('Save data could not be serialized.');

    const pendingKey = this.pendingKey(key);
    // Write-ahead protocol: if primary replacement fails, the higher revision remains recoverable.
    this.storage.setItem(pendingKey, serialized);
    this.storage.setItem(key, serialized);
    this.storage.removeItem(pendingKey);
  }

  load<TData>(
    key: string,
    expectedVersion: number,
    migrate?: SaveMigrator<TData>,
  ): TData | null {
    this.validateKey(key);
    this.validateVersion(expectedVersion);

    const primaryRaw = this.storage.getItem(key);
    const pendingRaw = this.storage.getItem(this.pendingKey(key));
    const candidates: ParsedCandidate[] = [];
    const primaryEnvelope = this.parseEnvelope(primaryRaw);
    const pendingEnvelope = this.parseEnvelope(pendingRaw);
    if (primaryRaw !== null && primaryEnvelope) candidates.push({ raw: primaryRaw, envelope: primaryEnvelope, key: 'primary' });
    if (pendingRaw !== null && pendingEnvelope) candidates.push({ raw: pendingRaw, envelope: pendingEnvelope, key: 'pending' });

    // Highest revision wins; savedAt is a legacy/tie-breaker. Prefer primary on a complete tie.
    candidates.sort((left, right) =>
      (right.envelope.revision ?? 0) - (left.envelope.revision ?? 0) ||
      right.envelope.savedAt - left.envelope.savedAt ||
      (left.key === 'primary' ? -1 : 1),
    );

    const selected = candidates[0];
    if (!selected) return null;
    const decoded = this.decodeEnvelope<TData>(selected.envelope, expectedVersion, migrate);
    if (!decoded.valid) return null;

    const pendingKey = this.pendingKey(key);
    if (selected.key === 'pending') {
      // A newer pending revision represents a write interrupted before primary replacement.
      // Return the data even if repair fails; the pending copy remains available for next load.
      try {
        this.storage.setItem(key, selected.raw);
        this.storage.removeItem(pendingKey);
      } catch {
        // Recovery is best-effort; never hide a readable save because repair failed.
      }
    } else if (pendingRaw !== null && (!pendingEnvelope || (pendingEnvelope.revision ?? 0) <= (selected.envelope.revision ?? 0))) {
      try {
        this.storage.removeItem(pendingKey);
      } catch {
        // Stale pending cleanup is best-effort.
      }
    }

    return decoded.data;
  }

  remove(key: string): void {
    this.validateKey(key);
    this.storage.removeItem(key);
    this.storage.removeItem(this.pendingKey(key));
  }

  private decodeEnvelope<TData>(
    envelope: SaveEnvelope<unknown>,
    expectedVersion: number,
    migrate?: SaveMigrator<TData>,
  ): { valid: true; data: TData } | { valid: false } {
    if (envelope.schemaVersion === expectedVersion) {
      return { valid: true, data: envelope.data as TData };
    }
    if (envelope.schemaVersion > expectedVersion || !migrate) return { valid: false };

    try {
      const migrated = migrate(envelope.data, envelope.schemaVersion);
      return migrated == null ? { valid: false } : { valid: true, data: migrated };
    } catch {
      return { valid: false };
    }
  }

  private parseEnvelope(raw: string | null): SaveEnvelope<unknown> | null {
    if (raw === null) return null;
    try {
      const value: unknown = JSON.parse(raw);
      if (typeof value !== 'object' || value === null) return null;
      const envelope = value as Partial<SaveEnvelope<unknown>>;
      if (!Number.isInteger(envelope.schemaVersion) || (envelope.schemaVersion ?? 0) < 1) return null;
      if (typeof envelope.savedAt !== 'number' || !Number.isFinite(envelope.savedAt)) return null;
      if (Object.prototype.hasOwnProperty.call(envelope, 'revision') &&
          (!Number.isSafeInteger(envelope.revision) || (envelope.revision ?? 0) < 1)) return null;
      if (!Object.prototype.hasOwnProperty.call(envelope, 'data')) return null;
      return envelope as SaveEnvelope<unknown>;
    } catch {
      return null;
    }
  }

  private pendingKey(key: string): string {
    return `${key}.__pending`;
  }

  private validateKey(key: string): void {
    if (!key.trim()) throw new Error('Save key cannot be empty.');
  }

  private validateVersion(version: number): void {
    if (!Number.isInteger(version) || version < 1) {
      throw new Error('Save schema version must be a positive integer.');
    }
  }
}
