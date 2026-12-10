# V1.5.0 Implementation Status & Verification Report

> Project: `web-game-starter`  
> Version: 1.5.0  
> Purpose: distinguish code that exists from production work that remains.

## 1. Release Summary

**Local update (2026-12-09):** real-dependency `pnpm verify` now passes, including 264 tests and all three reference app production builds. CLI tests also generate, typecheck, build and test each template. Pool construction rollback and shared asset release results are covered by fourteen new cases (ADR 0029). Frozen installation and formatting checks pass locally; browser acceptance is tracked separately in [the validation report](../VALIDATION-V1.5.0.md). The real-game performance tool passes its three-run unthrottled baseline but exposes a tower budget failure under 4× CPU throttling; see [measured results](REAL-GAME-PERFORMANCE-V1.5.0.md). Section 5 records the current rechecked baseline; historical authoring results remain in the validation report. This update does not close the production integration backlog.

V1.5.0 adds four independent capability packages:

- `@wgs/ecs`
- `@wgs/object-pool`
- `@wgs/spatial`
- `@wgs/replay`

They are not added to `apps/demo` dependencies. This keeps the default Phaser demo bundle and dependency graph free of optional high-scale systems.

## 2. Implemented in Source

| Package / Area      | Implemented source-level behavior                                                                                                                 | Relevant files                                                                              |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| ECS                 | typed component tokens, generation-safe entity handles, add/get/require/has/remove, destroy, clear, multi-component query                         | `packages/ecs/src/component-type.ts`, `entity.ts`, `world.ts`                               |
| ECS scheduler       | pre/update/post phases, priority, before/after constraints, stable registration tie-break, unknown/cross-phase/cycle errors                       | `packages/ecs/src/system-scheduler.ts`                                                      |
| Object Pool         | factory, prewarm, acquire/release, reset, max idle retention, clear idle, terminal dispose, stats, aggregate cleanup errors                       | `packages/object-pool/src/object-pool.ts`                                                   |
| Spatial             | uniform 2D spatial hash, insert/update/upsert/remove, AABB query, radius-vs-AABB query, candidate deduplication, bounds validation and cell cap   | `packages/spatial/src/spatial-hash-2d.ts`                                                   |
| Replay              | JSON-cloned semantic command payloads, monotonic tick/sequence log, end-of-tick snapshot, tick-by-tick playback, snapshot restore, log validation | `packages/replay/src/replay.ts`                                                             |
| Tick input          | Effective ordered transitions, bounded queue, immutable tick records and input-state restoration; Gem Runner integration                          | `packages/input/src/`, `apps/demo/src/game/scenes/play-scene.ts`                            |
| Shared composition  | Reverse cleanup and partial setup rollback; browser pagehide/HMR lifetime binding                                                                 | `packages/kernel/src/compose-resources.ts`, `packages/runtime-core/src/browser-lifetime.ts` |
| Game consumers      | Mosaic rules/undo/saves/replay; Waypoint ECS/pools/spatial/fixed ticks and snapshot/hash replay                                                   | `apps/puzzle/`, `apps/tower-defense/`                                                       |
| CLI templates       | Workspace-local phaser, rules and fixed-step app generation, namespace isolation and generated-source checks                                      | `tools/cli/src/`                                                                            |
| Workspace           | root/workspace package version set to 1.5.0; new packages have manifests and TS configs                                                           | `package.json`, `packages/*/package.json`                                                   |
| Tests               | Vitest unit-test source for the new packages                                                                                                      | `packages/{ecs,object-pool,spatial,replay}/src/*.test.ts`                                   |
| Architecture checks | new packages included in dependency-boundary audit                                                                                                | `tools/check-architecture.ts`                                                               |
| Documentation       | product spec, architecture spec, status report, IDE backlog, acceptance matrix, ADRs                                                              | `docs/`                                                                                     |

## 3. Deliberately Not Integrated into Demo

The demo app now has two HTML entries: `index.html` is the Playroom game library (category/search/navigation only), while `gem-runner.html` loads the existing Gem Runner composition. Root `pnpm dev` starts all three game servers. The Phaser CLI template opens its game directly and omits library-only files. See [ADR 0032](../adr/0032-game-library-entry-points.md).

The default Gem Runner demo remains a small Phaser reference game. It does not use ECS, Object Pool, Spatial Hash or Replay by default. This is intentional: a simple puzzle/runner prototype should not acquire systems it does not need.

Independent Mosaic and ECS-heavy Waypoint slices are now included under `apps/puzzle` and `apps/tower-defense`; see GAME-VERTICAL-SLICES-V1.5.0.md. The framework packages are reference primitives; the consuming game must define its own components, systems, commands, snapshots and presentation mapping.

## 4. Known Limitations

### 4.1 ECS

- Map-backed component stores; no archetype/chunk storage.
- No query cache, component change tracking, structural command buffer or deferred entity destruction.
- No world serialization, restore, entity relationship/hierarchy, tags, groups or prefab authoring.
- No worker/thread execution, SIMD, memory pooling or editor inspector.
- SystemScheduler is synchronous and does not schedule async systems.
- Query result order is stable by entity index in one World instance, but that does not make floating-point or external side effects deterministic.

### 4.2 Object Pool

- `maxRetained` caps idle retained objects, not total active objects.
- No active hard cap, async factory, lease wrapper, automatic return, priority eviction or engine-specific pool.
- `dispose()` invalidates active references; the caller must ensure no consumer continues using them.
- Pooling is not automatically faster; benchmark against direct allocation and engine-native groups.

### 4.3 Spatial

- Uniform 2D grid only.
- No collision response, narrow-phase polygon/circle intersection, raycast, sweep, 3D, navmesh, quadtree or dynamic AABB tree.
- Query result order must not be treated as deterministic gameplay order; sort by stable IDs.
- `cellSize` must be tuned to game object sizes and interaction patterns.

### 4.4 Replay

- No automatic connection to FixedStepLoop, InputManager, ECS or SaveStore.
- TickInputQueue now preserves captured transitions across zero/multiple-step frames, with immutable tick records and input-state restoration (ADR 0030). Games still own tick assignment, complete replay drivers and versioned file envelopes; unobserved gamepad changes between polls cannot be recovered.
- Core supplies no automatic snapshot scheduling, persistence, compression, checksums, state hashes, migrations or replay browser. Waypoint supplies its own wave-boundary checkpoint, game-state hash and verified playback; these are app-owned examples, not universal core policies.
- Replay payload and snapshot data must be JSON-compatible; engine objects and class instances are not supported.
- No guarantee of bit-identical results across browsers, devices, physics engines or JavaScript runtimes.
- No rollback netcode or server authority.

### 4.5 Release / Tooling

- The CLI scaffolds `rules` (DOM puzzle), `fixed-step` (Phaser ECS tower defense), and the legacy `phaser` reference. See [template entry points](GAME-TEMPLATES.md).
- Pixi/Three/online/headless composition templates remain unavailable. Generated apps require this workspace; new browser scenarios are configured separately.
- Playroom emits a hashed favicon and immutable catalog. The local content publisher updates a release pointer after installing the complete build. Atlas packing, KTX2/Basis, audio transcoding, CDN upload and patch delivery remain open. See [ADR 0035](../adr/0035-world-identity-and-content-releases.md).
- No production profiling dashboard or enforced bundle budget. Real-game frame/response/simulation budgets and opt-in enforcement now exist; CPU-limited Waypoint misses those targets, and target-device validation remains open.

## 5. Verification Status - rechecked 2026-12-09

The current existing checkout was checked on Windows, Node.js 22.22.2 and pnpm 10.12.1. These results supersede the original source-only handoff status.

| Check                                       | Current result                                                                                                                        |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm verify`                               | Passed: tooling/configured workspace typechecks, architecture, lint, 39 Vitest files / 264 tests, and all three app production builds |
| `pnpm format:check`                         | Passed before reconciliation and after final documentation edits                                                                      |
| `pnpm e2e`                                  | Failed before browser scenarios could execute: bundled Chromium headless shell revision 1255 is missing                               |
| `PLAYWRIGHT_CHANNEL=msedge` with `pnpm e2e` | Passed all ten scenarios after the library change, including navigation and complete-wave replay verification                         |
| Install                                     | Not rerun in this reconciliation; earlier existing-checkout frozen/offline installs are historical evidence                           |

The typecheck now includes Pixi and Three. The development E2E uses Vite dev servers. The automated release suite adds built-library navigation, refresh and resource checks, plus live IndexedDB and Pixi/Three browser fixtures. See [ADR 0034](../adr/0034-persistence-replay-and-release-verification.md) and the latest entry in the validation report. Full gameplay on production previews and the demo chunk-size warning remain open.

Clean-clone/empty-cache installation, default bundled Chromium execution, remote CI, Rapier and Colyseus SDK acceptance, cross-browser/device behavior and production performance certification remain open. The recorded CPU-limited tower budget failure remains unresolved.

See [the validation report](../VALIDATION-V1.5.0.md) for commands, app sizes, historical evidence and coverage limits, and [the acceptance matrix](../acceptance/V1.5-ACCEPTANCE-MATRIX.md) for capability-level evidence.

## 6. Local Verification Commands

```bash
corepack enable
corepack prepare pnpm@10.12.1 --activate
pnpm install

pnpm typecheck
pnpm check:architecture
pnpm lint
pnpm test
pnpm build:games
pnpm format:check

pnpm exec playwright install chromium
pnpm e2e
```

CI is already configured for frozen installation. Review and commit the lockfile with intentional dependency changes; clean-clone installation remains a separate gate:

```bash
pnpm install --frozen-lockfile
```

## 7. Release Decision

V1.5.0 has a locally verified engineering baseline for the configured packages and three reference apps, with ten Edge correctness scenarios. It is not production-certified. Release gates still include reproducible clean installation, the default browser environment, selected adapter SDK acceptance and supported-device/performance validation. No commit, push or remote CI result is claimed by this report.
