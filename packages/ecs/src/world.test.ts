import { describe, expect, it } from 'vitest';
import { defineComponent } from './component-type.js';
import { World } from './world.js';

describe('World', () => {
  it('stores, queries and removes typed components', () => {
    interface Position { x: number; y: number }
    interface Velocity { x: number; y: number }
    const Position = defineComponent<Position>('Position');
    const Velocity = defineComponent<Velocity>('Velocity');
    const world = new World();
    const first = world.createEntity();
    const second = world.createEntity();
    world.add(first, Position, { x: 1, y: 2 });
    world.add(first, Velocity, { x: 3, y: 4 });
    world.add(second, Position, { x: 5, y: 6 });

    expect(world.require(first, Position)).toEqual({ x: 1, y: 2 });
    expect(world.query(Position, Velocity)).toEqual([first]);
    expect(world.query(Position)).toEqual([first, second]);
    expect(world.remove(first, Velocity)).toBe(true);
    expect(world.query(Position, Velocity)).toEqual([]);
  });

  it('rejects stale entity handles after index reuse', () => {
    const world = new World();
    const stale = world.createEntity();
    expect(world.destroyEntity(stale)).toBe(true);
    const current = world.createEntity();
    expect(current.index).toBe(stale.index);
    expect(current.generation).not.toBe(stale.generation);
    expect(world.isAlive(stale)).toBe(false);
    expect(world.destroyEntity(stale)).toBe(false);
  });

  it('invalidates all entities when cleared', () => {
    const world = new World();
    const entity = world.createEntity();
    world.clear();
    expect(world.entityCount).toBe(0);
    expect(world.isAlive(entity)).toBe(false);
  });
});
