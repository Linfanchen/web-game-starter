import { describe, expect, it } from 'vitest';
import { SpatialHash2D } from './spatial-hash-2d.js';

describe('SpatialHash2D', () => {
  it('returns unique exact AABB matches from occupied cells', () => {
    const index = new SpatialHash2D<string>({ cellSize: 10 });
    index.insert('large', { x: 0, y: 0, width: 18, height: 18 });
    index.insert('near', { x: 20, y: 20, width: 2, height: 2 });
    expect(index.queryAabb({ x: 5, y: 5, width: 2, height: 2 })).toEqual(['large']);
  });

  it('supports updates and removal', () => {
    const index = new SpatialHash2D<number>({ cellSize: 8 });
    index.insert(1, { x: 0, y: 0, width: 2, height: 2 });
    expect(index.update(1, { x: 40, y: 40, width: 2, height: 2 })).toBe(true);
    expect(index.queryAabb({ x: 0, y: 0, width: 5, height: 5 })).toEqual([]);
    expect(index.queryAabb({ x: 40, y: 40, width: 5, height: 5 })).toEqual([1]);
    expect(index.remove(1)).toBe(true);
    expect(index.size).toBe(0);
  });

  it('does not destroy an existing entry when an update is invalid', () => {
    const index = new SpatialHash2D<string>({ cellSize: 10 });
    index.insert('unit', { x: 0, y: 0, width: 2, height: 2 });
    expect(() => index.update('unit', { x: 0, y: 0, width: -1, height: 2 })).toThrow();
    expect(index.queryAabb({ x: 0, y: 0, width: 3, height: 3 })).toEqual(['unit']);
  });

  it('rejects unsafe coordinates and overflowing radius queries', () => {
    const index = new SpatialHash2D<string>({ cellSize: 1 });
    expect(() => index.insert('huge', { x: 1e100, y: 0, width: 1, height: 1 })).toThrow(
      /safe integer/i,
    );
    expect(() => index.queryRadius({ x: 0, y: 0 }, 1e308)).toThrow();
  });

  it('supports radius queries against entity bounds', () => {
    const index = new SpatialHash2D<string>({ cellSize: 5 });
    index.insert('inside', { x: 4, y: 0, width: 2, height: 2 });
    index.insert('outside', { x: 20, y: 20, width: 1, height: 1 });
    expect(index.queryRadius({ x: 0, y: 0 }, 5)).toEqual(['inside']);
  });
});
