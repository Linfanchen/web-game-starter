# Web Game Starter — Product Specification V1.5.0

> Product: `web-game-starter`  
> Release: **V1.5.0 — Scalable Game Systems**  
> Product type: reusable Web Game Engineering Framework / TypeScript Monorepo  
> Baseline: V1.4.0  
> Status: engineering starter + reference implementation; not a finished commercial game engine.

## 1. Product Overview

Web Game Starter is a modular, engine-agnostic engineering foundation for building browser games with TypeScript. It provides reusable infrastructure, stable contracts, runtime adapters, testing tools, and project conventions so each game project can focus on gameplay rules, level design, content, presentation, and monetization.

It is intentionally **not** a new rendering engine and does not attempt to replace Phaser, PixiJS, Three.js, Rapier, or Colyseus. It coordinates these technologies through narrow adapters and keeps optional capabilities out of the default application dependency graph.

### 1.1 Product promise

A new game should be able to start from a tested composition template and reuse infrastructure instead of rebuilding:

- lifecycle and module orchestration;
- fixed-step simulation and deterministic command boundaries;
- input, audio, assets, scenes, and persistence;
- optional ECS, object pooling, spatial indexing, and replay;
- architecture checks, tests, CI, and project documentation.

The promise is incremental reuse, not a claim that every game type is already implemented by the starter.

## 2. Target Users

| User                        | Need                                               | Starter value                                       |
| --------------------------- | -------------------------------------------------- | --------------------------------------------------- |
| Solo / indie game developer | Avoid rebuilding infrastructure for every game     | Ready-to-compose packages and example game          |
| Small game studio           | Consistent project structure and engineering rules | Monorepo boundaries, ADRs, quality gates            |
| Gameplay engineer           | Keep game rules independent of rendering engine    | Domain/Application separation and Contracts         |
| Technical lead              | Review extensibility and long-term maintenance     | explicit ports, adapters, module lifecycle, tests   |
| Tooling / build engineer    | Repeatable project creation and asset workflows    | CLI, manifest schemas, CI and future pipeline hooks |

## 3. Supported Game Categories

The framework is designed to support these categories through different profiles and optional modules. Support means the architecture can host the game; it does not mean a complete game template is included for every category.

| Category                     | Recommended baseline                   | Optional capabilities                                 |
| ---------------------------- | -------------------------------------- | ----------------------------------------------------- |
| Block puzzle / 2048 / Sudoku | Phaser + Domain state model            | replay, save, input                                   |
| Match-3 / merge              | Phaser + board model                   | object pool for effects, replay                       |
| 2D runner / platformer       | Phaser + fixed-step simulation         | object pool, spatial hash, physics                    |
| Tower defense                | Phaser + simulation systems            | ECS, object pool, spatial hash, Rapier if justified   |
| Bullet-hell / action         | Phaser or Pixi                         | ECS, object pool, spatial hash, physics               |
| Card / turn-based strategy   | Phaser + state machine + command model | replay, save, content schema                          |
| Lightweight 2.5D / 3D        | Three.js Runtime Adapter               | Rapier, spatial index, asset pipeline                 |
| Multiplayer casual game      | selected Runtime + network adapter     | Colyseus client, authoritative backend (not included) |

## 4. Product Principles

1. **Small core, optional capabilities** — ECS, physics, networking, replay, and spatial indexing are not mandatory for every game.
2. **Dependency inversion** — Domain does not import engine SDKs, DOM, or storage implementations.
3. **Composition over framework magic** — each game explicitly assembles its modules at the composition root.
4. **Engine ownership is respected** — adapters translate lifecycle and resource operations; they do not replace engine internals.
5. **Determinism is explicit** — fixed ticks and semantic commands provide a foundation; they do not guarantee cross-platform bit-identical simulation automatically.
6. **Resource ownership is explicit** — assets, audio voices, scenes, and pooled objects have clear acquisition and release rules.
7. **No premature universal abstractions** — only reusable capabilities belong in shared packages; game-specific rules remain in game applications.
8. **Verification before claims** — source presence, type-checking, unit tests, production builds, and browser E2E are reported separately.

## 5. V1.5 Scope

### 5.1 Included in V1.5

| Capability               | Package                                                    | Product responsibility                                                        |
| ------------------------ | ---------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Entity / Component World | `@wgs/ecs`                                                 | generation-safe entity handles, typed component stores, component queries     |
| System Scheduler         | `@wgs/ecs`                                                 | deterministic phase and before/after ordering                                 |
| Object Pool              | `@wgs/object-pool`                                         | reuse high-churn objects with reset/dispose ownership                         |
| Spatial Hash 2D          | `@wgs/spatial`                                             | broad-phase AABB and radius queries                                           |
| Replay primitives        | `@wgs/replay`                                              | semantic command log, tick-based playback, state snapshots                    |
| Documentation            | `docs/product`, `docs/architecture`, `docs/implementation` | product contract, technical design, delivery and remaining-work specification |
| ADR                      | `docs/adr/0018`–`0021`                                     | decisions and trade-offs for the new modules                                  |

### 5.2 Explicitly out of scope

- Archetype/chunk ECS, SIMD, WebAssembly, multithreaded ECS, worker scheduler.
- Physics collision resolution, navmesh, pathfinding, dynamic AABB tree, broadphase integration with Rapier.
- Networked deterministic lockstep, rollback netcode, server authority, anti-cheat.
- Built-in game-specific systems such as combat, buffs, towers, waves, inventory, quests, economy, or card rules.
- Visual ECS inspector, level editor, scene editor, visual scripting, hot reload.
- Automated sprite packing, KTX2/Basis compression, audio transcoding, CDN publishing, asset hashing and patch delivery.
- Commercial services such as analytics backend, accounts, payment, ads, leaderboards, cloud saves.

## 6. Product Architecture

```text
Game App / Composition Root
  ├─ Product-specific Domain
  ├─ Product-specific Application Use Cases
  ├─ Presentation / Engine Scenes
  └─ Explicitly selected shared capabilities
       ├─ Kernel / Simulation / State
       ├─ Runtime / Scenes / Input / Audio / Assets
       ├─ Persistence / Content
       └─ Optional: ECS / Object Pool / Spatial / Replay / Physics / Network

Contracts & Ports
  └─ Engine / Browser / Storage / Network Adapters
```

### 6.1 Package tiers

| Tier                  | Packages                                                                           | Default policy                                                                               |
| --------------------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Core contracts        | `contracts`                                                                        | always available                                                                             |
| Core runtime          | `kernel`, `simulation`, `state`, `runtime-core`, `scenes`                          | selected by application                                                                      |
| Browser services      | `input`, `input-browser`, `audio`, `audio-web`, `assets`, `persistence`, `content` | selected by application                                                                      |
| Engine adapters       | `runtime-phaser`, optional Pixi / Three                                            | choose one primary renderer runtime per app unless an intentional multi-canvas design exists |
| Scale capabilities    | `ecs`, `object-pool`, `spatial`, `replay`                                          | opt-in per game                                                                              |
| External integrations | Rapier, Colyseus                                                                   | opt-in and adapter-bound                                                                     |
| Engineering tools     | CLI, Testkit, architecture check, CI                                               | development-time tooling                                                                     |

## 7. Core User Workflows

### 7.1 Create a new game

1. Run `pnpm wgs doctor` and confirm the local environment.
2. Generate a project from a supported profile (currently Phaser local 2D).
3. Define game manifest and capability selection.
4. Implement Domain models and Application use cases.
5. Bind Presentation scenes to use cases and Runtime ports.
6. Add optional packages only after the game requirement is clear.
7. Run architecture checks, type checks, unit tests, build, and E2E.

### 7.2 Add a high-entity-count gameplay subsystem

1. Model entity data using `@wgs/ecs` component types.
2. Register systems with explicit phase and ordering constraints.
3. Keep engine display objects in Presentation and map them from entity state.
4. Use `@wgs/object-pool` only for measured high-churn objects.
5. Use `@wgs/spatial` for broad-phase candidate lookup, not collision resolution.
6. Benchmark with representative entity counts before adopting the modules in production.

### 7.3 Record and replay a session

1. Convert player/browser input to semantic game commands.
2. Record commands at the simulation tick on which they should be applied.
3. Record the random seed and game/replay format versions.
4. Capture snapshots at a defined end-of-tick boundary.
5. Replay through a game-specific driver that applies commands and advances one tick at a time.
6. Validate deterministic state hashes in the game project (hashing is not included in V1.5).

## 8. Non-functional Requirements

| Area            | Requirement                                                                                                          |
| --------------- | -------------------------------------------------------------------------------------------------------------------- |
| Maintainability | strict TypeScript, small packages, explicit ownership, ADR for material architecture decisions                       |
| Extensibility   | capability packages can be adopted independently without importing engine SDKs into Domain                           |
| Runtime safety  | idempotent cleanup where appropriate; stale entity handles rejected                                                  |
| Performance     | bounded spatial cell expansion; object pool idle retention limit; no hidden background polling in core packages      |
| Determinism     | stable system order and tick-addressed replay commands; game must avoid nondeterministic side effects in replay path |
| Testability     | core packages can be tested in Node without rendering engine or browser                                              |
| Portability     | browser-first; no server runtime requirement for local games                                                         |
| Security        | untrusted asset manifests and replay payloads must be validated by consuming application before use                  |

## 9. Success Metrics and Acceptance

V1.5 is accepted as a framework capability release when:

- all new packages type-check under strict TypeScript;
- entity generation invalidates stale handles;
- ECS queries return only alive entities containing all requested component types;
- system scheduler rejects unknown/cross-phase dependencies and cycles;
- object pool rejects duplicate releases and disposes overflow/terminal objects;
- spatial hash updates are safe when invalid bounds are supplied and queries filter false positives;
- replay applies commands at documented tick boundaries and restores an end-of-tick snapshot;
- new packages remain absent from the default Demo dependency graph;
- docs distinguish implemented primitives from production integrations;
- local install, full test, build and browser E2E are completed before declaring the release production-verified.

## 10. Product Risks

| Risk                                                | Impact                          | Mitigation                                                                               |
| --------------------------------------------------- | ------------------------------- | ---------------------------------------------------------------------------------------- |
| Treating minimal ECS as a full high-performance ECS | performance mismatch            | keep API small; benchmark and add archetype storage only when needed                     |
| Overusing object pools                              | complexity and stale state bugs | pool only measured high-churn allocations; require reset policy                          |
| Spatial query result order used as gameplay order   | nondeterministic outcomes       | sort by stable entity ID before applying gameplay decisions                              |
| Replay assumes deterministic physics                | divergent playback              | document deterministic boundary; use snapshots and state hashes; test per target runtime |
| Generic framework absorbs game-specific features    | bloated core                    | keep combat, buff, wave, inventory etc. in game-level modules until proven reusable      |
| Optional packages become accidental defaults        | bundle growth                   | architecture check and dependency graph audit                                            |

## 11. Release Definition

V1.5.0 is an engineering capability release and reference implementation. It is not a production certification. The release artifact must include the complete source tree, product specification, architecture specification, ADRs, implementation status, IDE handoff backlog, and validation report.
