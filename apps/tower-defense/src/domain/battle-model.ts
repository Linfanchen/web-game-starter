import { defineComponent, World, SystemScheduler, type ComponentType, type Entity } from '@wgs/ecs';
import { ObjectPool } from '@wgs/object-pool';
import { SpatialHash2D } from '@wgs/spatial';
import { SeededRandom } from '@wgs/simulation';

export const STEP_SECONDS = 1 / 30;
export const GRID_WIDTH = 12;
export const GRID_HEIGHT = 8;
export const BUILD_COST = 40;
export const PATH = [
  [-0.5, 3.5],
  [3.5, 3.5],
  [3.5, 1.5],
  [7.5, 1.5],
  [7.5, 5.5],
  [10.5, 5.5],
  [10.5, 3.5],
  [12.5, 3.5],
] as const;
export type BattleAction = { type: 'build' | 'upgrade'; x: number; y: number } | { type: 'wave' };
export interface Point {
  x: number;
  y: number;
}
interface AttackData {
  damage: number;
  range: number;
  cooldown: number;
  level: number;
}
interface EnemyData {
  id: number;
  progress: number;
  speed: number;
  reward: number;
}
interface ProjectileData extends Point {
  id: number;
  targetId: number;
  damage: number;
}
export interface EnemySnapshot extends Point, EnemyData {
  hp: number;
  maxHp: number;
}
export interface TowerSnapshot extends Point, AttackData {
  id: number;
  targetId: number | null;
}
export interface Effect extends Point {
  ttl: number;
}
export interface BattleSnapshot {
  seed: number;
  tick: number;
  phase: 'planning' | 'running' | 'won' | 'lost';
  wave: number;
  waveAge: number;
  spawned: number;
  spawnTotal: number;
  gold: number;
  lives: number;
  defeated: number;
  nextId: number;
  draws: number;
  shots: number;
  enemies: EnemySnapshot[];
  towers: TowerSnapshot[];
  projectiles: ProjectileData[];
  effects: Effect[];
}
const Transform = defineComponent<Point>('Transform');
const Health = defineComponent<{ current: number; maximum: number }>('Health');
const Movement = defineComponent<EnemyData>('Movement');
const Attack = defineComponent<AttackData>('Attack');
const Target = defineComponent<{ enemyId: number | null }>('Target');
const Projectile = defineComponent<ProjectileData>('Projectile');
const Team = defineComponent<{ kind: 'enemy' | 'tower' | 'projectile' }>('Team');
const Identity = defineComponent<{ id: number }>('Identity');

export function pathLength(): number {
  let length = 0;
  for (let i = 1; i < PATH.length; i += 1)
    length += Math.hypot(PATH[i]![0] - PATH[i - 1]![0], PATH[i]![1] - PATH[i - 1]![1]);
  return length;
}
export function pointOnPath(progress: number): Point {
  for (let i = 1; i < PATH.length; i += 1) {
    const [ax, ay] = PATH[i - 1]!;
    const [bx, by] = PATH[i]!;
    const length = Math.hypot(bx - ax, by - ay);
    if (progress <= length)
      return { x: ax + ((bx - ax) * progress) / length, y: ay + ((by - ay) * progress) / length };
    progress -= length;
  }
  const last = PATH.at(-1)!;
  return { x: last[0], y: last[1] };
}
export function isPathCell(x: number, y: number): boolean {
  const center = { x: x + 0.5, y: y + 0.5 };
  for (let i = 1; i < PATH.length; i += 1) {
    const [ax, ay] = PATH[i - 1]!;
    const [bx, by] = PATH[i]!;
    if (
      center.x >= Math.min(ax, bx) &&
      center.x <= Math.max(ax, bx) &&
      center.y >= Math.min(ay, by) &&
      center.y <= Math.max(ay, by)
    )
      return true;
  }
  return false;
}
export function isBattleAction(value: unknown): value is BattleAction {
  if (!value || typeof value !== 'object') return false;
  const action = value as Record<string, unknown>;
  return (
    action.type === 'wave' ||
    ((action.type === 'build' || action.type === 'upgrade') &&
      Number.isInteger(action.x) &&
      Number(action.x) >= 0 &&
      Number(action.x) < 12 &&
      Number.isInteger(action.y) &&
      Number(action.y) >= 0 &&
      Number(action.y) < 8)
  );
}

/** Game-owned ECS systems and serializers; renderer objects never enter the World. */
export class BattleModel {
  readonly world = new World();
  readonly scheduler = new SystemScheduler();
  readonly spatial = new SpatialHash2D<number>({ cellSize: 2 });
  readonly projectilePool = new ObjectPool<ProjectileData>({
    create: () => ({ id: 0, x: 0, y: 0, targetId: 0, damage: 0 }),
    reset: (item) => Object.assign(item, { id: 0, x: 0, y: 0, targetId: 0, damage: 0 }),
    maxRetained: 128,
  });
  readonly effectPool = new ObjectPool<Effect>({
    create: () => ({ x: 0, y: 0, ttl: 0 }),
    reset: (item) => Object.assign(item, { x: 0, y: 0, ttl: 0 }),
    maxRetained: 64,
  });
  private random: SeededRandom;
  private enemyEntities = new Map<number, Entity>();
  private effects: Effect[] = [];
  private expired = new Set<number>();
  private hits: { enemyId: number; damage: number }[] = [];
  private disposed = false;
  private state: Omit<BattleSnapshot, 'enemies' | 'towers' | 'projectiles' | 'effects'>;
  constructor(seed: number) {
    this.random = new SeededRandom(seed);
    this.state = {
      seed,
      tick: 0,
      phase: 'planning',
      wave: 0,
      waveAge: 0,
      spawned: 0,
      spawnTotal: 0,
      gold: 120,
      lives: 10,
      defeated: 0,
      nextId: 1,
      draws: 0,
      shots: 0,
    };
    this.scheduler.register({ id: 'spawn', phase: 'pre-update', update: () => this.spawn() });
    this.scheduler.register({ id: 'movement', update: () => this.move() });
    this.scheduler.register({
      id: 'spatial-sync',
      after: ['movement'],
      update: () => this.syncSpatial(),
    });
    this.scheduler.register({
      id: 'target-and-attack',
      after: ['spatial-sync'],
      update: () => this.attack(),
    });
    this.scheduler.register({
      id: 'projectile',
      after: ['target-and-attack'],
      update: () => this.advanceProjectiles(),
    });
    this.scheduler.register({ id: 'damage', phase: 'post-update', update: () => this.damage() });
    this.scheduler.register({
      id: 'cleanup',
      phase: 'post-update',
      after: ['damage'],
      update: () => this.cleanup(),
    });
  }
  get tick(): number {
    return this.state.tick;
  }
  get phase(): BattleSnapshot['phase'] {
    return this.state.phase;
  }
  apply(action: BattleAction): boolean {
    this.assertActive();
    if (this.state.phase === 'won' || this.state.phase === 'lost') return false;
    if (action.type === 'wave') {
      if (this.state.phase !== 'planning') return false;
      this.state.phase = 'running';
      this.state.wave += 1;
      this.state.waveAge = 0;
      this.state.spawned = 0;
      this.state.spawnTotal = 5 + this.state.wave * 3;
      return true;
    }
    if (!isBattleAction(action)) return false;
    const tower = this.towerAt(action.x, action.y);
    if (action.type === 'build') {
      if (tower || isPathCell(action.x, action.y) || this.state.gold < BUILD_COST) return false;
      this.state.gold -= BUILD_COST;
      this.createTower({
        id: this.state.nextId++,
        x: action.x + 0.5,
        y: action.y + 0.5,
        damage: 2,
        range: 2.7,
        cooldown: 0,
        level: 1,
        targetId: null,
      });
      return true;
    }
    if (!tower || this.state.gold < BUILD_COST) return false;
    const attack = this.world.require(tower, Attack);
    if (attack.level >= 3) return false;
    this.state.gold -= BUILD_COST;
    attack.level += 1;
    attack.damage += 2;
    attack.range += 0.35;
    return true;
  }
  step(): void {
    this.assertActive();
    if (this.state.phase === 'running')
      this.scheduler.run(this.world, STEP_SECONDS, this.state.tick + 1);
    else this.decayEffects();
    this.state.tick += 1;
  }
  snapshot(): BattleSnapshot {
    const enemies = this.ordered(Movement).map((entity) => {
      const health = this.world.require(entity, Health);
      return {
        ...this.world.require(entity, Transform),
        ...this.world.require(entity, Movement),
        hp: health.current,
        maxHp: health.maximum,
      };
    });
    const towers = this.ordered(Attack).map((entity) => ({
      ...this.world.require(entity, Transform),
      ...this.world.require(entity, Attack),
      id: this.world.require(entity, Identity).id,
      targetId: this.world.require(entity, Target).enemyId,
    }));
    const projectiles = this.ordered(Projectile).map((entity) => ({
      ...this.world.require(entity, Projectile),
    }));
    return structuredClone({ ...this.state, enemies, towers, projectiles, effects: this.effects });
  }
  restore(snapshot: BattleSnapshot): void {
    this.assertActive();
    this.releaseWorld();
    const { enemies, towers, projectiles, effects, ...state } = structuredClone(snapshot);
    this.state = state;
    this.random = new SeededRandom(state.seed);
    for (let i = 0; i < state.draws; i += 1) this.random.next();
    for (const item of towers) this.createTower(item);
    for (const item of enemies) this.createEnemy(item);
    for (const item of projectiles) this.createProjectile(item);
    this.effects = effects.map((item) => Object.assign(this.effectPool.acquire(), item));
    this.syncSpatial();
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.releaseWorld();
    this.projectilePool.dispose();
    this.effectPool.dispose();
    this.scheduler.clear();
  }
  private ordered<T extends object>(component: ComponentType<T>): Entity[] {
    return this.world
      .query(component)
      .sort((a, b) => this.world.require(a, Identity).id - this.world.require(b, Identity).id);
  }
  private towerAt(x: number, y: number): Entity | undefined {
    return this.world.query(Attack).find((entity) => {
      const point = this.world.require(entity, Transform);
      return point.x === x + 0.5 && point.y === y + 0.5;
    });
  }
  private createTower(item: TowerSnapshot): void {
    const entity = this.world.createEntity();
    this.world.add(entity, Identity, { id: item.id });
    this.world.add(entity, Transform, { x: item.x, y: item.y });
    this.world.add(entity, Attack, {
      damage: item.damage,
      range: item.range,
      cooldown: item.cooldown,
      level: item.level,
    });
    this.world.add(entity, Target, { enemyId: item.targetId });
    this.world.add(entity, Team, { kind: 'tower' });
  }
  private createEnemy(item: EnemySnapshot): void {
    const entity = this.world.createEntity();
    this.enemyEntities.set(item.id, entity);
    this.world.add(entity, Identity, { id: item.id });
    this.world.add(entity, Transform, { x: item.x, y: item.y });
    this.world.add(entity, Movement, {
      id: item.id,
      progress: item.progress,
      speed: item.speed,
      reward: item.reward,
    });
    this.world.add(entity, Health, { current: item.hp, maximum: item.maxHp });
    this.world.add(entity, Team, { kind: 'enemy' });
  }
  private createProjectile(item: ProjectileData): void {
    const value = Object.assign(this.projectilePool.acquire(), item);
    const entity = this.world.createEntity();
    this.world.add(entity, Identity, { id: item.id });
    this.world.add(entity, Projectile, value);
    this.world.add(entity, Transform, value);
    this.world.add(entity, Team, { kind: 'projectile' });
  }
  private spawn(): void {
    if (this.state.spawned < this.state.spawnTotal && this.state.waveAge % 24 === 0) {
      const variance = this.random.next();
      this.state.draws += 1;
      const hp = 2 + this.state.wave * 2;
      this.createEnemy({
        id: this.state.nextId++,
        ...pointOnPath(0),
        progress: 0,
        speed: 1.25 + variance * 0.35 + this.state.wave * 0.08,
        reward: 12,
        hp,
        maxHp: hp,
      });
      this.state.spawned += 1;
    }
    this.state.waveAge += 1;
  }
  private move(): void {
    for (const entity of this.ordered(Movement)) {
      const movement = this.world.require(entity, Movement);
      movement.progress += movement.speed * STEP_SECONDS;
      Object.assign(this.world.require(entity, Transform), pointOnPath(movement.progress));
    }
  }
  private syncSpatial(): void {
    this.spatial.clear();
    for (const [id, entity] of this.enemyEntities) {
      const point = this.world.require(entity, Transform);
      const movement = this.world.require(entity, Movement);
      if (movement.progress < pathLength() && this.world.require(entity, Health).current > 0)
        this.spatial.insert(id, { x: point.x, y: point.y, width: 0, height: 0 });
    }
  }
  private attack(): void {
    for (const entity of this.ordered(Attack)) {
      const point = this.world.require(entity, Transform);
      const attack = this.world.require(entity, Attack);
      attack.cooldown = Math.max(0, attack.cooldown - 1);
      const candidates = this.spatial
        .queryRadius(point, attack.range)
        .sort(
          (a, b) =>
            this.world.require(this.enemyEntities.get(b)!, Movement).progress -
              this.world.require(this.enemyEntities.get(a)!, Movement).progress || a - b,
        );
      const target = candidates[0] ?? null;
      this.world.require(entity, Target).enemyId = target;
      if (target !== null && attack.cooldown === 0) {
        this.createProjectile({
          id: this.state.nextId++,
          ...point,
          targetId: target,
          damage: attack.damage,
        });
        attack.cooldown = 16;
        this.state.shots += 1;
      }
    }
  }
  private advanceProjectiles(): void {
    for (const entity of this.ordered(Projectile)) {
      const item = this.world.require(entity, Projectile);
      const target = this.enemyEntities.get(item.targetId);
      if (!target || !this.world.isAlive(target)) {
        this.expired.add(item.id);
        continue;
      }
      const point = this.world.require(target, Transform);
      const distance = Math.hypot(point.x - item.x, point.y - item.y);
      const movement = 11 * STEP_SECONDS;
      if (distance <= movement) {
        this.hits.push({ enemyId: item.targetId, damage: item.damage });
        this.expired.add(item.id);
      } else {
        item.x += ((point.x - item.x) / distance) * movement;
        item.y += ((point.y - item.y) / distance) * movement;
      }
    }
  }
  private damage(): void {
    for (const hit of this.hits) {
      const target = this.enemyEntities.get(hit.enemyId);
      if (!target) continue;
      this.world.require(target, Health).current -= hit.damage;
      const point = this.world.require(target, Transform);
      this.effects.push(Object.assign(this.effectPool.acquire(), { ...point, ttl: 0.22 }));
    }
    this.hits = [];
  }
  private cleanup(): void {
    for (const entity of this.ordered(Projectile)) {
      const item = this.world.require(entity, Projectile);
      if (this.expired.has(item.id)) {
        this.projectilePool.release(item);
        this.world.destroyEntity(entity);
      }
    }
    this.expired.clear();
    for (const [id, entity] of this.enemyEntities) {
      const movement = this.world.require(entity, Movement);
      const dead = this.world.require(entity, Health).current <= 0;
      if (dead || movement.progress >= pathLength()) {
        if (dead) {
          this.state.defeated += 1;
          this.state.gold += movement.reward;
        } else this.state.lives = Math.max(0, this.state.lives - 1);
        this.spatial.remove(id);
        this.enemyEntities.delete(id);
        this.world.destroyEntity(entity);
      }
    }
    this.decayEffects();
    if (this.state.lives <= 0) this.state.phase = 'lost';
    else if (
      this.state.spawned === this.state.spawnTotal &&
      this.enemyEntities.size === 0 &&
      this.world.query(Projectile).length === 0
    ) {
      this.state.gold += 30;
      this.state.phase = this.state.wave === 3 ? 'won' : 'planning';
    }
    if (this.state.phase === 'lost') {
      for (const entity of this.world.query(Projectile)) {
        this.projectilePool.release(this.world.require(entity, Projectile));
        this.world.destroyEntity(entity);
      }
    }
  }
  private decayEffects(): void {
    this.effects = this.effects.filter((item) => {
      item.ttl -= STEP_SECONDS;
      if (item.ttl <= 0) {
        this.effectPool.release(item);
        return false;
      }
      return true;
    });
  }
  private releaseWorld(): void {
    for (const entity of this.world.query(Projectile))
      this.projectilePool.release(this.world.require(entity, Projectile));
    for (const effect of this.effects) this.effectPool.release(effect);
    this.effects = [];
    this.world.clear();
    this.spatial.clear();
    this.enemyEntities.clear();
    this.expired.clear();
    this.hits = [];
  }
  private assertActive(): void {
    if (this.disposed) throw new Error('Battle model is disposed.');
  }
}
