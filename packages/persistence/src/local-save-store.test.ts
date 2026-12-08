import { describe, expect, it } from 'vitest';
import { MemoryStorage } from '@wgs/testkit';
import { LocalSaveStore } from './local-save-store.js';

describe('LocalSaveStore', () => {
  it('round-trips versioned data', () => {
    const storage = new MemoryStorage();
    const store = new LocalSaveStore(storage, () => 123);
    store.save('profile', { score: 42 }, 2);
    expect(store.load<{ score: number }>('profile', 2)).toEqual({ score: 42 });
  });

  it('uses an explicit migrator for old save versions', () => {
    const storage = new MemoryStorage();
    storage.setItem('profile', JSON.stringify({ schemaVersion: 1, savedAt: 10, data: { points: 9 } }));
    const store = new LocalSaveStore(storage);
    expect(store.load<{ score: number }>('profile', 2, (oldData) => ({
      score: (oldData as { points: number }).points,
    }))).toEqual({ score: 9 });
  });

  it('returns null for malformed saves', () => {
    const storage = new MemoryStorage();
    storage.setItem('bad', '{not-json');
    expect(new LocalSaveStore(storage).load('bad', 1)).toBeNull();
  });

  it('recovers a valid pending save after an interrupted primary write', () => {
    const storage = new MemoryStorage();
    storage.setItem('profile.__pending', JSON.stringify({ schemaVersion: 1, savedAt: 10, data: { score: 88 } }));
    const store = new LocalSaveStore(storage);
    expect(store.load<{ score: number }>('profile', 1)).toEqual({ score: 88 });
    expect(storage.getItem('profile')).not.toBeNull();
    expect(storage.getItem('profile.__pending')).toBeNull();
  });



  it('rejects undefined save payloads and invalid schema versions', () => {
    const store = new LocalSaveStore(new MemoryStorage());
    expect(() => store.save('profile', undefined, 1)).toThrow('cannot be undefined');
    expect(() => store.save('profile', { score: 1 }, 0)).toThrow('positive integer');
  });

  it('does not load a save written by a newer schema', () => {
    const storage = new MemoryStorage();
    storage.setItem('profile', JSON.stringify({ schemaVersion: 3, savedAt: 10, data: { score: 9 } }));
    expect(new LocalSaveStore(storage).load('profile', 2, () => ({ score: 0 }))).toBeNull();
  });
});

it('prefers the higher-revision pending record over an older valid primary record', () => {
  const storage = new MemoryStorage();
  storage.setItem('profile', JSON.stringify({ schemaVersion: 1, revision: 4, savedAt: 100, data: { score: 40 } }));
  storage.setItem('profile.__pending', JSON.stringify({ schemaVersion: 1, revision: 5, savedAt: 90, data: { score: 50 } }));

  const store = new LocalSaveStore(storage);
  expect(store.load<{ score: number }>('profile', 1)).toEqual({ score: 50 });
  expect(JSON.parse(storage.getItem('profile')!).revision).toBe(5);
  expect(storage.getItem('profile.__pending')).toBeNull();
});

it('recovers the newest pending revision after the primary write fails', () => {
  class FailPrimaryOnceStorage extends MemoryStorage {
    failPrimary = false;
    override setItem(key: string, value: string): void {
      if (this.failPrimary && key === 'profile') {
        this.failPrimary = false;
        throw new Error('simulated quota/write failure');
      }
      super.setItem(key, value);
    }
  }

  const storage = new FailPrimaryOnceStorage();
  const store = new LocalSaveStore(storage, () => 100);
  store.save('profile', { score: 10 }, 1);
  storage.failPrimary = true;

  expect(() => store.save('profile', { score: 20 }, 1)).toThrow('simulated quota');
  expect(store.load<{ score: number }>('profile', 1)).toEqual({ score: 20 });
  expect(storage.getItem('profile.__pending')).toBeNull();
});

it('continues reading legacy envelopes without a revision field', () => {
  const storage = new MemoryStorage();
  storage.setItem('profile', JSON.stringify({ schemaVersion: 1, savedAt: 10, data: { score: 12 } }));
  const store = new LocalSaveStore(storage, () => 20);

  expect(store.load<{ score: number }>('profile', 1)).toEqual({ score: 12 });
  store.save('profile', { score: 13 }, 1);
  expect(JSON.parse(storage.getItem('profile')!).revision).toBe(1);
});
