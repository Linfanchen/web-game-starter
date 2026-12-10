# Web Game Starter — Architecture & Technical Design V1.5.0

> Project: `web-game-starter`  
> Version: **1.5.0 — Scalable Game Systems**  
> Baseline: V1.4.0  
> Architecture style: modular monorepo + ports/adapters + composition root  
> Language: TypeScript strict, ESM, pnpm workspace

## 1. Executive Summary

V1.5 adds four opt-in game-system packages: `@wgs/ecs`, `@wgs/object-pool`, `@wgs/spatial`, and `@wgs/replay`. These capabilities address entity-heavy simulation, high-churn object allocation, broad-phase spatial queries, and tick-based command playback.

The release deliberately does not turn these capabilities into mandatory Kernel dependencies. A small puzzle game should not pay for ECS, spatial indexing, pooling, or replay if it does not need them. A tower-defense or action game can opt in through its composition root.

## 2. Architecture Rules

1. `contracts` defines cross-package ports only; it imports no workspace package or engine SDK.
2. `kernel` orchestrates modules/services/events/commands; it does not own gameplay entities.
3. `simulation` owns fixed-step timing, deterministic random primitives and scheduling utilities; it does not know about render engines.
4. `ecs` owns data-oriented entities/components/system ordering; it does not create Phaser/Pixi/Three display objects.
5. `object-pool` owns generic object reuse; it does not decide which game objects should be pooled.
6. `spatial` provides broad-phase geometry lookup; it does not resolve collisions or own physics bodies.
7. `replay` records semantic commands and delegates state capture/restore to a game-specific driver; it does not serialize arbitrary engine object graphs.
8. Domain and Application remain game-owned. Framework packages are capabilities, not a place to move every game rule.
9. Runtime/Browser/Engine SDK imports stay in adapters and platform packages.
10. Optional packages must not be imported by the default Demo unless the Demo intentionally exercises that capability.

## 3. Package Dependency Graph

```mermaid
flowchart TB
  APP[Game App / Composition Root]
  APP --> DOMAIN[Game Domain + Application]
  APP --> KERNEL[Kernel]
  APP --> SIM[Simulation]
  APP --> STATE[State]
  APP --> RUNTIME[Runtime Core / Phaser]
  APP --> SCENE[Scenes]
  APP --> INPUT[Input + Browser Input]
  APP --> AUDIO[Audio + WebAudio]
  APP --> ASSET[Assets + Content]
  APP --> SAVE[Persistence]
  APP -. opt-in .-> ECS[ECS]
  APP -. opt-in .-> POOL[Object Pool]
  APP -. opt-in .-> SPATIAL[Spatial Hash]
  APP -. opt-in .-> REPLAY[Replay]
  APP -. opt-in .-> PHYSICS[Rapier Adapter]
  APP -. opt-in .-> NETWORK[Colyseus Adapter]
  KERNEL --> CONTRACTS[Contracts]
  RUNTIME --> CONTRACTS
  SCENE --> CONTRACTS
  INPUT --> CONTRACTS
  AUDIO --> CONTRACTS
```

The diagram shows architectural ownership, not a requirement that every package import Contracts. The four V1.5 capability packages are intentionally dependency-free at runtime.

## 4. V1.5 Package Specifications

### 4.1 `@wgs/ecs`

**Purpose:** a minimal, engine-agnostic entity/component world for games with many independently updated objects.

#### Public API

```ts
import { defineComponent, World, SystemScheduler } from '@wgs/ecs';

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
const entity = world.createEntity();
world.add(entity, Position, { x: 10, y: 20 });
world.add(entity, Velocity, { x: 1, y: 0 });

const scheduler = new SystemScheduler();
scheduler.register({
  id: 'movement',
  phase: 'update',
  update(currentWorld, deltaSeconds) {
    for (const current of currentWorld.query(Position, Velocity)) {
      const position = currentWorld.require(current, Position);
      const velocity = currentWorld.require(current, Velocity);
      position.x += velocity.x * deltaSeconds;
      position.y += velocity.y * deltaSeconds;
    }
  },
});
scheduler.run(world, 1 / 60, 1);
```

#### Entity identity

`Entity` is `{ index, generation }`. Destroying an entity increments its generation and returns the index to a free list. A stale handle cannot read, mutate or destroy the replacement entity that later reuses the same index.

#### Component storage

- Component types are created by `defineComponent<T>(name)` and have a unique `symbol` identity.
- Each component type owns a `Map<entityIndex, component>` store.
- Adding the same component type to an entity replaces the prior value.
- `get()` returns `undefined` for absent/stale entities; `require()` throws when absent.
- `query(A, B)` returns entities that are alive and have every requested component.
- Queries are sorted by entity index within the current World instance.

#### System scheduler

- phases execute in fixed order: `pre-update`, `update`, `post-update`;
- default phase is `update`;
- `priority` sorts ascending when no dependency constraint overrides it;
- `before` and `after` create a directed ordering edge;
- unknown references, cross-phase references, self-dependencies and cycles fail loudly;
- registration order breaks remaining ties deterministically.

#### Intentional limitations

This is a Map-backed starter ECS, not an archetype/chunk ECS. It has no component change tracking, query cache, structural command buffer, serializer, worker execution, SIMD, editor inspector or memory-layout optimization. Benchmark before using it for tens of thousands of entities.

### 4.2 `@wgs/object-pool`

**Purpose:** reuse expensive/high-churn objects such as bullets, particles, temporary effects and frequently spawned enemies.

#### Public API

```ts
import { ObjectPool } from '@wgs/object-pool';

interface Bullet {
  active: boolean;
  x: number;
  y: number;
  reset(): void;
}
const bullets = new ObjectPool<Bullet>({
  create: () => ({
    active: false,
    x: 0,
    y: 0,
    reset() {
      this.active = false;
      this.x = 0;
      this.y = 0;
    },
  }),
  reset: (bullet) => bullet.reset(),
  dispose: (bullet) => {
    /* release external resources if any */
  },
  initialSize: 32,
  maxRetained: 256,
});

const bullet = bullets.acquire();
// use bullet
bullets.release(bullet);
```

#### Ownership rules

- The pool owns objects created by its factory until disposed.
- `acquire()` moves one object to the active set.
- `release()` only accepts currently active objects; foreign and duplicate releases return `false`.
- `reset()` runs before an object is retained.
- If reset fails, the object is disposed and the error is surfaced.
- `maxRetained` limits idle objects, not total active objects.
- `clearIdle()` disposes idle objects while active objects remain checked out.
- `dispose()` is terminal and disposes both idle and active objects; callers must stop using outstanding references.
- Disposal errors are aggregated after cleanup attempts.

#### Non-goals

No automatic lease finalizer, async factory, per-frame reset, priority eviction, active-object hard cap or engine-specific display-object pool is included. Use Phaser's own Groups/Pools if they are more suitable for the selected Runtime.

### 4.3 `@wgs/spatial`

**Purpose:** broad-phase lookup for 2D objects using a uniform spatial hash.

#### Public API

```ts
import { SpatialHash2D } from '@wgs/spatial';

const index = new SpatialHash2D<number>({ cellSize: 128, maxCellsPerEntry: 4096 });
index.insert(101, { x: 10, y: 20, width: 24, height: 24 });
index.upsert(102, { x: 240, y: 60, width: 32, height: 32 });
const candidates = index.queryAabb({ x: 0, y: 0, width: 100, height: 100 });
const nearby = index.queryRadius({ x: 32, y: 32 }, 64);
index.update(101, { x: 18, y: 20, width: 24, height: 24 });
index.remove(102);
```

#### Behavior

- Uses integer cell coordinates derived from `floor(worldCoordinate / cellSize)`.
- Entries can occupy multiple cells; query results are de-duplicated.
- AABB query performs an exact AABB overlap test after broad-phase candidate collection.
- Radius query performs exact circle-to-AABB nearest-point distance after broad-phase collection.
- `update()` validates and computes the replacement entry before removing the old entry, so invalid bounds do not erase valid data.
- `maxCellsPerEntry` prevents accidental insertion of enormous bounds into unbounded cell loops.
- `queryAabb()` and `queryRadius()` return candidates; collision response and narrow-phase shape tests remain the caller's responsibility.

#### Determinism note

Do not use the returned candidate array order as gameplay order. Sort by a stable entity ID before applying order-sensitive logic, especially in replay or deterministic tests.

#### Limitations

Uniform grid only; no dynamic tree, quadtree, navmesh, raycast, sweep, polygon, 3D index, worker partition or auto cell-size tuning.

### 4.4 `@wgs/replay`

**Purpose:** capture and replay semantic gameplay commands against a game-specific deterministic simulation driver.

#### Public API

```ts
import { ReplayRecorder, ReplayPlayer } from '@wgs/replay';

interface GameState {
  tick: number;
  score: number;
}
interface GameCommand {
  amount: number;
}
const recorder = new ReplayRecorder<GameCommand>({ gameVersion: '1.0.0', seed: 2026 });
recorder.record(12, 'score.add', { amount: 100 });
const log = recorder.seal();

const player = new ReplayPlayer<GameState, GameCommand>(log, driver);
player.advanceTo(60);
```

#### Tick semantics

- Commands are recorded against the simulation tick on which they must be applied.
- A command for tick `N` is applied immediately before the driver advances from tick `N-1` to tick `N`.
- A snapshot is defined as state captured **after** its `tick` has completed.
- Restoring a snapshot at tick `S` skips commands at or before `S` and resumes at `S+1`.
- The driver must advance exactly one tick per `step()` call.
- `ReplayPlayer` calls optional `driver.initialize(log.seed)` once at construction; if omitted, the application must initialize its deterministic state from the log seed before playback.
- Backward playback requires restoring a snapshot; the player does not reverse state.

#### Payload and state constraints

Recorder payloads and snapshots are copied through JSON serialization. They must be JSON-compatible data (no functions, DOM nodes, class instances with hidden state, cyclic references, `BigInt`, `Map`, `Set`, `undefined` root values, or engine objects). A production game should define Zod schemas and versioned serializers around replay payloads and snapshots.

#### Limitations

No automatic FixedStepLoop hook, snapshot cadence scheduler, durable replay storage, compression, checksums, replay migrations, state hash comparison, cross-browser determinism guarantee, rollback netcode, authoritative server verification or physics determinism adapter is included.

## 5. Fixed-Step and Replay Integration Pattern

The game composition root should own the relationship between `FixedStepLoop`, input snapshots, systems and replay. The framework does not silently wire these capabilities together.

```ts
const fixedLoop = new FixedStepLoop({ stepMs: 1000 / 60, maxStepsPerFrame: 5 });

function onRenderFrame(frameDeltaMs: number) {
  fixedLoop.advance(frameDeltaMs, (fixedDeltaSeconds) => {
    const tick = fixedLoop.totalTicks + 1;
    const input = inputController.advanceFrame();
    const command = mapInputToGameCommand(input);
    if (command) recorder.record(tick, command.type, command.payload);
    applyGameCommand(command);
    systemScheduler.run(world, fixedDeltaSeconds, tick);
  });
  renderFromWorld(world);
}
```

**Important:** polling input once per render frame and consuming edge-triggered input in a fixed-step callback can lose or duplicate edges when one render frame contains zero or multiple simulation steps. Production integration must queue input events and consume them at explicit tick boundaries. The example above is conceptual; use the implemented `@wgs/input` TickInputQueue and [the integration guide](../implementation/TICK-INPUT-BOUNDARY.md) before recording input replay (ADR 0030). Identical grouping results require the same tick-stamped stream, not only raw event order.

## 6. Layering and Responsibilities

| Layer            | Owns                                                | Must not own                                         |
| ---------------- | --------------------------------------------------- | ---------------------------------------------------- |
| Game Domain      | game rules, scoring, board rules, combat rules      | Phaser objects, DOM, localStorage                    |
| Game Application | use cases, orchestration, save/replay decisions     | renderer internals                                   |
| Presentation     | visual objects, animations, UI                      | authoritative game rules                             |
| Kernel           | modules, services, events, commands                 | game-specific entity schemas                         |
| Simulation       | fixed ticks, seeded random, scheduling primitives   | browser rendering APIs                               |
| ECS              | entities, components, system order                  | engine display objects, game rules tied to one title |
| Object Pool      | generic object lifecycle                            | deciding what should be pooled                       |
| Spatial          | spatial candidate lookup                            | collision response / physics authority               |
| Replay           | command timeline, snapshots, playback orchestration | arbitrary object graph serialization                 |
| Adapter          | translate external SDK to framework port            | leaking SDK types into Domain                        |

## 7. Recommended Design Patterns

| Pattern          | Where                                        | Use when                                                     |
| ---------------- | -------------------------------------------- | ------------------------------------------------------------ |
| Adapter          | Phaser/Pixi/Three/Rapier/Colyseus            | isolate external SDKs                                        |
| Strategy         | pathfinding, targeting, scoring, spawn rules | algorithms must be swappable                                 |
| State Machine    | game flow, actor state, round lifecycle      | transitions need explicit rules                              |
| Command          | input-to-game action, replay                 | semantic actions need recording/testing                      |
| Observer         | EventBus                                     | decoupled notifications, not synchronous core state mutation |
| Repository       | saves, levels, remote content                | isolate persistence                                          |
| Object Pool      | bullets/effects/enemies                      | high churn is measured and allocation pressure matters       |
| ECS              | many independent entities/systems            | data-oriented updates are useful                             |
| Factory          | entities, scenes, modules                    | centralize construction and dependencies                     |
| Composition Root | each game app                                | make selected capabilities explicit                          |

Avoid Service Locator usage inside Domain. ServiceContainer is a composition mechanism; pass explicit dependencies into use cases and systems.

## 8. Testing Strategy

### 8.1 Unit tests

- ECS: generation reuse, stale handle, component replacement/removal, multi-component query, stable system ordering, unknown dependency and cycle detection.
- Object pool: prewarm, reuse, reset, duplicate release, overflow disposal, reset failure, terminal disposal and aggregated errors.
- Spatial: cell coverage, deduplication, exact overlap filter, negative coordinates, update/remove, invalid bounds preserving old entry, radius edge cases and cell cap.
- Replay: command order, JSON payload cloning, command-at-tick semantics, snapshot restore, driver tick mismatch, backwards playback rejection, malformed log rejection.

### 8.2 Integration tests to add

- FixedStepLoop + input event queue + replay recorder + ECS world.
- ECS entity IDs mapped to renderer objects and cleaned on despawn.
- Spatial hash broadphase candidates compared against brute-force AABB results over randomized fixtures.
- Object pool reset contract with actual Phaser GameObjects.
- Replay deterministic state hash across repeated runs on the same runtime.

### 8.3 Browser / performance tests to add

- Phaser Demo smoke test and lifecycle cleanup.
- IndexedDB browser tests across reload and schema migration.
- Spatial query benchmark at representative object counts.
- ECS update benchmark at 1k / 5k / 10k entities.
- Object pool allocation benchmark versus direct allocation.
- bundle-size regression test proving opt-in packages are not included in default Demo bundle.

## 9. Performance Guidance

These are profiling targets to measure, not guarantees supplied by the framework:

- 60 FPS budget: approximately 16.67 ms total frame time; reserve headroom for browser, render and UI.
- Keep simulation work within the configured fixed-step budget; avoid unbounded catch-up loops.
- Select spatial cell size near the typical interaction radius / object size; benchmark multiple values.
- Use `maxCellsPerEntry` to prevent pathological spatial insertion.
- Keep object pool retention bounded; pool only high-churn objects.
- Do not run ECS queries repeatedly inside nested loops; collect candidate sets once per phase or add query caching after profiling.
- Avoid allocating new arrays/objects in hot loops where measurement shows GC pressure.
- Profile actual target browsers and devices; desktop development metrics do not represent low-end mobile performance.

## 10. Security and Data Validation

- Replay logs and content manifests may be imported from untrusted files; validate schema, payload size, game version and allowed command types before execution.
- Never execute code from replay payloads or asset metadata.
- Asset URLs should be constrained by application policy (origin allowlist, local asset root, CDN host allowlist).
- Do not trust client replay results for competitive ranking or anti-cheat; verify with authoritative server simulation where required.
- Cap imported replay command count, snapshot size and asset manifest entry count in the application layer.

## 11. Migration from V1.4.0

- Existing V1.4 packages and APIs remain in place.
- Root and workspace package versions advance to `1.5.0`.
- New packages are additive and are not added to the default Demo dependencies.
- No breaking Contracts change is intended in V1.5.
- Existing games can adopt each capability independently.
- Run `pnpm install` and commit the regenerated `pnpm-lock.yaml` before enabling frozen-lockfile CI.

## 12. Definition of Done

The source-level V1.5 capability release is complete when the four packages and their unit tests are present, type-check, respect dependency boundaries, and are documented. Production adoption is complete only after the IDE backlog in `docs/implementation/IDE-IMPLEMENTATION-BACKLOG-V1.5.0.md` has been closed and real-browser/performance validation has been recorded.
