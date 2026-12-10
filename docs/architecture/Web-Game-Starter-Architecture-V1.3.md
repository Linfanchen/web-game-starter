# Web Game Starter — Architecture & Engineering Specification V1.3.0

> Status: **V1.3 engineering baseline**  
> Project: `web-game-starter`  
> Primary goal: build a reusable, engine-agnostic engineering foundation for medium-to-large web games.  
> Scope rule: this document distinguishes implemented code from planned capabilities. A contract or roadmap item is not considered implemented until it has an implementation, tests, and an acceptance result.

---

## 1. Executive Summary

Web Game Starter is a modular TypeScript game application framework. It standardizes the infrastructure that should be shared by multiple games while keeping gameplay rules and engine-specific presentation separate.

It is intentionally **not** a replacement for Phaser, PixiJS, Three.js, Rapier, or Colyseus. It composes these tools behind explicit ports and adapters.

V1.3 focuses on engineering quality rather than feature count:

1. Stabilize dependency direction and contracts.
2. Make module startup/shutdown deterministic under concurrent calls and failures.
3. Separate game Domain logic from Phaser Scene code.
4. Add engine-independent resource leases and state/scheduling primitives.
5. Make persistence recoverable and version-aware.
6. Add architecture checks and meaningful tests for lifecycle, failure and dependency boundaries.

### 1.1 Non-goals

V1.3 does not claim to provide a complete ECS, editor, world-streaming system, multiplayer server, asset build farm, account system, monetization backend, or a universal game engine. Those capabilities require separate implementation milestones and workload-specific validation.

### 1.2 Quality position

V1.3 is a **reusable foundation baseline**, not yet a fully proven production engine. It includes real implementations for the items listed in Section 15. It still needs dependency installation, lockfile generation, full CI execution and representative game vertical slices before production-readiness can be asserted.

---

## 2. Architecture Principles

| Principle                    | Rule                                                    | Why                                          |
| ---------------------------- | ------------------------------------------------------- | -------------------------------------------- |
| Dependency inversion         | Domain and Kernel depend on abstractions, not engines   | Engine replacement does not rewrite gameplay |
| Composition root             | Each game App assembles its modules and adapters        | Avoid hidden global initialization           |
| Small stable Kernel          | Kernel owns lifecycle and coordination only             | Prevent a framework god-object               |
| Capability-based extension   | Physics/network/audio/assets are opt-in                 | Avoid shipping unused SDKs                   |
| Deterministic simulation     | Gameplay time is advanced explicitly                    | Replay, testing and reproducibility          |
| Explicit lifecycle           | Every long-lived resource has release/dispose semantics | Prevent leaks and stale state                |
| Honest implementation status | Roadmap, contract and code are separate statuses        | Avoid architecture theatre                   |
| Testable boundaries          | Pure Domain and ports can be tested without a browser   | Fast feedback and reliable regression tests  |

---

## 3. Target Layering

```mermaid
flowchart TB
  APP[Game Apps / Composition Roots]
  APP --> APP_LAYER[Application Layer: Use Cases / Commands / Game Flow]
  APP_LAYER --> DOMAIN[Domain Layer: Rules / Entities / Scoring / Combat]
  APP_LAYER --> PORTS[Contracts / Ports]
  DOMAIN --> PORTS
  KERNEL[Kernel: Module Host / Events / Services] --> PORTS
  SIM[Simulation: Fixed Step / Scheduler / Random] --> PORTS
  ASSETS[Asset Manager] --> PORTS
  STATE[State Machine]
  PERSIST[Persistence] --> PORTS
  PORTS --> ADAPTERS[Adapters]
  ADAPTERS --> PHASER[Phaser Runtime]
  ADAPTERS --> PIXI[Pixi Renderer]
  ADAPTERS --> THREE[Three Renderer]
  ADAPTERS --> RAP[Rapier Physics]
  ADAPTERS --> COL[Colyseus Client]
  ADAPTERS --> PLATFORM[Browser / Cloud / Native APIs]
```

### 3.1 Layer responsibilities

| Layer                  | Owns                                                   | Must not own                               |
| ---------------------- | ------------------------------------------------------ | ------------------------------------------ |
| App / Composition Root | Dependency wiring, profile selection, startup order    | Core gameplay algorithms                   |
| Application            | Use cases, player commands, orchestration, game flow   | Phaser GameObjects or browser globals      |
| Domain                 | Rules, state transitions, scoring, combat, economy     | Rendering, DOM, storage SDKs, network SDKs |
| Kernel                 | Module lifecycle, event routing, service registration  | Game rules or engine objects               |
| Simulation             | Fixed time, deterministic scheduler, seeded randomness | Rendering and real-time browser timers     |
| Contracts              | Stable interfaces and shared types                     | Implementations or third-party imports     |
| Adapters               | Translate Port calls into SDK calls                    | Own game-specific business rules           |
| Infrastructure         | Build, tests, CLI, CI, telemetry hooks                 | Hidden gameplay behavior                   |

### 3.2 Dependency direction

```text
apps -> application/domain + packages + selected adapters
application -> domain + contracts
kernel -> contracts
simulation -> contracts (or no framework dependency)
assets -> contracts
persistence -> contracts
runtime adapters -> contracts + their own SDK
optional adapters -> contracts + optional peer SDK
contracts -> no framework package, no engine SDK
```

Forbidden dependencies:

- `packages/contracts` must not import any other workspace package or third-party runtime.
- `packages/kernel` may import only `@wgs/contracts` and its own local modules.
- `packages/simulation` must not import Phaser, PixiJS, Three.js, Rapier or Colyseus.
- `apps/*/game/domain` must not import DOM APIs, browser storage or engine packages.
- optional SDKs must be loaded with dynamic `import()` inside the selected adapter factory.
- `testkit` must not become a production dependency of core packages.

The executable check is `pnpm check:architecture`. It is a targeted guard, not a replacement for code review or full dependency-graph analysis.

---

## 4. Monorepo Package Map

```text
web-game-starter/
├── apps/
│   └── demo/
│       └── src/game/
│           ├── application/            # Use-case orchestration and save coordination
│           ├── domain/                 # Pure TypeScript GemRunner model
│           └── scenes/                 # Phaser rendering and input mapping
├── packages/
│   ├── contracts/                      # Shared Ports and contracts
│   ├── kernel/                         # ModuleHost, EventBus, CommandBus, ServiceContainer
│   ├── simulation/                     # FixedStepLoop, GameScheduler, SeededRandom
│   ├── state/                          # Generic StateMachine
│   ├── input/                          # Multi-source action state manager
│   ├── audio/                          # Audio policy manager
│   ├── assets/                         # Reference-counted AssetManager
│   ├── persistence/                    # Versioned LocalSaveStore
│   ├── content/                        # Zod manifest schemas
│   ├── runtime-phaser/                 # Phaser RuntimeAdapter
│   └── testkit/                        # MemoryStorage and test doubles
├── optional-adapters/
│   ├── runtime-pixi/
│   ├── runtime-three/
│   ├── physics-rapier/
│   └── adapter-colyseus/
├── tools/
│   ├── cli/
│   └── check-architecture.ts
├── docs/
│   ├── architecture/
│   └── adr/
└── e2e/
```

### 4.1 Package boundary rule

A package should exist when at least one of the following is true:

- it has a stable independent responsibility;
- it has a different dependency or release boundary;
- it needs to be optional for some game profiles;
- it is independently testable and reusable.

Do not create a package for every class. Too many tiny packages increase workspace overhead and make refactoring harder.

---

## 5. Contracts and Ports

`@wgs/contracts` is the dependency boundary. It contains types and minimal factories only.

### 5.1 Current ports

| Port                 | Contract responsibility                | Current implementation                                                                  |
| -------------------- | -------------------------------------- | --------------------------------------------------------------------------------------- |
| `RuntimeAdapter`     | Runtime pause/resume/destroy lifecycle | Phaser                                                                                  |
| `RendererPort`       | Renderer resize and dispose lifecycle  | Pixi, Three (canvas is exposed by adapter-specific return types)                        |
| `PhysicsPort`        | Fixed-step physics update and dispose  | Rapier                                                                                  |
| `RoomConnectionPort` | Session identity and room leave        | Colyseus                                                                                |
| `StoragePort`        | String key/value persistence           | Browser localStorage / MemoryStorage                                                    |
| `SaveStorePort`      | Versioned save/load/remove operations  | LocalSaveStore                                                                          |
| `AssetLoaderPort`    | Load/unload one asset descriptor       | Injected by App; engine loader is app-owned                                             |
| `InputPort`          | Poll action snapshots and dispose      | InputManager (source adapters are App-owned)                                            |
| `AudioPort`          | Play/stop/volume/dispose               | AudioManager wraps an injected backend; concrete WebAudio/Howler backend is future work |
| `NetworkPort`        | Message send/subscribe/disconnect      | Contract only in V1.3                                                                   |
| `ServiceRegistry`    | Explicit service token registration    | ServiceContainer                                                                        |
| `EventBusPort`       | Typed event subscription and dispatch  | EventBus                                                                                |

### 5.2 Contract rules

- Prefer narrow interfaces; do not make every adapter implement unrelated methods.
- Use `MaybePromise` only when an implementation legitimately needs asynchronous cleanup.
- Do not leak Phaser types into contracts.
- Do not return SDK instances from contracts. An adapter may expose an SDK-specific extended return type to its own consumer, but shared framework code must use the Port.
- Contracts are source-compatible boundaries; breaking changes require a version note and ADR.

### 5.3 Renderer vs Runtime

A renderer is not automatically a complete game runtime.

- Phaser adapter currently provides a game-loop RuntimeAdapter.
- Pixi and Three adapters currently provide RendererPort implementations.
- A future Pixi or Three game profile still needs a composition template, input integration, frame-loop ownership and scene lifecycle decisions.

This distinction prevents claiming that a canvas renderer alone is equivalent to a complete game runtime.

---

## 6. Kernel

### 6.1 ModuleHost

ModuleHost owns dependency ordering and lifecycle orchestration.

Responsibilities:

- validate module IDs and duplicate dependencies;
- resolve dependencies with topological ordering;
- detect missing modules and cycles at construction;
- start modules in dependency order;
- register a module for rollback before invoking its `start` hook;
- rollback partially started modules when startup fails;
- stop modules in reverse order;
- serialize concurrent `start()` / `stop()` calls;
- aggregate teardown failures without abandoning remaining modules.

State model:

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> starting
  starting --> running
  starting --> rolling_back: start failure
  rolling_back --> failed
  running --> stopping
  failed --> stopping: explicit cleanup
  stopping --> stopped
```

Lifecycle guarantees:

1. Multiple concurrent `start()` calls share one in-flight operation.
2. A `stop()` issued while startup is pending waits for startup to settle, then tears down whatever successfully registered.
3. Startup failure triggers reverse-order rollback.
4. A failing `stop()` hook does not prevent later modules from being stopped.
5. A stopped or failed host cannot be restarted; create a new host for a new game session.

A module's `stop()` must be idempotent where practical and should release only resources owned by that module.

### 6.2 ServiceContainer

ServiceContainer is deliberately a registry, not a dependency injection framework.

- Token creation is explicit and type-safe.
- Duplicate registration throws.
- Missing lookup throws with the token description.
- `remove()` and `clear()` only remove registrations; they do not automatically dispose values.
- The module that creates a resource remains responsible for its lifecycle.

Avoid hidden global service locators. Pass `ModuleContext` or explicit constructor dependencies.

### 6.3 EventBus

EventBus is a synchronous in-process event bus. A game can provide an event payload map to `EventBus<TEvents>` and `ModuleHost<TEvents>` to preserve event-name and payload types through `ModuleContext`.

- `on()` returns an unsubscribe function.
- `once()` unregisters before invoking the callback.
- Dispatch uses a snapshot so listener mutation does not corrupt iteration.
- A listener removed before its turn is skipped.
- Listener failures are collected; all remaining listeners are still invoked; failures are rethrown after dispatch.

Use events for facts that have happened. Use commands for requests to perform work. Do not use an untyped event bus as a substitute for all application APIs.

### 6.4 CommandBus

CommandBus routes one command type to one handler.

- Duplicate handler registration throws.
- `execute()` returns the handler result and propagates handler errors.
- The unregister function is idempotent and cannot accidentally remove a newer handler registered under the same key.

Commands are suitable for explicit player/application intent. They are not automatically persisted or replayed; replay support requires serializable command envelopes and deterministic execution rules in a later milestone.

---

## 7. Simulation

### 7.1 FixedStepLoop

Render frames are variable; gameplay simulation should use fixed steps when determinism matters.

```text
render frame delta
      |
      v
clamp maximum frame delta
      |
      v
accumulate elapsed time
      |
      +---- while accumulator >= fixed step and under max steps
      |          subtract fixed step
      |          run simulation(fixedDeltaSeconds)
      |
      v
report interpolation alpha + dropped time
```

Options:

- `stepMs`: simulation step duration, default approximately 16.667 ms.
- `maxFrameMs`: maximum frame time admitted to the accumulator.
- `maxStepsPerFrame`: maximum catch-up work per render frame.

The loop reports `droppedMs`. This is intentional time loss under overload; it must be observable in profiling rather than silently treated as accurate simulation time.

### 7.2 GameScheduler

GameScheduler uses simulation time, not `setTimeout` or `setInterval`.

- one-shot tasks;
- repeating tasks;
- cancellation by task ID;
- stable due-time ordering;
- a per-update callback cap;
- missed repeat intervals are skipped instead of creating unbounded catch-up loops.

Use it for gameplay cooldowns, spawn intervals, temporary effects and deterministic scripted events. Do not use it for network timeouts or UI wall-clock reminders.

### 7.3 SeededRandom

SeededRandom provides reproducible pseudo-random choices for gameplay and tests.

- The same seed produces the same sequence.
- Seed and integer bounds are validated.
- It is not cryptographically secure and must not be used for security, tokens or anti-cheat secrets.
- A replay format must persist the seed and all non-deterministic external inputs.

---

## 8. State Management

`@wgs/state` provides a small synchronous StateMachine.

Use it for finite, explicit state flows such as:

- game: boot → menu → loading → playing → paused → result;
- player: idle → moving → attacking → stunned → dead;
- level: locked → available → in-progress → completed.

Features:

- declared state set;
- optional transition graph;
- `onEnter`, `onUpdate`, `onExit` hooks;
- nested transition protection;
- rollback hooks if a transition callback fails.

Do not use one giant state machine for every game object. Prefer small state machines with a clear owner and bounded state set. Do not put asynchronous network workflows inside this synchronous StateMachine; use Application orchestration for those flows.

---

## 9. Input and Audio Management

### 9.1 InputManager

`@wgs/input` implements the `InputPort` action-state aggregator. It deliberately does not subscribe to DOM or engine events; a keyboard, pointer, touch or gamepad adapter feeds source states into it.

Frame contract:

1. An input adapter calls `setActionState(sourceId, action, isDown)` as physical state changes.
2. The App calls `advanceFrame()` exactly once at the chosen input-frame boundary.
3. The App calls `poll()` and reads an immutable snapshot of `isDown`, `wasPressed` and `wasReleased`.
4. Multiple sources are merged: an action remains down while at least one source holds it.
5. Removing a source releases its actions on the next `advanceFrame()` if no other source holds them.

This gives keyboard and gamepad the same logical action names (`move.left`, `confirm`, `pause`) without coupling gameplay code to physical key codes. Browser event listeners, key rebinding, touch controls and gamepad polling are platform adapters and are not included in V1.3.

### 9.2 AudioManager

`@wgs/audio` implements the `AudioPort` policy layer around an injected concrete backend.

Current behavior:

- validate and clamp master/per-call/per-sound volume values;
- set global master volume;
- mute/unmute while preserving the configured master volume;
- apply per-sound volume to newly started playback instances;
- stop one instance or all instances;
- idempotent backend disposal and aggregated cleanup errors.

The package does not include a WebAudio, Howler or Phaser sound backend. The backend owns actual decoding, playback, browser audio unlock and voice completion. Per-sound volume changes affect new playback calls; a future backend capability can update currently playing voices and implement buses, voice limits and music transitions.

## 10. Asset Management

`@wgs/assets` contains an engine-independent AssetManager driven by `AssetLoaderPort`.

### 10.1 Asset descriptor

```ts
interface AssetDescriptor {
  readonly id: string;
  readonly type: string;
  readonly source: string;
  readonly metadata?: Readonly<Record<string, unknown>>;
}
```

### 10.2 Lease lifecycle

```mermaid
flowchart TD
  A[App requests asset] --> B{Asset ID exists?}
  B -- no --> C[Create record and load once]
  B -- yes --> D{Descriptor matches?}
  D -- no --> E[Reject conflicting ID]
  D -- yes --> F[Increment reference count]
  C --> F
  F --> G[Return AssetLease]
  G --> H[Consumer releases lease]
  H --> I{Reference count is zero?}
  I -- no --> J[Keep asset loaded]
  I -- yes --> K[Unload through adapter]
  K --> L[Remove record]
```

Guarantees:

- concurrent requests for the same asset descriptor share one load operation;
- the same ID with a different descriptor is rejected;
- a bundle acquisition releases already-acquired leases if a later asset fails;
- each lease can be released once; repeated release is harmless;
- final release unloads the asset;
- manager disposal unloads all tracked assets and aggregates failures.

Important constraints:

- A loader must make `unload()` safe after a successful `load()`.
- Asset IDs must be globally unique within one manager.
- Do not unload assets while a consumer is still holding a lease.
- The current manager is an in-memory lifecycle manager, not a complete build-time asset pipeline.
- Atlas packing, texture compression, audio transcoding, CDN versioning, prefetch policies and memory budgets are future work.

---

## 11. Persistence

`LocalSaveStore` provides a small versioned save envelope.

```ts
interface SaveEnvelope<T> {
  schemaVersion: number;
  savedAt: number;
  data: T;
}
```

Behavior:

1. `save()` validates the key and positive integer schema version.
2. Serialize the envelope.
3. Write a pending key (`<key>.__pending`).
4. Replace the primary key.
5. Remove the pending key.
6. `load()` accepts the requested version or invokes an explicit migration for older versions.
7. Newer schema versions are not silently downgraded.
8. If the primary is invalid but a valid pending record exists, recover the pending record.

Limitations:

- Browser localStorage is synchronous and size-limited.
- This is not a cross-tab transaction or cloud-save system.
- The caller owns schema validation for `data`; use Zod or another decoder at the game boundary.
- Storage quota/security errors may still be thrown by the underlying platform and should be handled by the App.

Large saves, binary data and multi-device synchronization should use IndexedDB or a backend adapter in a later milestone.

---

## 12. Domain / Application / Presentation Separation

The Gem Runner example is the V1.3 reference vertical slice.

```text
apps/demo/src/game/
├── application/
│   ├── gem-runner-application.ts
│   └── gem-runner-application.test.ts
├── domain/
│   ├── gem-runner-model.ts
│   └── gem-runner-model.test.ts
├── scenes/
│   └── play-scene.ts
└── create-game.ts
```

### 12.1 Domain responsibilities

`GemRunnerModel` owns:

- player coordinates;
- gem coordinates;
- score and high score values;
- movement normalization and bounds;
- collision check;
- deterministic gem placement.

It does not know:

- Phaser Scene or GameObject;
- keyboard key codes;
- DOM elements;
- localStorage;
- canvas or rendering lifecycle.

### 12.2 Application responsibilities

`GemRunnerApplication` owns:

- creating/resetting a Domain model for a game session;
- loading the saved high score at session start;
- forwarding gameplay updates to the Domain model;
- persisting high-score changes through the `SaveStorePort`;
- reporting persistence failures without stopping gameplay.

### 12.3 Presentation responsibilities

`PlayScene` owns:

- drawing the player, gem and labels;
- translating keyboard state into a direction vector;
- calling the Application layer with elapsed time and bounds;
- rendering returned snapshots.

This separation is the minimum acceptable baseline for future games. More complex games should add Application Use Cases between UI/input and Domain rather than moving orchestration into Scenes.

---

## 13. Runtime and Optional Adapters

### 13.1 Default Phaser Runtime

`PhaserRuntimeAdapter` owns Phaser Game creation and lifecycle:

- create the Phaser Game;
- expose engine-neutral `RuntimeAdapter` state;
- pause/resume the game loop;
- destroy idempotently.

The game App still owns scene composition and application startup/shutdown order.

### 13.2 PixiJS and Three.js

Both are currently `RendererPort` adapters, not complete alternate runtimes.

- `createPixiRenderer()` lazily imports PixiJS and returns canvas, resize and dispose.
- `createThreeRenderer()` lazily imports Three.js and returns renderer, scene, camera, render, resize and dispose.

A future profile must decide who owns requestAnimationFrame, scene transitions, input polling and fixed-step updates. Do not duplicate these responsibilities between App and renderer.

### 13.3 Rapier

- `createRapierPhysics()` lazily imports Rapier and initializes one World.
- `step(deltaSeconds)` updates the physics world.
- `dispose()` frees native/WASM resources.
- The App decides how the fixed-step simulation calls PhysicsPort.

### 13.4 Colyseus

- `connectColyseusRoom()` lazily imports `colyseus.js`.
- It returns the room and a `RoomConnectionPort` compatible session handle.
- The adapter is client-only. Never put server credentials, server SDKs or authoritative game rules in the browser package.

---

## 14. Design Pattern Policy

Use a pattern only when it solves an observed problem.

| Pattern              | Where to use                                     | Guidance                                                         |
| -------------------- | ------------------------------------------------ | ---------------------------------------------------------------- |
| Adapter              | Third-party SDK boundaries                       | Required for engines and platform SDKs                           |
| Dependency Injection | App Composition Root / ModuleContext             | Prefer explicit construction over global service locator         |
| Strategy             | Pathfinding, scoring, combat rules               | Use when algorithms genuinely vary                               |
| State Machine        | Game flow, character states                      | Use bounded states and explicit transitions                      |
| Command              | Player intent and application use cases          | Serializable envelope required before replay support             |
| Observer             | Domain/application facts                         | Keep event names/payloads typed at feature boundary              |
| Factory              | Complex object construction                      | Avoid factories that only rename `new`                           |
| Repository           | Persistence boundary                             | Introduce when multiple persistence implementations exist        |
| Object Pool          | High-frequency short-lived objects               | Profile first; pooling can increase complexity                   |
| Composite            | Scene graph / nested gameplay objects            | Use when recursive composition is real                           |
| Decorator            | Buffs, modifiers, effect stacking                | Define stacking/priority semantics explicitly                    |
| ECS                  | High-count entities and data-oriented simulation | Optional profile/capability, not mandatory for every puzzle game |

### 14.1 Anti-patterns to avoid

- One global `GameManager` that owns all services, scenes, assets and game rules.
- Direct Phaser imports from Domain or Kernel.
- Every feature communicating through stringly-typed global events.
- Runtime switching engines after game boot without a defined migration lifecycle.
- Using ECS for a small turn-based puzzle because it sounds scalable.
- Premature pooling of objects that are not performance bottlenecks.
- Storing all game state in localStorage or all state in one giant global store.
- A single abstract interface with dozens of optional methods to satisfy every engine.

---

## 15. Testing and Quality Gates

### 15.1 Test levels

| Level              | What to test                                               | Tool                     |
| ------------------ | ---------------------------------------------------------- | ------------------------ |
| Unit               | Domain rules, StateMachine, Scheduler, RNG, save migration | Vitest                   |
| Contract           | Asset loader lifecycle, Runtime/Physics port behavior      | Vitest test doubles      |
| Module integration | Module dependency order, startup rollback, concurrent stop | Vitest                   |
| Architecture       | Forbidden imports and package boundaries                   | `check:architecture`     |
| Build              | App production bundle and TypeScript                       | Vite + TypeScript        |
| Browser E2E        | Game canvas boot and user-visible shell                    | Playwright               |
| Performance        | Frame time, memory, asset load and bundle size             | Future benchmark harness |

### 15.2 Required local verification

```bash
pnpm install
pnpm verify
pnpm exec playwright install chromium
pnpm e2e
```

### 15.3 CI policy

Until a committed `pnpm-lock.yaml` exists, CI may use `pnpm install --no-frozen-lockfile` for the initial dependency resolution. Once the lockfile is generated and committed, change CI to `pnpm install --frozen-lockfile`.

CI should run:

1. install dependencies;
2. typecheck all workspace packages with scripts;
3. architecture boundary check;
4. ESLint;
5. unit tests;
6. production build;
7. Playwright E2E in Chromium.

### 15.4 Acceptance criteria for V1.3

- [ ] `pnpm install` succeeds on Node 22 and pnpm 10.12.1.
- [ ] `pnpm typecheck` passes for all configured packages.
- [ ] `pnpm check:architecture` passes.
- [ ] `pnpm lint` passes.
- [ ] `pnpm test` passes.
- [ ] `pnpm build` passes.
- [ ] `pnpm e2e` passes in Chromium.
- [ ] Default Demo dependency graph excludes PixiJS, Three.js, Rapier and Colyseus SDKs.
- [ ] Lockfile is committed and CI uses frozen install.

The source tree and configuration are prepared for these checks, but the acceptance checklist must only be marked complete after the commands run successfully in a network-enabled environment.

---

## 16. V1.3 Implementation Status

| Capability                                     | Status                   | Code                                                      |
| ---------------------------------------------- | ------------------------ | --------------------------------------------------------- |
| Contracts / Ports                              | Implemented              | `packages/contracts`                                      |
| ModuleHost DAG and lifecycle                   | Implemented              | `packages/kernel/src/module-host.ts`                      |
| EventBus                                       | Implemented              | `packages/kernel/src/event-bus.ts`                        |
| CommandBus                                     | Implemented              | `packages/kernel/src/command-bus.ts`                      |
| ServiceContainer                               | Implemented              | `packages/kernel/src/service-container.ts`                |
| FixedStepLoop                                  | Implemented              | `packages/simulation/src/fixed-step-loop.ts`              |
| GameScheduler                                  | Implemented              | `packages/simulation/src/scheduler.ts`                    |
| SeededRandom                                   | Implemented              | `packages/simulation/src/seeded-random.ts`                |
| StateMachine                                   | Implemented              | `packages/state`                                          |
| InputManager                                   | Implemented core         | `packages/input` (physical input adapters are App-owned)  |
| AudioManager                                   | Implemented policy layer | `packages/audio` (concrete audio backend is not included) |
| AssetManager                                   | Implemented              | `packages/assets`                                         |
| LocalSaveStore                                 | Implemented              | `packages/persistence`                                    |
| Phaser Runtime lifecycle                       | Implemented              | `packages/runtime-phaser`                                 |
| Pixi Renderer adapter                          | Implemented adapter      | `optional-adapters/runtime-pixi`                          |
| Three Renderer adapter                         | Implemented adapter      | `optional-adapters/runtime-three`                         |
| Rapier Physics adapter                         | Implemented adapter      | `optional-adapters/physics-rapier`                        |
| Colyseus Room adapter                          | Implemented adapter      | `optional-adapters/adapter-colyseus`                      |
| Domain / Application / Presentation separation | Implemented in Demo      | `apps/demo/src/game`                                      |
| Architecture boundary checker                  | Implemented              | `tools/check-architecture.ts`                             |
| CLI                                            | Basic implementation     | `tools/cli`                                               |
| Browser keyboard / touch / gamepad adapters    | Not implemented          | App or optional platform adapter                          |
| WebAudio / Howler backend                      | Not implemented          | Optional audio backend adapter                            |
| Full Asset Pipeline                            | Not implemented          | Future milestone                                          |
| ECS                                            | Not implemented          | Future milestone                                          |
| Multiplayer authoritative server               | Not implemented          | Separate server project / future milestone                |
| World streaming / LOD                          | Not implemented          | Future milestone                                          |

---

## 17. Next Milestones

### V1.3.1 — Validation and Hardening

- Generate and commit lockfile.
- Execute all local/CI quality gates.
- Add browser-level tests for pause/resume/restart and save persistence.
- Add adapter contract tests with mocked SDK boundaries.
- Add dependency graph and bundle report to CI.

### V1.4 — Platform Adapters and Core Runtime Integration

- Browser input adapters: keyboard, pointer, touch, gamepad, action mapping and rebinding.
- Concrete WebAudio/Howler backend, audio buses, voice limits, unlock policy and music lifecycle.
- Scene/Screen orchestration separated from Phaser Scene internals.
- Asset manifest and preload groups connected to AssetManager.
- Lifecycle ownership rules for app, module, scene and resource leases.

### V1.5 — Scalable Gameplay Runtime

- Optional ECS package with query/system scheduling.
- Object pooling primitives only where benchmarked.
- Spatial partitioning and collision broadphase options.
- Replay-ready command envelopes and deterministic input recording.
- Performance telemetry: frame time, update time, dropped simulation time, asset memory.

### V2.0 — Production Profiles

- Verified 2D Phaser local profile.
- Pixi renderer profile with full composition template.
- Three.js 3D profile with camera/input/loop ownership.
- Optional Rapier physics profile.
- Online Phaser + Colyseus client profile and separately deployable authoritative server reference.
- Profile-specific CI, bundle budgets and browser compatibility matrix.

---

## 18. Architecture Decision Records

Important decisions are recorded under `docs/adr/`.

- ADR-0001: optional adapters and dependency isolation.
- ADR-0002: Domain / Presentation separation.
- ADR-0003: stable Contracts and narrow Ports.
- ADR-0004: Asset leases and reference-counted lifecycle.
- ADR-0005: testkit dependency direction.
- ADR-0006: action-based multi-source input manager.
- ADR-0007: audio policy and backend separation.

Any change that crosses package boundaries, changes lifecycle semantics, or introduces a mandatory SDK requires an ADR update.
