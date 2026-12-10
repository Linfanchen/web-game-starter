# New Game Implementation Guide — V1.5.0

This guide explains how to consume `web-game-starter` without turning every game into the same architecture. Shared infrastructure is reused; gameplay models and rules remain owned by each game.

Start with `pnpm wgs templates`, then choose `pnpm wgs create my-game --template rules` for the DOM puzzle pattern or `--template fixed-step` for the Phaser ECS tower-defense pattern. The small `phaser` reference remains the default. See [Game Template Entry Points](GAME-TEMPLATES.md) for installation, generated identities, customization and validation.

## 1. Recommended game repository layout

```text
apps/<game-id>/
├── public/
│   ├── assets/
│   └── favicon.svg
├── src/
│   ├── main.ts                    # browser entry
│   ├── app/
│   │   ├── create-game.ts         # composition root
│   │   ├── game-manifest.ts
│   │   └── game-services.ts
│   ├── domain/
│   │   ├── model/
│   │   ├── rules/
│   │   ├── events/
│   │   └── value-objects/
│   ├── application/
│   │   ├── commands/
│   │   ├── queries/
│   │   ├── use-cases/
│   │   └── ports/
│   ├── presentation/
│   │   ├── scenes/
│   │   ├── ui/
│   │   ├── animation/
│   │   └── view-models/
│   ├── systems/                   # optional ECS systems
│   ├── content/
│   │   ├── levels/
│   │   └── manifests/
│   └── styles/
├── tests/
│   ├── domain/
│   ├── application/
│   └── integration/
├── package.json
└── vite.config.ts
```

Do not create empty folders for every possible layer. Start with the smallest set that reflects actual code. Add `systems/` only if the game opts into ECS.

## 2. Capability selection matrix

| Game need                         | Select package                                       | Keep out when                                |
| --------------------------------- | ---------------------------------------------------- | -------------------------------------------- |
| Simple board rules                | game-owned Domain model                              | never add ECS just for fashion               |
| Many independent entities         | `@wgs/ecs`                                           | entity count and system complexity are small |
| Frequent bullet/effect creation   | `@wgs/object-pool`                                   | no allocation/GC evidence                    |
| Nearby unit/target queries        | `@wgs/spatial`                                       | a few objects can be checked linearly        |
| Session replay / bug reproduction | `@wgs/replay`                                        | no semantic command boundary exists yet      |
| 2D physics                        | Rapier adapter or engine physics                     | simple deterministic board movement          |
| Multiplayer                       | Colyseus client adapter + separately designed server | local single-player                          |

## 3. Composition Root responsibilities

`create-game.ts` is the only place that should know the concrete implementations selected for a game. It should:

1. validate the game and asset manifests;
2. create logger, event bus and service registry;
3. create the chosen Runtime adapter;
4. create browser input/audio/assets/persistence adapters;
5. create Domain and Application services with explicit dependencies;
6. create optional World/SystemScheduler/ObjectPool/SpatialHash/Replay only when needed;
7. register logical scenes and runtime lifecycle controller;
8. expose one `destroy()` method that cleans up in reverse ownership order.

Do not let Domain import `@wgs/runtime-phaser`, `phaser`, `window`, `document` or `localStorage`.

## 4. Puzzle game pattern (Block Blast-like)

A grid puzzle usually does not need ECS. Prefer an explicit aggregate/model:

```text
PuzzleDomain
├── Board
├── Piece
├── PlacementRules
├── LineClearRules
├── ScoreRules
└── GameStatus

PuzzleApplication
├── PlacePieceUseCase
├── GenerateNextPiecesUseCase
├── UndoMoveUseCase
├── RestartGameUseCase
└── SaveProgressUseCase

Presentation
├── BoardScene
├── PieceTrayView
├── DragController
└── ResultOverlay
```

Rules:

- Domain owns board occupancy and legal placement.
- Presentation owns drag previews and animation only.
- A placement becomes a semantic command (for example `piece.place`) after the user action is validated.
- Save the board state and seed; use replay only if undo/replay/bug reproduction is a real product requirement.
- Use state machine for `ready`, `dragging`, `resolving`, `game-over` if transitions become non-trivial.

## 5. Tower defense pattern

Tower defense is a better candidate for optional ECS, object pool and spatial indexing.

### 5.1 Suggested components

```ts
interface Transform2D {
  x: number;
  y: number;
  rotation: number;
}
interface Health {
  current: number;
  maximum: number;
}
interface Movement {
  speed: number;
  pathIndex: number;
}
interface Targeting {
  range: number;
  targetEntityIndex?: number;
}
interface Attack {
  damage: number;
  cooldownSeconds: number;
  elapsedSeconds: number;
}
interface Projectile {
  damage: number;
  targetEntityIndex: number;
  speed: number;
}
interface EnemyTag {
  waveId: number;
}
interface TowerTag {
  towerKind: string;
}
```

Create typed component tokens with `defineComponent<T>()`. Keep component data plain and serializable; keep Phaser GameObjects in a separate renderer map keyed by a stable entity identity.

### 5.2 Suggested system phases

| Phase       | System                 | Responsibility                                   |
| ----------- | ---------------------- | ------------------------------------------------ |
| pre-update  | InputCommandSystem     | consume tower placement/upgrade commands         |
| update      | WaveSpawnSystem        | create enemies at scheduled ticks                |
| update      | SpatialSyncSystem      | update spatial hash from transforms              |
| update      | TargetAcquireSystem    | query candidate enemies and select stable target |
| update      | EnemyMovementSystem    | advance along path                               |
| update      | TowerAttackSystem      | update cooldown and emit fire command            |
| update      | ProjectileSystem       | advance projectile and test candidate collision  |
| post-update | DamageResolveSystem    | apply damage in stable order                     |
| post-update | DeathCleanupSystem     | mark dead entities for destruction               |
| post-update | PresentationSyncSystem | update view models / renderer bindings           |

This is a reference ordering, not a built-in framework system set. Define the systems in the game repository.

### 5.3 Spatial index integration

- Index only entities that participate in the relevant query (for example active enemies).
- Update the index after movement and before target acquisition/collision candidate lookup.
- Remove entities from the index when despawned.
- Use a stable entity ID comparator before applying order-sensitive target selection.
- Keep narrow-phase collision and damage rules in game-owned systems.

### 5.4 Object pool integration

Good pool candidates:

- projectiles;
- hit effects;
- damage numbers;
- short-lived particles;
- repeated transient audio/visual effects where an engine-level pool is not already managing them.

Reset every mutable field and external registration on release: velocity, target, timer, animation, tween, event listener, physics body, visibility, alpha, parent/container and depth. If Phaser Group already provides the needed lifecycle, do not wrap it in a second pool without a benchmark.

## 6. Replay integration pattern

A game-specific driver should own:

- initial world creation from `seed`;
- current simulation tick;
- command dispatch;
- exactly one fixed simulation step;
- snapshot capture/restore including RNG state and all gameplay-relevant state.

Replay commands should be semantic (`tower.place`, `tower.upgrade`, `piece.place`), not raw key codes or pointer coordinates unless the game rules explicitly require those coordinates.

Use the implemented `TickInputQueue` from `@wgs/input` to assign captured transitions to simulation ticks, then record plain `toTickInputRecord()` payloads. See [the tick input guide](TICK-INPUT-BOUNDARY.md) for zero/multiple-step handling, snapshots, limits and live-assignment semantics. Do not record directly from browser event callbacks and assume render-frame timing is deterministic.

## 7. Testing checklist per game

- [ ] Domain rules have tests without Phaser/DOM.
- [ ] Application use cases test with fake repositories/adapters.
- [ ] Composition root can be created and destroyed repeatedly.
- [ ] Every acquired asset lease is released on scene exit.
- [ ] Every pooled object resets timers/listeners/tweens/physics state.
- [ ] ECS systems have explicit phase and stable order.
- [ ] Spatial results are compared to brute-force reference in tests.
- [ ] Replay uses semantic commands and captures RNG state.
- [ ] Mobile touch and browser visibility lifecycle are tested.
- [ ] Production build and bundle report are reviewed.
