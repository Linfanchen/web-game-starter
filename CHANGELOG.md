# Changelog

## Unreleased ? Kernel and Architecture Hardening

- Added opt-in full-frame Chrome timeline/CPU diagnostics, source-mapped hot stacks, LoAF observations and game/profile selection. Performance-only tower hooks now measure complete engine and render-submission phases. A paired CPU-limited investigation identifies Graphics/Earcut rendering work; rendering optimization remains a separate measured change (ADR 0031).

- Added TickInputQueue with bounded, atomic tick assignment, immutable snapshots, JSON records and end-of-tick input-state restoration. InputManager now retains between-frame taps and ordered aggregate transitions. Gem Runner consumes per tick; gamepad aliases/axes merge before state writes, and controller teardown avoids overflowing dying buffers. Simulation/replay dependencies are test-only (ADR 0030).

- ObjectPool now rolls back successful prewarm allocations on constructor failure, continuing cleanup and preserving construction/rollback errors. Asset/bundle leases share a cached release Promise so concurrent, reentrant and later calls await the same completion/failure; bundle access closes immediately (ADR 0029).

- Added `perf:games` for serial production-preview gameplay measurements, three repetitions per game/viewport, environment/source identity, raw observations, initial budgets and opt-in enforcement. Waypoint emits simulation/scene timings only in performance builds; normal builds retain no timing marks (ADR 0028).

- Added `wgs templates` and `create --template rules|fixed-step|phaser`, with isolated identities/ports, filtered copies, non-overwrite/rollback and generated-app guidance. Added `dom-local` manifest/profile support and real-source generation/typecheck/build/test coverage for all three entries (ADR 0027).

- RuntimeLifecycleController now shares one cached destruction promise across concurrent, repeated and reentrant calls, retaining cleanup failures for later callers instead of returning premature success (ADR 0012).

- Made RuntimeLifecycleController construction roll back partial browser bindings and observers, suppress late callbacks, and restore pauses it introduced. Cleanup failures are aggregated without skipping remaining resources; a failed constructor leaves runtime ownership with its caller (ADR 0012).

- Isolated replay recorder metadata, returned commands/log payloads, player input logs, driver command arguments and restored snapshot state using defensive JSON copies. Nested caller/driver mutations no longer alter recorded history or repeated playback (ADR 0021).

- LocalSaveStore now rejects reads/writes when either primary or pending has a newer schema, without altering either record. Newer-schema reads throw `SaveSchemaVersionError` rather than return null. Mosaic preserves these saves and clearly marks the current session as unsaved (ADR 0026).

- Fixed tower wave checkpoints capturing partial same-tick command effects, which could duplicate builds/upgrades during replay. Added four command-order regression scenarios.

- CommandBus now requires a command map associating each name with `CommandDefinition<Input, Output>`. Migrate `new CommandBus()` to `new CommandBus<Commands>()` and remove per-call input/output generics; execution infers the return type from the command name. This is a source-level API change.
- Added `ResourceScope` for sequential reverse-order cleanup with shared disposal results and aggregated failures. Demo initialization rollback and shutdown now use one scope, including immediate cleanup of partially initialized audio.
- Added compile-time command checks, scope lifecycle tests, and demo rollback/disposal integration tests. See ADR 0022 and the current V1.5 validation report.

- Architecture checks now discover all workspace apps/packages, parse imports with TypeScript, and enforce app layers, public exports, declared dependencies, lazy optional SDKs, and package/source cycles. Added 33 architecture fixture tests and included tooling in root typechecking; see ADR 0023.

- Added `composeResources` (Kernel) and `bindBrowserLifetime` (Runtime Core), used by DOM and Phaser game consumers for rollback, shutdown, HMR, and cached navigation preservation. See ADR 0025 and the shared composition reference.

## 1.4.0 — Runtime & Platform Infrastructure

### Added

- `@wgs/runtime-core`: browser lifecycle controller for visibility, resize and WebGL context loss/restoration.
- `@wgs/scenes`: engine-neutral logical Scene Manager with serialized start/replace/push/pop/restart/shutdown transitions and rollback attempts.
- `@wgs/input-browser`: keyboard, pointer, touch and gamepad adapters plus a single input-frame controller.
- `@wgs/audio-web`: WebAudio backend with explicit unlock, AudioBuffer registration, generated tone, named buses and voice tracking.
- Phaser Audio backend and Phaser Asset Loader.
- Asset Catalog / Bundle Manifest Zod schemas and validated manifest conversion.
- PixiJS and Three.js Runtime lifecycle factories; SDKs remain optional peers.
- Demo now uses browser input, touch action controls, logical scene flow, browser runtime lifecycle and a generated WebAudio collection cue.
- Added tests for scene transitions, gamepad mapping, runtime lifecycle, WebAudio backend and asset manifest validation.

### Changed

- `RuntimeAdapter` now supports optional `canvas` and `resize()` without breaking headless adapters.
- Kept Prettier format checking as a separate `pnpm format:check` gate.
- Architecture boundary checks cover Runtime Core, Scenes and browser platform packages.
- Workspace package versions bumped to 1.4.0.

### Explicit limitations

- Pixi / Three are Runtime lifecycle adapters, not complete CLI scaffold profiles.
- Phaser Asset Loader requires exclusive ownership of its Scene Loader queue during loads.
- Asset build pipeline (packing, compression, CDN, hash) remains future work.
- Touch adapter supports action zones, not analog virtual joystick axes.
- Audio unlock requires a user gesture.
- Full pnpm install, lockfile generation, Vitest, production build and Playwright E2E must be run in a network-enabled environment.

## 1.3.1 — Runtime and Infrastructure Hardening

### Correctness fixes

- Integrated `FixedStepLoop` into the Gem Runner Phaser Scene; gameplay model updates now run on fixed simulation ticks rather than variable render delta.
- Added monotonic save revisions and revision-aware pending-save recovery. A newer pending write is now preferred over an older but structurally valid primary save.
- Preserved backward compatibility with V1.3.0 save envelopes that do not contain a revision field.

### Resource lifecycle

- `AssetLoaderPort<TLoadedAsset>` now returns the loaded resource and receives that exact resource during unload.
- `AssetLease<TLoadedAsset>` exposes the loaded value; `AssetBundleLease.get()` exposes resources by asset ID while the bundle lease is active.
- Bundle acquisition now loads assets concurrently and waits for all outcomes before complete rollback.
- Added tests for resource handles, bundle access, concurrency and release semantics.

### Module lifecycle

- Added `AbortSignal` to `ModuleContext` so modules can cooperate with host shutdown and startup rollback.
- Added configurable per-module start/stop deadlines (defaults: 30s startup, 10s shutdown).
- Shutdown continues after an individual module stop timeout and aggregates teardown errors.

### Simulation and quality

- Added cumulative simulation tick count to `FixedStepLoop` results and reset behavior.
- Expanded unit tests for save recovery, asset values, fixed-step ticks and module cancellation/timeouts.
- Kept formatting as an explicit `pnpm format:check` gate; `pnpm verify` runs the quality pipeline.

### Validation status

- Core framework source packages pass a standalone strict TypeScript compile in this environment.
- Full pnpm install, Vitest, Vite production build and Playwright E2E remain unexecuted because the environment cannot reach `registry.npmjs.org` and pnpm is not installed locally.
- `pnpm-lock.yaml` is intentionally not fabricated. Generate it with pnpm 10.12.1 in a network-enabled environment, commit it, then switch CI to `pnpm install --frozen-lockfile`.

## 1.3.0 — Engineering Quality Upgrade

### Architecture

- Formalized engine-neutral Runtime, Renderer, Physics, Storage, Asset, Input, Audio and Network ports.
- Added explicit Domain / Application / Presentation separation in the Gem Runner vertical slice.
- Added architecture dependency-boundary checks.
- Clarified that PixiJS and Three.js are renderer adapters, not complete alternate game runtimes.

### Kernel

- Hardened ModuleHost lifecycle ordering, startup rollback, concurrent start and stop behavior.
- Added EventBus once listeners, stable unsubscribe behavior and listener error aggregation.
- Hardened CommandBus registration disposal.

### Infrastructure

- Added multi-source InputManager with per-frame action edges.
- Added AudioManager policy layer for master/per-sound volume, mute and backend disposal.
- Added reference-counted AssetManager with deduplicated loading, bundle leases and disposal.
- Added generic StateMachine with transition graph validation and rollback hooks.
- Added deterministic GameScheduler.
- Hardened FixedStepLoop and SeededRandom input validation.
- Added pending-save recovery and stricter schema validation to LocalSaveStore.

### Tooling and quality

- Improved CLI runtime profile readiness reporting and create safeguards.
- Added unit/contract tests and CI architecture checks.
- Added Chromium E2E coverage for game boot, pause, resume and restart.

### Known validation limitation

- Dependency installation and full pnpm/Vitest/Playwright execution remain to be run in a network-enabled environment. The current environment could not reach the npm registry. Core package type checks, adapter checks with SDK declaration stubs, CLI type checks, architecture checks and manual runtime checks were performed separately.

### V1.4 supplemental facilities

- Async IndexedDB save store with transactional revision checks.
- Bounded frame/simulation metrics sampled by Demo.
- Validation limitations explicitly recorded in docs/VALIDATION-V1.4.md.

## [1.5.0] — Scalable Game Systems

### Added

- Added optional `@wgs/ecs`: generation-safe entity handles, typed component stores, multi-component queries and deterministic phase/system ordering.
- Added optional `@wgs/object-pool`: prewarm, acquire/release, reset, bounded idle retention, cleanup aggregation and diagnostics.
- Added optional `@wgs/spatial`: uniform 2D spatial hash with AABB/radius candidate queries and bounded cell expansion.
- Added optional `@wgs/replay`: semantic tick commands, JSON-compatible payload snapshots and driver-based playback.
- Added Product Specification, Architecture & Technical Design, Implementation Status, IDE Backlog and Acceptance Matrix.
- Added ADR 0018–0021 for ECS, object-pool ownership, spatial hash and replay tick semantics.
- Extended architecture checks to include V1.5 packages and prevent optional V1.5 modules from entering the default Demo dependency graph.

### Design constraints

- New V1.5 capability packages are not default Demo dependencies.
- ECS is Map-backed and is not claimed as an archetype/high-performance ECS.
- Spatial hash returns broad-phase candidates and does not resolve collisions.
- Replay uses semantic commands and JSON-compatible state; it does not guarantee cross-platform deterministic physics.

### Verification

- New package source and tests are subject to local strict TypeScript / Vitest checks.
- Full workspace install, lockfile generation, Vitest execution, production build and Playwright E2E remain local verification steps until run with real dependencies.
