import { describe, expect, it } from 'vitest';
import { defineComponent } from './component-type.js';
import { sameEntity, type Entity } from './entity.js';
import { World } from './world.js';

describe('World', () => {
  it('stores, queries and removes typed components', () => {
    interface Position {
      x: number;
      y: number;
    }
    interface Velocity {
      x: number;
      y: number;
    }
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

  it('rejects foreign handles even when their indices and generations match', () => {
    const component = defineComponent<{ score: number }>('Score');
    const first = new World();
    const second = new World();
    const foreign = first.createEntity();
    const local = second.createEntity();
    second.add(local, component, { score: 4 });

    expect(foreign.index).toBe(local.index);
    expect(foreign.generation).toBe(local.generation);
    expect(sameEntity(foreign, local)).toBe(false);
    expect(sameEntity(local, second.query()[0]!)).toBe(true);
    expect(second.isAlive(foreign)).toBe(false);
    expect(second.get(foreign, component)).toBeUndefined();
    expect(second.has(foreign, component)).toBe(false);
    expect(second.remove(foreign, component)).toBe(false);
    expect(second.destroyEntity(foreign)).toBe(false);
    expect(() => second.add(foreign, component, { score: 99 })).toThrow(/different World/);
    expect(() => second.require(foreign, component)).toThrow();
    expect(second.require(local, component)).toEqual({ score: 4 });
  });

  it('keeps query membership stable while entities are removed and reused', () => {
    const world = new World();
    const component = defineComponent<{ value: number }>('Value');
    const first = world.createEntity();
    const second = world.createEntity();
    world.add(first, component, { value: 1 });
    world.add(second, component, { value: 2 });
    const membership = world.query(component);

    world.destroyEntity(first);
    const replacement = world.createEntity();
    world.add(replacement, component, { value: 3 });
    world.remove(second, component);

    expect(membership).toEqual([first, second]);
    expect(world.get(membership[0]!, component)).toBeUndefined();
    expect(world.query(component)).toEqual([replacement]);
  });

  it('matches a seeded reference through world mutations and handle reuse', () => {
    const world = new World();
    const component = defineComponent<{ step: number }>('Step');
    const live = new Map<Entity, boolean>();
    const stale: Entity[] = [];
    let seed = 731;
    const choose = (size: number): number => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return (seed >>> 12) % size;
    };

    for (let step = 0; step < 400; step += 1) {
      const picked = [...live.keys()][choose(Math.max(1, live.size))];
      switch (choose(12)) {
        case 0:
          world.clear();
          stale.push(...live.keys());
          live.clear();
          break;
        case 1:
        case 2:
          if (picked) {
            world.destroyEntity(picked);
            live.delete(picked);
            stale.push(picked);
          }
          break;
        case 3:
        case 4:
          if (picked) {
            world.add(picked, component, { step });
            live.set(picked, true);
          }
          break;
        case 5:
          if (picked) {
            world.remove(picked, component);
            live.set(picked, false);
          }
          break;
        default:
          live.set(world.createEntity(), false);
      }
      const sorted = [...live.keys()].sort((a, b) => a.index - b.index);
      expect(world.query()).toEqual(sorted);
      expect(world.query(component)).toEqual(sorted.filter((entity) => live.get(entity)));
      expect(world.entityCount).toBe(live.size);
      expect(stale.some((entity) => world.isAlive(entity))).toBe(false);
    }
  });
});
