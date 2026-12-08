# V1.5.0 Implementation Status & Verification Report

> Project: `web-game-starter`  
> Version: 1.5.0  
> Purpose: distinguish code that exists from production work that remains.

## 1. Release Summary

V1.5.0 adds four independent capability packages:

- `@wgs/ecs`
- `@wgs/object-pool`
- `@wgs/spatial`
- `@wgs/replay`

They are not added to `apps/demo` dependencies. This keeps the default Phaser demo bundle and dependency graph free of optional high-scale systems.

## 2. Implemented in Source

| Package / Area | Implemented source-level behavior | Relevant files |
|---|---|---|
| ECS | typed component tokens, generation-safe entity handles, add/get/require/has/remove, destroy, clear, multi-component query | `packages/ecs/src/component-type.ts`, `entity.ts`, `world.ts` |
| ECS scheduler | pre/update/post phases, priority, before/after constraints, stable registration tie-break, unknown/cross-phase/cycle errors | `packages/ecs/src/system-scheduler.ts` |
| Object Pool | factory, prewarm, acquire/release, reset, max idle retention, clear idle, terminal dispose, stats, aggregate cleanup errors | `packages/object-pool/src/object-pool.ts` |
| Spatial | uniform 2D spatial hash, insert/update/upsert/remove, AABB query, radius-vs-AABB query, candidate deduplication, bounds validation and cell cap | `packages/spatial/src/spatial-hash-2d.ts` |
| Replay | JSON-cloned semantic command payloads, monotonic tick/sequence log, end-of-tick snapshot, tick-by-tick playback, snapshot restore, log validation | `packages/replay/src/replay.ts` |
| Workspace | root/workspace package version set to 1.5.0; new packages have manifests and TS configs | `package.json`, `packages/*/package.json` |
| Tests | Vitest unit-test source for the new packages | `packages/{ecs,object-pool,spatial,replay}/src/*.test.ts` |
| Architecture checks | new packages included in dependency-boundary audit | `tools/check-architecture.ts` |
| Documentation | product spec, architecture spec, status report, IDE backlog, acceptance matrix, ADRs | `docs/` |

## 3. Deliberately Not Integrated into Demo

The default Gem Runner demo remains a small Phaser reference game. It does not use ECS, Object Pool, Spatial Hash or Replay by default. This is intentional: a simple puzzle/runner prototype should not acquire systems it does not need.

A separate ECS-heavy tower-defense vertical slice is not included yet. The framework packages are reference primitives; the consuming game must define its own components, systems, commands, snapshots and presentation mapping.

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
- No tick-input queue to preserve edge events when a render frame contains zero/multiple simulation steps.
- No snapshot scheduling, snapshot persistence, compression, checksums, state hashes, migrations or replay browser.
- Replay payload and snapshot data must be JSON-compatible; engine objects and class instances are not supported.
- No guarantee of bit-identical results across browsers, devices, physics engines or JavaScript runtimes.
- No rollback netcode or server authority.

### 4.5 Release / Tooling

- The current CLI still scaffolds the Phaser local 2D profile only.
- No dedicated ECS tower-defense or Pixi/Three starter profile.
- No production Content Pipeline (atlas packing, KTX2/Basis, audio transcoding, content hashing, CDN upload, patch delivery).
- No production profiling dashboard or enforced bundle/performance budgets.

## 5. Verification Status

### 5.1 Completed in this authoring environment

- New package source files and package manifests created.
- New package source passed strict TypeScript compile using the installed TypeScript compiler.
- New package test source passed TypeScript compile against a minimal Vitest type stub; this checks TypeScript syntax/types but is not a Vitest execution.
- New package APIs manually reviewed for stale entity handles, update rollback, pool cleanup, query filtering and replay tick boundaries.
- Compiled the four new package implementations to JavaScript and ran a Node smoke test covering ECS lifecycle/system phases, pool reuse/duplicate release, spatial queries/invalid-update rollback and replay tick playback/payload isolation; smoke test passed.
- Architecture boundary check executed with Node TypeScript stripping; passed.
- Archive contents and workspace package manifests are checked before packaging.

### 5.2 Not claimed as passed

- `pnpm install` against the registry.
- `pnpm-lock.yaml` generation.
- Full workspace `pnpm typecheck` with actual Phaser, Zod, Vitest, Vite and Playwright packages.
- Actual Vitest suite execution.
- Vite production build.
- Playwright browser E2E.
- Cross-browser tests, performance benchmarks and bundle analysis.

These steps require the user's local development environment with package registry access. Do not mark them complete until their real command output is reviewed.

## 6. Local Verification Commands

```bash
corepack enable
corepack prepare pnpm@10.12.1 --activate
pnpm install

pnpm typecheck
pnpm check:architecture
pnpm lint
pnpm test
pnpm build
pnpm format:check

pnpm exec playwright install chromium
pnpm e2e
```

After the first successful install, commit `pnpm-lock.yaml` and use frozen lockfile in CI:

```bash
pnpm install --frozen-lockfile
```

## 7. Release Decision

V1.5.0 is a source-level capability and documentation release. It is suitable to push to a feature branch for local integration and verification. It must not be described as production-verified until the local verification commands and the remaining IDE backlog are completed.
