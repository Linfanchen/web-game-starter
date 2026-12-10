import { SaveSchemaVersionError, type SaveMigratorPort } from '@wgs/contracts';
import { decodeSave, readSaveData, type SaveReadResult } from './save-read-result.js';

export interface IndexedSave<T = unknown> {
  readonly key: string;
  readonly schemaVersion: number;
  readonly revision: number;
  readonly savedAt: number;
  readonly data: T;
}

export interface AsyncSaveStore {
  save<T>(key: string, data: T, schemaVersion?: number, expectedRevision?: number): Promise<number>;
  read(key: string): Promise<IndexedSave | null>;
  inspect<T>(
    key: string,
    schemaVersion: number,
    migrate?: SaveMigratorPort<T>,
  ): Promise<SaveReadResult<T>>;
  load<T>(key: string, schemaVersion: number, migrate?: SaveMigratorPort<T>): Promise<T | null>;
  remove(key: string): Promise<void>;
  close(): void;
}

export class SaveRevisionConflictError extends Error {
  readonly code = 'SAVE_REVISION_CONFLICT';

  constructor(
    readonly key: string,
    readonly expectedRevision: number,
    readonly actualRevision: number,
  ) {
    super(`Save "${key}" is at revision ${actualRevision}, expected ${expectedRevision}.`);
    this.name = 'SaveRevisionConflictError';
  }
}

export class InvalidSaveRecordError extends Error {
  readonly code = 'SAVE_RECORD_INVALID';

  constructor(readonly key: string) {
    super(`Save "${key}" has an invalid envelope.`);
    this.name = 'InvalidSaveRecordError';
  }
}

function readRecord(value: unknown, key: string): IndexedSave | null {
  if (value === undefined) return null;
  const record = value as Partial<IndexedSave> | null;
  if (
    typeof record !== 'object' ||
    record === null ||
    record.key !== key ||
    !Number.isSafeInteger(record.schemaVersion) ||
    (record.schemaVersion ?? 0) < 1 ||
    !Number.isSafeInteger(record.revision) ||
    (record.revision ?? 0) < 1 ||
    !Number.isFinite(record.savedAt) ||
    record.data === undefined
  )
    throw new InvalidSaveRecordError(key);
  return record as IndexedSave;
}

/** IndexedDB transactions serialize revision checks and writes across tabs. */
export class IndexedDbSaveStore implements AsyncSaveStore {
  private constructor(private readonly db: IDBDatabase) {
    db.onversionchange = () => db.close();
  }

  static open(name: string, factory: IDBFactory = indexedDB): Promise<IndexedDbSaveStore> {
    if (!name.trim()) return Promise.reject(new Error('Database name is required.'));
    return new Promise((resolve, reject) => {
      const request = factory.open(name, 1);
      let blocked = false;
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains('saves')) {
          request.result.createObjectStore('saves', { keyPath: 'key' });
        }
      };
      request.onerror = () => reject(request.error);
      request.onblocked = () => {
        blocked = true;
        reject(new Error('Save database upgrade is blocked.'));
      };
      request.onsuccess = () => {
        if (blocked) request.result.close();
        else resolve(new IndexedDbSaveStore(request.result));
      };
    });
  }

  async save<T>(
    key: string,
    data: T,
    schemaVersion = 1,
    expectedRevision?: number,
  ): Promise<number> {
    this.validate(key, schemaVersion);
    if (data === undefined) throw new Error('Save data cannot be undefined.');
    if (
      expectedRevision !== undefined &&
      (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0)
    )
      throw new Error('Expected save revision must be a non-negative safe integer.');
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction('saves', 'readwrite');
      const store = tx.objectStore('saves');
      let revision = 0;
      let failure: unknown;
      tx.oncomplete = () => resolve(revision);
      tx.onabort = () => reject(failure ?? tx.error ?? new Error('Save aborted.'));
      const request = store.get(key);
      request.onsuccess = () => {
        try {
          const old = readRecord(request.result, key);
          if (old && old.schemaVersion > schemaVersion)
            throw new SaveSchemaVersionError(key, old.schemaVersion, schemaVersion);
          const current = old?.revision ?? 0;
          if (expectedRevision !== undefined && expectedRevision !== current)
            throw new SaveRevisionConflictError(key, expectedRevision, current);
          revision = current + 1;
          if (!Number.isSafeInteger(revision)) throw new Error('Invalid save revision.');
          store.put({ key, schemaVersion, revision, savedAt: Date.now(), data });
        } catch (error) {
          failure = error;
          tx.abort();
        }
      };
    });
  }

  async read(key: string): Promise<IndexedSave | null> {
    this.validate(key, 1);
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction('saves', 'readonly');
      const request = tx.objectStore('saves').get(key);
      tx.oncomplete = () => {
        try {
          resolve(readRecord(request.result, key));
        } catch (error) {
          reject(error);
        }
      };
      tx.onabort = () => reject(tx.error ?? new Error('Read aborted.'));
    });
  }

  async load<T>(
    key: string,
    schemaVersion: number,
    migrate?: SaveMigratorPort<T>,
  ): Promise<T | null> {
    return readSaveData(await this.inspect(key, schemaVersion, migrate));
  }

  async inspect<T>(
    key: string,
    schemaVersion: number,
    migrate?: SaveMigratorPort<T>,
  ): Promise<SaveReadResult<T>> {
    this.validate(key, schemaVersion);
    try {
      const record = await this.read(key);
      return record ? decodeSave(key, record, schemaVersion, migrate) : { status: 'missing' };
    } catch (error) {
      if (error instanceof InvalidSaveRecordError) return { status: 'invalid' };
      throw error;
    }
  }

  async remove(key: string): Promise<void> {
    this.validate(key, 1);
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction('saves', 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error('Delete aborted.'));
      tx.objectStore('saves').delete(key);
    });
  }

  close(): void {
    this.db.close();
  }

  private validate(key: string, version: number): void {
    if (!key.trim() || !Number.isSafeInteger(version) || version < 1)
      throw new Error('Invalid save key or schema version.');
  }
}
