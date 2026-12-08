import type { SaveMigratorPort } from '@wgs/contracts';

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
  load<T>(key: string, schemaVersion: number, migrate?: SaveMigratorPort<T>): Promise<T | null>;
  remove(key: string): Promise<void>;
  close(): void;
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
      request.onblocked = () => { blocked = true; reject(new Error('Save database upgrade is blocked.')); };
      request.onsuccess = () => {
        if (blocked) request.result.close();
        else resolve(new IndexedDbSaveStore(request.result));
      };
    });
  }

  async save<T>(key: string, data: T, schemaVersion = 1, expectedRevision?: number): Promise<number> {
    this.validate(key, schemaVersion);
    if (data === undefined) throw new Error('Save data cannot be undefined.');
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
          const old = request.result as IndexedSave | undefined;
          const current = old?.revision ?? 0;
          if (expectedRevision !== undefined && expectedRevision !== current) throw new Error('SAVE_REVISION_CONFLICT');
          if (old && old.schemaVersion > schemaVersion) throw new Error('SAVE_SCHEMA_DOWNGRADE');
          revision = current + 1;
          if (!Number.isSafeInteger(revision)) throw new Error('Invalid save revision.');
          store.put({ key, schemaVersion, revision, savedAt: Date.now(), data });
        } catch (error) { failure = error; tx.abort(); }
      };
    });
  }

  async read(key: string): Promise<IndexedSave | null> {
    this.validate(key, 1);
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction('saves', 'readonly');
      const request = tx.objectStore('saves').get(key);
      tx.oncomplete = () => resolve((request.result as IndexedSave | undefined) ?? null);
      tx.onabort = () => reject(tx.error ?? new Error('Read aborted.'));
    });
  }

  async load<T>(key: string, schemaVersion: number, migrate?: SaveMigratorPort<T>): Promise<T | null> {
    this.validate(key, schemaVersion);
    const record = await this.read(key);
    if (!record || record.schemaVersion > schemaVersion) return null;
    if (record.schemaVersion === schemaVersion) return record.data as T;
    return migrate?.(record.data, record.schemaVersion) ?? null;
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

  close(): void { this.db.close(); }

  private validate(key: string, version: number): void {
    if (!key.trim() || !Number.isSafeInteger(version) || version < 1) throw new Error('Invalid save key or schema version.');
  }
}
