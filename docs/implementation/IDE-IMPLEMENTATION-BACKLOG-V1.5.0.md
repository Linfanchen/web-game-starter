# IDE Implementation Backlog — V1.5.0

> This is the handoff checklist for continuing in VS Code / Cursor / another code editor. It intentionally lists work that is not complete. Do not treat an interface, placeholder or design document as a finished integration.

## 0. Current baseline and next gates - 2026-12-09

This is a current checklist, not the original source-only handoff. Checked items identify implemented and verified scope; unchecked items retain their stated limits. The P0 documentation reconciliation reran `pnpm verify` (39 files / 264 tests and three builds), formatting and browser scenarios. After the game-library change, Edge passes all ten; default Chromium failed at launch because its bundled executable is absent. See [the validation report](../VALIDATION-V1.5.0.md) and [acceptance matrix](../acceptance/V1.5-ACCEPTANCE-MATRIX.md).

- [x] Verify installed Node.js 22.22.2 and pinned pnpm 10.12.1.
- [x] Configure CI frozen installation, formatting, verify and default Chromium E2E.
- [x] Run configured typechecks, architecture, lint, all unit tests and all reference app builds locally.
- [x] Run ten local Edge E2E scenarios and record exact browser coverage.
- [x] Reconcile README, implementation status, acceptance matrix and backlog with source and current command results.
- [ ] Install the Playwright-bundled Chromium revision and pass default `pnpm e2e` without a channel override.
- [ ] Verify fresh checkout / empty-cache frozen installation and generated-app workflows; existing-checkout and generated fixture checks reuse installed dependencies.
- [ ] Review the extensive existing working-tree changes and commit the intended source/lockfile baseline. No commit or remote CI execution is claimed here.

**Acceptance:** a clean checkout can install with the frozen lockfile, run quality/format/default browser checks and generate all supported templates without relying on preinstalled workspace dependencies. Local Edge results close browser regression coverage only for the current environment.

## Immediate follow-up order

1. Close clean-install/default-Chromium reproducibility gates above, recording actual failures and results.
2. Cache Waypoint static map/decorations, then run at least three matching untraced CPU-limited measurements and visual/lifecycle checks (see performance follow-up below).
3. Verify selected optional adapters against real pinned SDKs and add direct typechecking.
4. Review public API ownership/failure semantics and template onboarding costs against independent consumers.

Further ECS storage, pool policies and content/network capabilities below are conditional follow-ups. Their presence in this backlog does not make them prerequisites for every game.

## P0 — Runtime correctness and deterministic input boundary

- [x] Bind browser lifetime before asynchronous Phaser startup. Verify cancelled boot, startup failure, paused disposal, and same-page remount. See [ADR 0033](../adr/0033-cancellable-browser-game-startup.md).

### 1. Tick Input Queue

Implemented in `@wgs/input`, with Gem Runner integration. InputManager captures effective source-merged transitions immediately, including complete between-frame taps. TickInputQueue preserves them until their assigned fixed tick. See [the integration guide](TICK-INPUT-BOUNDARY.md) and ADR 0030 for live timing, reset, replay and capacity semantics.

Implement:

- [x] Add `TickInputQueue` in `packages/input`.
- [x] Capture effective semantic action transitions with monotonic event sequence numbers.
- [x] Assign live transitions to the next unprocessed simulation tick; accept explicit tick assignment for playback.
- [x] Provide immutable tick snapshots and plain JSON input records.
- [x] Define zero/multiple-step behavior and bounded pending input with atomic failure.
- [x] Define held-state carry-forward without repeating edge events.
- [x] Add canonical record validation/serialization and end-of-tick held-state/sequence restoration.
- [x] Test 0/1/2/5-step grouping, between-frame taps, multiple sources, blur, touch cancellation, gamepad aliases/disconnect and actual replay snapshot restoration.

**Acceptance:** the same explicitly tick-stamped transition stream and initial input state produce the same per-tick snapshots regardless of render-frame grouping. Live event order alone does not establish identical tick assignment across different polling schedules. Physical gamepad changes entirely between polls and cross-device determinism remain outside this guarantee.

### 2. Replay + FixedStepLoop integration

Waypoint supplies an app-owned `BattleDriver`, fixed-step command queue and hash; Mosaic supplies its own semantic replay driver. These are concrete references, not automatic universal wiring. Evidence: `apps/tower-defense/src/application/battle-application{,.test}.ts`, Puzzle application tests and the verified-wave browser scenario.

- [x] Add a game-owned replay driver reference integrating fixed-step advancement.
- [x] Record accepted Waypoint commands after assigning the next simulation tick.
- [x] Capture and restore Waypoint tick, domain state, RNG progress, projectiles and effects.
- [x] Apply commands before the target tick step; preserve ordering across wave-boundary checkpoints.
- [x] Supply a game-owned final-state hash and repeat-run/snapshot-restoration integration tests.
- [x] Bound game logs (Waypoint: 2,000 commands and 18,000 simulation ticks; Mosaic: 5,000 semantic actions) and capture Waypoint checkpoints at accepted wave boundaries.
- [ ] Define any additional periodic checkpoint policy only for games that need one.
- [ ] Add versioned external replay import/persistence, migrations and limits; internal logs are not an untrusted-file import API.

**Verified scope:** same-runtime Waypoint seed/log playback and midwave restore produce matching final state; the browser completes and verifies a whole wave. General replay persistence, cross-device bitwise determinism and universal ECS serialization remain outside this acceptance.

### 3. ECS structural safety

- [x] Validate World ownership and generation on every handle lookup or mutation.

- [ ] Add deferred structural command buffer for create/destroy/add/remove while systems are iterating.
- [ ] Define when deferred commands flush (end of phase or end of tick; choose one and document).
- [ ] Add optional `World.forEach`/query iteration that avoids allocating a full Entity[] per query only if benchmark justifies it.
- [ ] Add component schema/version registration for game-owned serialization.
- [ ] Add `WorldSnapshot` export/import only after defining component serializers.
- [x] Check create/destroy/reuse/query invariants against a seeded reference.
- [ ] Add benchmark fixtures at 1k, 5k and 10k entities.

**Acceptance:** structural mutations during iteration cannot corrupt iteration or silently skip/duplicate entities; benchmark baseline is published.

## P1 — ECS performance and gameplay integration

### 4. ECS performance evolution

- [ ] Profile Map-backed World first.
- [ ] If Map storage is the bottleneck, prototype archetype/chunk storage behind the same public API in a separate branch.
- [ ] Compare memory, add/remove cost, query throughput and iteration throughput.
- [ ] Do not migrate to archetypes without measured evidence and a migration plan.

### 5. Object Pool hardening

- [x] Roll back prewarm construction failures, continue cleanup and retain original/cleanup errors (ADR 0029).
- [x] Cache asset/bundle release operations, retaining pending completion and failures for all callers; verify coordination with manager disposal (ADR 0029).

- [ ] Add optional `maxActive` policy only if a real game needs a hard cap.
- [ ] Consider typed lease wrapper to catch use-after-release in development builds.
- [ ] Extend existing pool stats (created/disposed totals, active and available counts) with high-water mark, misses and reuse counts if consumers need them.
- [ ] Add Phaser GameObject Pool adapter or demonstrate Phaser Group reuse; choose one owner, do not double-pool.
- [ ] Add benchmark against direct allocation and engine-native reuse.
- [ ] Document reset contract for timers, tweens, event subscriptions, physics body, animation, visibility and parent/container membership.

**Acceptance:** no stale listeners/tweens/physics state survive a reuse cycle; benchmark demonstrates benefit for target workload.

### 6. Spatial system hardening

- [x] Demonstrate game-owned stable targeting order in Waypoint (`battle-model.ts`); Spatial itself does not impose gameplay order.
- [ ] Add brute-force oracle property tests over randomized AABBs, negative coordinates, zero sizes and cell boundaries.
- [ ] Add query statistics (cells visited, candidates tested, exact hits) behind an opt-in diagnostics flag.
- [ ] Benchmark cell sizes for target workloads.
- [ ] Add integration adapter that synchronizes entity transforms to spatial index at a defined simulation phase.
- [ ] Add circle/circle or polygon narrow phase only in a separate geometry package if multiple games need it.
- [ ] Evaluate dynamic AABB tree only for highly variable object sizes / sparse worlds.

**Acceptance:** indexed query results equal brute-force results for the supported AABB/radius semantics.

## P1 — Production Runtime and asset pipeline

### 7. Content Pipeline

- [x] Define app-owned source catalogs and `pnpm content:publish`. Ship the Playroom favicon through the production build.
- [ ] Integrate an atlas packer (choose and pin tool/version; do not hardcode an unmaintained package).
- [ ] Add image conversion and compression pipeline.
- [ ] Add audio transcoding and normalized metadata.
- [ ] Add GLTF optimization only for Three profile.
- [x] Generate SHA-256 file names and immutable catalog manifests. Verify local publish failure leaves the previous release readable.
- [ ] Add CDN upload as a pluggable publisher.
- [ ] Add incremental build and cache invalidation rules.
- [ ] Add preview report listing asset size, format, dimensions and missing references.

**Acceptance:** a clean build produces deterministic bundle manifests and deployable asset output; failed pipeline leaves previous published version intact.

### 8. Runtime adapter validation

- [x] Exercise pinned PixiJS 8.8.1 and Three.js 0.170.0 SDKs and typecheck both adapters.
- [x] Exercise WebGL context loss and restoration with Three.js in a browser.
- [ ] Verify ResizeObserver cleanup and hidden-tab pause/resume.
- [ ] Verify runtime destroy is idempotent and does not leak RAF/listeners/canvas.
- [ ] Create CLI Composition Templates for Pixi and Three only after their adapters pass.

**Acceptance:** each supported Runtime has an independently runnable sample and lifecycle test.

## P2 — Game vertical slices

### 9. Puzzle vertical slice (Block Blast-like, original implementation)

Mosaic implements the following behavior, verified by application tests and the two Mosaic browser scenarios. See [the game report](GAME-VERTICAL-SLICES-V1.5.0.md) for controls and limits.

- [x] Board model and placement validation.
- [x] Piece generation with seed.
- [x] Score/combo rules.
- [x] Undo/restart, save migration and newer-save protection.
- [x] Input mapping and responsive board presentation.
- [x] Semantic placement/undo/end replay in Node integration tests.
- [x] Basic touch-sized placement and keyboard activation browser checks.
- [ ] Comprehensive accessibility, assistive-technology and physical mobile-device acceptance.

### 10. Tower Defense vertical slice

- [x] Game-owned Transform, Health, Movement, Target, Attack, Projectile and Team components.
- [x] Game-owned spawn, targeting, movement, attack, projectile, damage and cleanup behavior.
- [x] Object pools for projectiles and transient effects.
- [x] Spatial hash for targeting candidates with stable game-owned ordering.
- [x] Seeded waves, snapshot/RNG restoration and three-wave win/loss tests.
- [x] Whole-wave snapshot playback, same-tick command regressions and browser replay verification.
- [x] Record a production-preview performance baseline for the current small workload.
- [ ] Validate higher representative entity/projectile counts and actual supported devices; the current peak of eight enemies does not establish high-entity acceptance.

**Verified scope:** both games consume shared public APIs while keeping game rules and serializers app-owned. Browser correctness, high-entity performance and device certification are separate gates.

## Current measured performance follow-up

- [x] Add production-preview gameplay sampling with environment/source metadata and raw observations.
- [x] Record three serial repetitions per game/desktop-touch viewport; all 12 unthrottled trials meet initial budgets.
- [x] Exercise strict budget enforcement: the 4× CPU diagnostic fails tower cadence/input/dropped-time targets while gameplay/replay still completes.
- [x] Capture a complete CPU-limited browser trace, engine render phases and mapped CPU stacks. The paired investigation identifies Graphics/Earcut rendering as the dominant cost; see [the diagnostic report](FULL-FRAME-DIAGNOSTICS.md) and ADR 0031.
- [ ] Cache static Graphics map/decorations and compare at least three untraced CPU-limited repetitions; verify visuals, lifecycle and resource cleanup before changing ECS/pool infrastructure. Evaluate remaining HUD cost after re-profiling.
- [ ] Repeat CPU-limited measurements and validate actual supported devices, sustained memory behavior and higher representative entity counts.

See [the baseline report](REAL-GAME-PERFORMANCE-V1.5.0.md). The three-wave tower peaks at eight concurrent enemies; this does not satisfy high-entity browser performance or real-mobile release gates.

## P2 — Replay data durability and trust

- [ ] Add Zod schemas for replay header, command types and snapshots in the consuming game.
- [x] Add text import byte/count/tick/nesting limits and replay format validation.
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

- [x] Frozen-lockfile CI configured; lockfile present and earlier existing-checkout frozen installs recorded.
- [x] Configured workspace and tooling typechecks pass with real installed dependencies.
- [x] All 264 local unit tests and all three reference app builds pass.
- [x] Puzzle and tower slices pass their current Node and Edge correctness coverage.
- [x] README/status/backlog/acceptance/validation reconciled against the current baseline.
- [ ] Intended working-tree and lockfile changes reviewed and committed.
- [ ] Clean installation and remote CI execution verified.
- [ ] Default bundled Chromium passes locally; add WebKit/Firefox when required by supported targets.
- [x] Pixi and Three directly typechecked and exercised. Verify optional SDK exclusion in default production builds.
- [x] Verify Hub navigation, refresh and asset loads from the assembled production outputs.
- [ ] Accept supported-device performance, sustained resource behavior and deployment hosting.
- [ ] Resolve or explicitly accept the demo chunk-size warning for the intended delivery target.

Historical performance reports retain their own source fingerprints and unresolved CPU-limited results. An unchecked release gate must not be inferred complete from source presence, an architecture check or a successful app build.
