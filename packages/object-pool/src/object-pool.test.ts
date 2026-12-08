import { describe, expect, it, vi } from 'vitest';
import { ObjectPool } from './object-pool.js';

describe('ObjectPool', () => {
  it('reuses released objects and resets them', () => {
    let nextId = 0;
    const reset = vi.fn((item: { id: number; value: number }) => { item.value = 0; });
    const pool = new ObjectPool({ create: () => ({ id: ++nextId, value: 1 }), reset, maxRetained: 2 });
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
    const pool = new ObjectPool({ create: () => ({}), dispose, initialSize: 1 });
    pool.acquire();
    pool.dispose();
    pool.dispose();
    expect(dispose).toHaveBeenCalledTimes(2);
    expect(() => pool.acquire()).toThrow(/disposed/i);
  });
});
