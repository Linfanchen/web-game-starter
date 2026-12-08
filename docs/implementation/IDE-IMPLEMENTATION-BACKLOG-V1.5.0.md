# IDE Implementation Backlog — V1.5.0

> This is the handoff checklist for continuing in VS Code / Cursor / another code editor. It intentionally lists work that is not complete. Do not treat an interface, placeholder or design document as a finished integration.

## 0. First: install and establish a reproducible baseline

- [ ] Run `corepack enable` and activate pnpm 10.12.1.
- [ ] Run `pnpm install` from repository root.
- [ ] Resolve any peer dependency, lockfile or package export warnings.
- [ ] Commit generated `pnpm-lock.yaml`.
- [ ] Change CI install to `pnpm install --frozen-lockfile`.
- [ ] Run `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, `pnpm e2e` and save the actual logs.
- [ ] Fix all failures before beginning new feature work.

**Acceptance:** a clean clone can install and run all quality commands without relying on locally cached dependencies.

## P0 — Runtime correctness and deterministic input boundary

### 1. Tick Input Queue

Current gap: browser input produces render-frame snapshots. A render frame may contain zero or multiple fixed simulation steps, so edge-triggered `pressed/released` events can be lost or applied more than once if consumed naively inside `FixedStepLoop.advance()`.

Implement:
- [ ] Add `TickInputQueue` (prefer `packages/input` or a separate `packages/input-simulation` package).
- [ ] Capture raw semantic action transitions with monotonic event sequence numbers.
- [ ] Assign transitions to the next unprocessed simulation tick.
- [ ] Provide immutable `InputFrame` per simulation tick.
- [ ] Define behavior when one render frame produces zero steps and when it produces multiple steps.
- [ ] Define held-state carry-forward without repeating edge events.
- [ ] Add deterministic serialization for replay input frames.
- [ ] Add tests for 0/1/2/5 simulation steps per render frame, press+release between frames, multiple sources, blur and focus loss.

**Acceptance:** the same ordered input event stream produces the same per-tick InputFrame sequence regardless of render-frame grouping.

### 2. Replay + FixedStepLoop integration

- [ ] Add a `ReplaySimulationDriver` reference implementation or a documented integration helper.
- [ ] Record commands only after deterministic tick assignment.
- [ ] Capture and restore simulation tick, RNG state, domain state and relevant system state.
- [ ] Define whether replay command is applied before or after system phases (current contract: before the target tick's step).
- [ ] Add state hash hook supplied by the game (do not hardcode a universal hash algorithm in core yet).
- [ ] Add deterministic repeat-run integration test.
- [ ] Add snapshot interval policy and maximum replay log size in the game layer.

**Acceptance:** same initial snapshot + seed + command log produces matching state hashes after N ticks on the same target runtime.

### 3. ECS structural safety

- [ ] Add deferred structural command buffer for create/destroy/add/remove while systems are iterating.
- [ ] Define when deferred commands flush (end of phase or end of tick; choose one and document).
- [ ] Add optional `World.forEach`/query iteration that avoids allocating a full Entity[] per query only if benchmark justifies it.
- [ ] Add component schema/version registration for game-owned serialization.
- [ ] Add `WorldSnapshot` export/import only after defining component serializers.
- [ ] Add randomized property tests for create/destroy/reuse/query invariants.
- [ ] Add benchmark fixtures at 1k, 5k and 10k entities.

**Acceptance:** structural mutations during iteration cannot corrupt iteration or silently skip/duplicate entities; benchmark baseline is published.

## P1 — ECS performance and gameplay integration

### 4. ECS performance evolution

- [ ] Profile Map-backed World first.
- [ ] If Map storage is the bottleneck, prototype archetype/chunk storage behind the same public API in a separate branch.
- [ ] Compare memory, add/remove cost, query throughput and iteration throughput.
- [ ] Do not migrate to archetypes without measured evidence and a migration plan.

### 5. Object Pool hardening

- [ ] Add optional `maxActive` policy only if a real game needs a hard cap.
- [ ] Consider typed lease wrapper to catch use-after-release in development builds.
- [ ] Add pool diagnostics: high-water mark, misses, created/reused counts.
- [ ] Add Phaser GameObject Pool adapter or demonstrate Phaser Group reuse; choose one owner, do not double-pool.
- [ ] Add benchmark against direct allocation and engine-native reuse.
- [ ] Document reset contract for timers, tweens, event subscriptions, physics body, animation, visibility and parent/container membership.

**Acceptance:** no stale listeners/tweens/physics state survive a reuse cycle; benchmark demonstrates benefit for target workload.

### 6. Spatial system hardening

- [ ] Add optional stable result comparator or document caller sorting helper.
- [ ] Add brute-force oracle property tests over randomized AABBs, negative coordinates, zero sizes and cell boundaries.
- [ ] Add query statistics (cells visited, candidates tested, exact hits) behind an opt-in diagnostics flag.
- [ ] Benchmark cell sizes for target workloads.
- [ ] Add integration adapter that synchronizes entity transforms to spatial index at a defined simulation phase.
- [ ] Add circle/circle or polygon narrow phase only in a separate geometry package if multiple games need it.
- [ ] Evaluate dynamic AABB tree only for highly variable object sizes / sparse worlds.

**Acceptance:** indexed query results equal brute-force results for the supported AABB/radius semantics.

## P1 — Production Runtime and asset pipeline

### 7. Content Pipeline

- [ ] Define source asset folder convention and manifest generation command.
- [ ] Integrate an atlas packer (choose and pin tool/version; do not hardcode an unmaintained package).
- [ ] Add image conversion and compression pipeline.
- [ ] Add audio transcoding and normalized metadata.
- [ ] Add GLTF optimization only for Three profile.
- [ ] Generate content hashes and immutable bundle manifests.
- [ ] Add CDN upload as a pluggable publisher.
- [ ] Add incremental build and cache invalidation rules.
- [ ] Add preview report listing asset size, format, dimensions and missing references.

**Acceptance:** a clean build produces deterministic bundle manifests and deployable asset output; failed pipeline leaves previous published version intact.

### 8. Runtime adapter validation

- [ ] Add real PixiJS SDK integration test with pinned peer version.
- [ ] Add real Three.js SDK integration test with pinned peer version.
- [ ] Add WebGL context lost/restored browser test.
- [ ] Verify ResizeObserver cleanup and hidden-tab pause/resume.
- [ ] Verify runtime destroy is idempotent and does not leak RAF/listeners/canvas.
- [ ] Create CLI Composition Templates for Pixi and Three only after their adapters pass.

**Acceptance:** each supported Runtime has an independently runnable sample and lifecycle test.

## P2 — Game vertical slices

### 9. Puzzle vertical slice (Block Blast-like, original implementation)

- [ ] Board model and placement validation.
- [ ] Piece generation with seed.
- [ ] Score/combo rules.
- [ ] Undo/restart and save migration.
- [ ] Input mapping and responsive board presentation.
- [ ] Replay log for semantic placements.
- [ ] Accessibility and mobile touch tests.

### 10. Tower Defense vertical slice

- [ ] ECS component schema: Transform, Health, Movement, Target, Attack, Projectile, Team.
- [ ] System phases: spawn, target acquisition, movement, attack, projectile, damage, cleanup.
- [ ] Object pool for projectiles and transient effects.
- [ ] Spatial hash for target candidate lookup.
- [ ] Deterministic wave schedule and seeded spawn.
- [ ] Snapshot/replay for one complete wave.
- [ ] Benchmark at representative enemy/projectile counts.

**Acceptance:** the same framework supports a low-complexity puzzle slice and a higher-entity-count tower-defense slice without adding game-specific systems to Kernel.

## P2 — Replay data durability and trust

- [ ] Add Zod schemas for replay header, command types and snapshots in the consuming game.
- [ ] Add replay file size/count limits and import validation.
- [ ] Add replay format migrations.
- [ ] Add optional compression and checksum at application layer.
- [ ] Add save/replay persistence adapter (IndexedDB or file export) only after storage contract is chosen.
- [ ] Never trust client replay for competitive rewards without server verification.

## P3 — Multiplayer / online capabilities (separate release)

- [ ] Define server-authoritative simulation boundary.
- [ ] Define network command schema and validation.
- [ ] Add reconciliation / prediction only for games that need it.
- [ ] Add reconnect, timeout, room migration and graceful degradation.
- [ ] Add server-side replay verification if competitive mode requires it.
- [ ] Keep Colyseus client adapter optional; server deployment is a separate project.

## Final release gate

- [ ] Lockfile committed and frozen-lockfile CI enabled.
- [ ] All workspace packages type-check with real dependencies.
- [ ] Unit tests pass in CI.
- [ ] Production build succeeds.
- [ ] Playwright E2E passes on Chromium; add WebKit/Firefox when needed.
- [ ] Optional package bundle isolation verified.
- [ ] Puzzle and tower-defense vertical slices validated.
- [ ] Performance baselines documented for supported target devices.
- [ ] README, Product Spec, Architecture Spec, ADR and Validation Report match actual code.
