import { describe, expect, it } from 'vitest';
import { MemoryStorage } from '@wgs/testkit';
import { LocalSaveStore } from '@wgs/persistence';
import { PuzzleModel } from '../domain/puzzle-model.js';
import { PuzzleApplication, PUZZLE_SAVE_KEY } from './puzzle-application.js';

describe('Mosaic', () => {
  it('rejects invalid placements without mutation and restores RNG through undo', () => {
    const model = new PuzzleModel(42);
    const initial = model.snapshot();
    expect(model.place(0, -1, 0).accepted).toBe(false);
    expect(model.snapshot()).toEqual(initial);
    expect(model.place(0, 0, 0).accepted).toBe(true);
    expect(model.undo()).toBe(true);
    expect(model.snapshot()).toEqual(initial);
  });
  it('restores a persisted run, migrates legacy placements and reproduces its replay', async () => {
    const store = new LocalSaveStore(new MemoryStorage());
    store.save(
      PUZZLE_SAVE_KEY,
      { seed: 42, best: 0, placements: [{ slot: 0, row: 0, col: 0 }] },
      1,
    );
    const app = new PuzzleApplication(7, store);
    expect(app.restored).toBe(true);
    expect(app.snapshot().moves).toBe(1);
    expect(app.replay()).toEqual(app.snapshot());
    await app.commands.execute('move.undo', undefined);
    await app.commands.execute('piece.place', { slot: 0, row: 0, col: 0 });
    expect(new PuzzleApplication(8, store).snapshot()).toEqual(app.snapshot());
  });
  it('preserves best score while undoing and blocks moves while paused', async () => {
    const app = new PuzzleApplication(42);
    await app.commands.execute('piece.place', { slot: 0, row: 0, col: 0 });
    const best = app.best;
    app.paused = true;
    expect(await app.commands.execute('move.undo', undefined)).toBe(false);
    app.paused = false;
    await app.commands.execute('move.undo', undefined);
    expect(app.snapshot().score).toBe(0);
    expect(app.best).toBe(best);
    await app.commands.execute('run.end', undefined);
    expect(app.snapshot().status).toBe('over');
    expect(app.replay()).toEqual(app.snapshot());
  });
  it('survives broken storage', async () => {
    const app = new PuzzleApplication(42, {
      load: () => {
        throw Error('blocked');
      },
      save: () => {
        throw Error('blocked');
      },
      remove: () => undefined,
    });
    expect(await app.commands.execute('piece.place', { slot: 0, row: 0, col: 0 })).toBe(true);
    expect(app.notice).toContain('Storage');
  });
  it('clears lines and eventually reaches a terminal board using legal moves', () => {
    const model = new PuzzleModel(42);
    let placements = 0;
    while (model.snapshot().status === 'playing' && placements < 500) {
      let done = false;
      for (let slot = 0; slot < 3 && !done; slot++)
        for (let row = 0; row < 8 && !done; row++)
          for (let col = 0; col < 8 && !done; col++)
            if (model.canPlace(slot, row, col)) {
              model.place(slot, row, col);
              placements++;
              done = true;
            }
      if (!done) break;
    }
    expect(model.snapshot().score).toBeGreaterThan(0);
    expect(model.snapshot().lines).toBeGreaterThan(0);
    expect(model.snapshot().status).toBe('over');
    expect(model.hasLegalMove()).toBe(false);
  });
  it.each(['primary', 'pending', 'after-start'] as const)(
    'preserves newer saves encountered at %s while allowing unsaved play',
    async (location) => {
      const storage = new MemoryStorage();
      const store = new LocalSaveStore(storage);
      const key = location === 'pending' ? `${PUZZLE_SAVE_KEY}.__pending` : PUZZLE_SAVE_KEY;
      const future = JSON.stringify({
        schemaVersion: 3,
        revision: 10,
        savedAt: 100,
        data: { valuable: 'future progress' },
      });
      if (location !== 'after-start') storage.setItem(key, future);
      const app = new PuzzleApplication(42, store);
      if (location === 'after-start') storage.setItem(key, future);
      expect(app.restored).toBe(false);
      expect(await app.commands.execute('piece.place', { slot: 0, row: 0, col: 0 })).toBe(true);
      expect(app.notice).toContain('newer version');
      expect(app.notice).toContain('will not be saved');
      app.restart(42);
      expect(await app.commands.execute('piece.place', { slot: 0, row: 0, col: 0 })).toBe(true);
      expect(storage.getItem(key)).toBe(future);
      expect(
        storage.getItem(location === 'pending' ? PUZZLE_SAVE_KEY : `${PUZZLE_SAVE_KEY}.__pending`),
      ).toBeNull();
    },
  );
});
