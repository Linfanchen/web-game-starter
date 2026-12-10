import type { ComponentType } from './component-type.js';
import type { Entity } from './entity.js';

interface ComponentStore {
  readonly values: Map<number, unknown>;
}

/** Minimal data-oriented world. Rendering objects must stay outside this package. */
export class World {
  private readonly worldId = Symbol('World');
  private readonly generations: number[] = [];
  private readonly alive: boolean[] = [];
  private readonly freeIndices: number[] = [];
  private readonly stores = new Map<symbol, ComponentStore>();
  private readonly componentNames = new Map<symbol, string>();
  private aliveCount = 0;

  createEntity(): Entity {
    const reusedIndex = this.freeIndices.pop();
    const index = reusedIndex ?? this.generations.length;
    if (reusedIndex === undefined) this.generations.push(0);
    this.alive[index] = true;
    this.aliveCount += 1;
    return this.handleAt(index);
  }

  destroyEntity(entity: Entity): boolean {
    if (!this.isAlive(entity)) return false;
    this.alive[entity.index] = false;
    this.generations[entity.index] = this.generations[entity.index]! + 1;
    this.freeIndices.push(entity.index);
    for (const store of this.stores.values()) store.values.delete(entity.index);
    this.aliveCount -= 1;
    return true;
  }

  isAlive(entity: Entity): boolean {
    return (
      entity.worldId === this.worldId &&
      Number.isInteger(entity.index) &&
      entity.index >= 0 &&
      this.alive[entity.index] === true &&
      this.generations[entity.index] === entity.generation
    );
  }

  add<TComponent extends object>(
    entity: Entity,
    type: ComponentType<TComponent>,
    component: TComponent,
  ): TComponent {
    this.assertAlive(entity);
    this.assertComponentType(type);
    let store = this.stores.get(type.key);
    if (!store) {
      store = { values: new Map<number, unknown>() };
      this.stores.set(type.key, store);
      this.componentNames.set(type.key, type.name);
    }
    store.values.set(entity.index, component);
    return component;
  }

  get<TComponent extends object>(
    entity: Entity,
    type: ComponentType<TComponent>,
  ): TComponent | undefined {
    if (!this.isAlive(entity)) return undefined;
    return this.stores.get(type.key)?.values.get(entity.index) as TComponent | undefined;
  }

  require<TComponent extends object>(entity: Entity, type: ComponentType<TComponent>): TComponent {
    const value = this.get(entity, type);
    if (value === undefined)
      throw new Error(`Entity ${entity.index} does not have component ${type.name}.`);
    return value;
  }

  has<TComponent extends object>(entity: Entity, type: ComponentType<TComponent>): boolean {
    return this.isAlive(entity) && this.stores.get(type.key)?.values.has(entity.index) === true;
  }

  remove<TComponent extends object>(entity: Entity, type: ComponentType<TComponent>): boolean {
    if (!this.isAlive(entity)) return false;
    return this.stores.get(type.key)?.values.delete(entity.index) ?? false;
  }

  /** Returns entities in ascending index order for stable iteration within a World instance. */
  query(...types: readonly ComponentType<object>[]): Entity[] {
    if (types.length === 0) {
      const entities: Entity[] = [];
      for (let index = 0; index < this.alive.length; index += 1) {
        if (this.alive[index]) entities.push(this.handleAt(index));
      }
      return entities;
    }

    const stores = types.map((type) => this.stores.get(type.key));
    if (stores.some((store) => store === undefined)) return [];
    const concreteStores = stores as ComponentStore[];
    const smallest = concreteStores.reduce((best, current) =>
      current.values.size < best.values.size ? current : best,
    );
    const indices = [...smallest.values.keys()].sort((a, b) => a - b);
    const entities: Entity[] = [];
    for (const index of indices) {
      if (!this.alive[index]) continue;
      if (!concreteStores.every((store) => store.values.has(index))) continue;
      entities.push(this.handleAt(index));
    }
    return entities;
  }

  get entityCount(): number {
    return this.aliveCount;
  }

  clear(): void {
    this.stores.clear();
    this.componentNames.clear();
    this.freeIndices.length = 0;
    for (let index = 0; index < this.alive.length; index += 1) {
      if (this.alive[index]) this.generations[index] = this.generations[index]! + 1;
      this.alive[index] = false;
    }
    this.aliveCount = 0;
    for (let index = this.generations.length - 1; index >= 0; index -= 1)
      this.freeIndices.push(index);
  }

  private assertAlive(entity: Entity): void {
    if (entity.worldId !== this.worldId)
      throw new Error(`Entity ${entity.index} belongs to a different World.`);
    if (!this.isAlive(entity))
      throw new Error(`Entity ${entity.index} is not alive or its generation is stale.`);
  }

  private handleAt(index: number): Entity {
    return Object.freeze({ worldId: this.worldId, index, generation: this.generations[index]! });
  }

  private assertComponentType(type: ComponentType<object>): void {
    if (!type || typeof type.key !== 'symbol' || !type.name)
      throw new Error('Invalid component type.');
    const existingName = this.componentNames.get(type.key);
    if (existingName && existingName !== type.name) throw new Error('Component key/name mismatch.');
  }
}
