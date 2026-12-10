import { describe, expect, it, vi } from 'vitest';
import { ObjectPool } from './object-pool.js';

describe('ObjectPool', () => {
  it('rolls back successful prewarm allocations in reverse order and preserves the factory error', () => {
    const failure = new Error('factory failed');
    const objects = [{ id: 1 }, { id: 2 }];
    let created = 0;
    const disposed: object[] = [];
    const reset = vi.fn();
    let thrown: unknown;
    try {
      new ObjectPool({
        initialSize: 3,
        create: () => {
          if (created === objects.length) throw failure;
          return objects[created++]!;
        },
        dispose: (object) => disposed.push(object),
        reset,
      });
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBe(failure);
    expect(disposed).toEqual([objects[1], objects[0]]);
    expect(reset).not.toHaveBeenCalled();
  });

  it('also rolls back prewarm allocations when the factory returns an invalid object', () => {
    const resource = { id: 1 };
    let created = 0;
    const dispose = vi.fn();
    expect(
      () =>
        new ObjectPool({
          initialSize: 2,
          create: () => (created++ === 0 ? resource : (null as unknown as typeof resource)),
          dispose,
        }),
    ).toThrow('non-null object');
    expect(dispose).toHaveBeenCalledExactlyOnceWith(resource);
  });

  it('continues prewarm rollback and retains the original failure and all cleanup failures', () => {
    const failure = new Error('factory failed');
    const cleanupFirst = new Error('cleanup 2 failed');
    const cleanupLast = new Error('cleanup 0 failed');
    let created = 0;
    const disposed: number[] = [];
    let thrown: unknown;
    try {
      new ObjectPool({
        initialSize: 4,
        create: () => {
          if (created === 3) throw failure;
          return { id: created++ };
        },
        dispose: ({ id }) => {
          disposed.push(id);
          if (id === 2) throw cleanupFirst;
          if (id === 0) throw cleanupLast;
        },
      });
    } catch (error) {
      thrown = error;
    }
    expect(disposed).toEqual([2, 1, 0]);
    expect(thrown).toBeInstanceOf(AggregateError);
    expect((thrown as AggregateError).errors).toEqual([failure, cleanupFirst, cleanupLast]);
  });

  it('reuses released objects and resets them', () => {
    let nextId = 0;
    const reset = vi.fn((item: { id: number; value: number }) => {
      item.value = 0;
    });
    const pool = new ObjectPool({
      create: () => ({ id: ++nextId, value: 1 }),
      reset,
      maxRetained: 2,
    });
    const first = pool.acquire();
    first.value = 9;
    expect(pool.release(first)).toBe(true);
    const reused = pool.acquire();
    expect(reused).toBe(first);
    expect(reused.value).toBe(0);
    expect(reset).toHaveBeenCalledTimes(1);
  });

  it('rejects duplicate release and disposes overflow objects', () => {
    const dispose = vi.fn();
    const pool = new ObjectPool({ create: () => ({}), dispose, maxRetained: 0 });
    const item = pool.acquire();
    expect(pool.release(item)).toBe(true);
    expect(pool.release(item)).toBe(false);
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(pool.stats.available).toBe(0);
  });

  it('disposes active and idle objects exactly once', () => {
    const dispose = vi.fn();
    const pool = new ObjectPool({ create: () => ({}), dispose, initialSize: 2 });
    const active = pool.acquire();
    expect(pool.stats).toMatchObject({ active: 1, available: 1 });
    pool.dispose();
    pool.dispose();
    expect(dispose).toHaveBeenCalledTimes(2);
    expect(new Set(dispose.mock.calls.map(([item]) => item)).size).toBe(2);
    expect(dispose).toHaveBeenCalledWith(active);
    expect(pool.release(active)).toBe(false);
    expect(() => pool.acquire()).toThrow(/disposed/i);
  });
});
