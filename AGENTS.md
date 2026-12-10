# Repository Guidelines

## Purpose & Working Baseline

Web Game Starter is a modular, engine-agnostic TypeScript foundation for browser games. The current source baseline is V1.5.0. Phaser powers the Gem Runner reference app; shared infrastructure supports other games through narrow ports and optional adapters.

Before changing a subsystem, read its implementation, adjacent tests, relevant ADRs, and V1.5 implementation backlog. Specifications describe intended behavior; compare them with current code and command output. Existing validation documents record earlier environments and may lag the local checkout.

Keep game rules owned by each app. Extract reusable infrastructure into packages when there is a concrete shared responsibility. Select capabilities to fit the game rather than adding every available subsystem.

## Repository Map

| Location                                   | Responsibility                                                                     |
| ------------------------------------------ | ---------------------------------------------------------------------------------- |
| `apps/demo/src/main.ts`                    | Browser entry, page controls, and demo integration                                 |
| `apps/demo/src/game/create-game.ts`        | Composition root: concrete dependencies, startup, rollback, and shutdown           |
| `apps/demo/src/game/domain/`               | Engine-independent movement, collection, scoring, and seeded placement             |
| `apps/demo/src/game/application/`          | Session use cases and persistence through ports                                    |
| `apps/demo/src/game/scenes/`               | Phaser rendering, frame input sampling, fixed-step integration, and audio triggers |
| `packages/`                                | Reusable framework modules, each exposing `src/index.ts`                           |
| `optional-adapters/`                       | Optional Pixi, Three, Rapier, and Colyseus integrations                            |
| `tools/cli/`                               | Environment diagnostics, runtime profiles, and app scaffolding                     |
| `tools/check-architecture.ts`              | Dependency and domain-boundary checks                                              |
| `e2e/`                                     | Playwright browser scenarios                                                       |
| `docs/architecture/`, `docs/product/`      | Versioned technical and product specifications                                     |
| `docs/implementation/`, `docs/acceptance/` | Implementation status, backlog, game guidance, and acceptance criteria             |
| `docs/adr/`                                | Accepted architectural decisions                                                   |

Unit tests sit beside source files as `*.test.ts`. The demo draws its game objects procedurally and keeps its build-time favicon source and content catalog under `apps/demo/assets/`. Use app-owned source paths for content catalog inputs and `apps/<game>/public/assets/` for static files served directly.

Two independent game consumers live in `apps/puzzle` (Mosaic, DOM puzzle) and `apps/tower-defense` (Waypoint, Phaser + ECS/pool/spatial/replay). Run them with `pnpm dev:puzzle` and `pnpm dev:tower-defense`. Keep their rules and serializers app-owned; see ADR 0024.

## Module Responsibilities

| Package group                    | Main responsibility                                                                   |
| -------------------------------- | ------------------------------------------------------------------------------------- |
| `contracts`                      | Stable ports, service tokens, lifecycle and resource interfaces                       |
| `kernel`                         | Module dependency ordering, service registry, typed event/command buses               |
| `simulation`, `state`            | Fixed-step time, scheduler, seeded randomness, state transitions                      |
| `runtime-core`, `runtime-phaser` | Browser lifecycle coordination and concrete Phaser lifecycle/assets/audio integration |
| `scenes`                         | Logical scene flow, serialized transitions, and rollback                              |
| `input`, `input-browser`         | Action states and keyboard/pointer/touch/gamepad adapters                             |
| `audio`, `audio-web`             | Audio policy and WebAudio playback backend                                            |
| `assets`, `content`              | Loaded-resource leases, bundles, and Zod-validated manifests/catalogs                 |
| `persistence`                    | Versioned local saves and asynchronous IndexedDB storage                              |
| `ecs`                            | Generation-safe entities, component stores, stable queries and system ordering        |
| `object-pool`                    | Explicit acquire/release, reset, retention, and terminal disposal                     |
| `spatial`                        | 2D spatial hashing with exact AABB/radius filtering                                   |
| `replay`                         | Semantic tick commands, JSON-compatible snapshots and game-driven playback            |
| `testkit`                        | Port-based test doubles such as `MemoryStorage`                                       |

Spatial lookup supplies candidates and geometric filtering; game code owns collision response and targeting rules. Replay requires a game-specific driver. ECS does not supply game systems or renderer bindings. Colyseus supplies a client integration, with the authoritative server designed separately.

## Architecture & Dependency Boundaries

### Layers and imports

- Domain owns gameplay state and rules. Keep Phaser, DOM globals, browser storage, rendering, and concrete runtime adapters outside it.
- Application coordinates domain behavior with injected ports. Presentation converts input to application calls and renders snapshots.
- The composition root chooses implementations, connects services, and owns their lifetime. Keep concrete adapter selection there.
- Import other workspace packages through `@wgs/*` public exports. Declare dependencies using `workspace:*`; avoid relative imports into another package's `src/`.
- Contracts must remain independent of external and workspace packages. Kernel, runtime-core, scenes, and testkit use contracts as their only framework dependency.
- Keep testkit in consumers' development dependencies. Shared doubles should implement ports rather than import production implementations.
- `input-browser` may depend on input and contracts; `audio-web` may depend on contracts. Simulation must stay independent of engine/network SDKs.

Run `pnpm check:architecture` after dependency or layering changes. It automatically discovers all apps and workspace packages, parses imports with TypeScript, resolves tsconfig aliases, and checks declared dependencies, public exports, package/source cycles, and optional SDK loading. New `apps/*` receive the rules automatically. Local domain imports stay within domain; local application imports stay within domain/application. Keep shared pure models in domain and application ports in application. Both layers must avoid browser identifiers and concrete platform adapters. See ADR 0023 for policy details and static-analysis limits; passing does not establish semantic purity or SDK compatibility.

### Optional capabilities

ECS, object pools, spatial indexing, replay, alternative renderers, physics, and networking remain opt-in. The architecture checker rejects adding these packages to the default demo dependencies.

Optional adapters declare optional peer dependencies and load SDKs lazily. `.npmrc` disables automatic peer installation: consuming apps must explicitly install their selected adapter and SDK. Keep dynamic loading so an unused integration does not require its SDK at startup.

## Runtime, Simulation & Resource Rules

### Frame-to-tick flow

The engine owns its render loop. In the demo, `PlayScene.update()` samples browser actions once, passes frame milliseconds to `FixedStepLoop.advance()`, invokes application/domain updates with fixed seconds, then renders the latest snapshot. Preserve this unit boundary when changing timing code.

The demo uses 60 Hz steps, a 250 ms frame cap, and at most five steps per frame. Excess accumulated time is reported as dropped time. Reset simulation state at the appropriate scene lifecycle boundary; avoid introducing a competing animation loop.

InputManager captures effective transitions, including between-frame taps, with ordered sequence numbers. BrowserInputController returns them once per render frame. The demo enqueues them in TickInputQueue for the next unprocessed tick and consumes inside each fixed-step callback; zero-step frames retain events and later ticks carry held state without repeating edges. Multiple taps require inspecting ordered transitions rather than only boolean edge queries. See [the input guide](docs/implementation/TICK-INPUT-BOUNDARY.md) and ADR 0030.

Input buffers default to 4096 transitions and reject overflow before mutation. Reset input and simulation tick identity together at a new session boundary; snapshots restore held state and consumed input sequence, while the game resupplies future commands. Replay plain records via `toTickInputRecord`, not query-function snapshots. Only the same explicitly tick-stamped stream has render-grouping-independent input results; live next-tick assignment depends on observation timing. Seeded randomness and fixed ticks do not establish cross-device bitwise determinism.

Replay commands for tick N execute before advancing from N-1 to N. Snapshots represent the end of their tick. Preserve sequence ordering and JSON-compatible payloads; a game driver owns capture, restoration, initialization, and single-tick advancement, including gameplay-relevant RNG state.

### Shared composition

Prefer `composeResources(setup)` from Kernel for a new composition root: register cleanup immediately after acquisition, then use the returned `dispose` for normal shutdown. Use `bindBrowserLifetime` from Runtime Core at the browser entry to bind that cleanup to terminal pagehide and optional HMR. Cached navigation preserves the mounted game. These helpers do not create resources, choose adapters, own simulation, or define save/replay formats. See ADR 0025 and `docs/implementation/SHARED-COMPOSITION-REFERENCE.md`.

### Ownership and failure handling

- Module startup follows dependency order; shutdown unwinds started modules in reverse order. Preserve rollback when startup fails.
- Observe `ModuleContext.signal` during asynchronous startup. Timeouts do not terminate JavaScript work; prevent late completions from touching disposed resources. A failed or stopped module host is single-use.
- Make cleanup safe to repeat. Remove listeners, observers, timers, and external registrations; continue releasing other resources when one cleanup operation fails.
- Await runtime readiness before using asynchronously created surfaces. Respect explicit pause/resume, visibility changes, resize handling, and terminal destruction.
- Release every acquired asset lease. Concurrent acquisitions share loads; unloading follows the final release. Bundle failure must also release successful loads that finish later.
- Repeated asset/bundle release calls must share one operation and retain cleanup errors. Bundle access closes as release starts; await cleanup before relying on completion. Reentrant hooks must not await their own enclosing release operation.
- Reset pooled objects before retention, including game-specific timers, tweens, listeners, physics state, and scene membership. `maxRetained` limits idle objects; terminal disposal invalidates active references.
- Roll back successful pool prewarm allocations if construction fails. Continue disposal through failures and preserve both construction and cleanup errors. Pool hooks are synchronous; factories own partial resources that never return successfully.
- Keep engine objects outside ECS component data. Use the full runtime entity identity, including World and generation, when binding views to recycled entity indices. Use game-owned IDs in save and replay formats.
- Preserve ECS phase order (`pre-update`, `update`, `post-update`), explicit before/after constraints, and stable tie-breaking. Deferred structural mutation buffers remain future work.
- Save changes must preserve schema-version validation, explicit migration, and revision-based recovery of interrupted pending writes. Keep synchronous local-save and asynchronous IndexedDB contracts distinct.

## Setup, Build & Development

Use Node.js 22, with minimum version 20.19, and pnpm 10.12.1 as pinned by `packageManager`. Run commands from the repository root. In PowerShell, use `pnpm.cmd` if the `pnpm` script is blocked by execution policy.

```bash
corepack enable
corepack prepare pnpm@10.12.1 --activate
pnpm install
pnpm dev
```

The demo runs at `http://localhost:5173` with a strict port. Preserve `pnpm-lock.yaml` when changing dependencies and inspect unintended lockfile churn.

| Command                             | Scope                                                                               |
| ----------------------------------- | ----------------------------------------------------------------------------------- |
| `pnpm dev`                          | Run the Phaser demo with Vite                                                       |
| `pnpm build` / `pnpm preview`       | Build / preview the demo, not every app                                             |
| `pnpm typecheck`                    | Check architecture tooling and workspace packages' existing typecheck scripts       |
| `pnpm check:architecture`           | Check implemented architecture rules                                                |
| `pnpm lint`                         | Run ESLint across the repository                                                    |
| `pnpm format:check` / `pnpm format` | Check / apply Prettier formatting                                                   |
| `pnpm test` / `pnpm test:watch`     | Run Vitest once / watch for changes                                                 |
| `pnpm test:packages`                | Test ECS, pooling, spatial, and replay packages only                                |
| `pnpm verify`                       | Typecheck, architecture, lint, unit tests, then all app builds                      |
| `pnpm e2e`                          | Run configured Playwright Chromium scenarios                                        |
| `pnpm e2e:release`                  | Check built Hub navigation, IndexedDB, and the Pixi/Three SDK fixtures              |
| `pnpm verify:full`                  | Run `verify`, development E2E, and release E2E                                      |
| `pnpm perf:games`                   | Build and measure real Puzzle/Tower gameplay in browser preview, separately from CI |

`quality` and `verify` are aliases in effect. Formatting is a separate check. Recursive typechecking covers Pixi and Three with pinned SDK development dependencies. Add direct verification when changing Rapier or Colyseus, whose packages have no typecheck scripts.

## Creating or Extending a Game

```bash
pnpm wgs doctor
pnpm wgs profiles
pnpm wgs templates
pnpm wgs create my-puzzle --template rules
pnpm install --no-frozen-lockfile
pnpm --filter @games/my-puzzle dev
```

Choose `rules` for a DOM rules/puzzle reference (`dom-local`), `fixed-step` for the Phaser tower-defense reference with ECS/pools/spatial/replay, or `phaser` for the small Gem Runner reference (the legacy default). `--profile 2d-phaser-local` remains supported; `--profile dom-local` selects rules. Pixi/Three/online/headless app templates remain unavailable.

The generator sets `@games/<slug>`, a title, isolated save/replay identifiers and the first unconfigured dev port from 5173; use `--title` and `--port` to override. It excludes dependencies, build output, symlinks and local environment files, retaining `.env.example` and source tests. Review copied rules/content and commit the updated shared lockfile. See [GAME-TEMPLATES.md](docs/implementation/GAME-TEMPLATES.md).

Root `dev`, `build`, and `preview` continue targeting `@wgs/demo`; `build:games` and `verify` build all apps. Use package filters for new games; architecture checks discover them automatically, but browser scenarios/servers must be added explicitly. Create directories as code needs them. Board puzzles can use a plain domain model; entity-heavy games can opt into ECS, spatial indexing, and pools based on their workload.

## Coding Style & Naming

Follow `.editorconfig`, `.prettierrc.json`, `eslint.config.js`, and `tsconfig.base.json`:

- Two-space indentation, UTF-8, LF endings, final newline, and no trailing whitespace in code.
- Strict TypeScript, ES modules, ES2022 target, and `.js` extensions in relative TypeScript imports.
- Single quotes, semicolons, trailing commas, and Prettier's 100-character print width.
- Kebab-case filenames, PascalCase classes/interfaces/types, camelCase functions/members, and descriptive action/event identifiers such as `move.right` or `gem.collect`.
- Use type-only imports where applicable. ESLint rejects explicit `any`; validate unknown data at boundaries and narrow types.

Expose new public APIs through package barrels and keep implementation details local. Follow nearby code and tests; limit formatting changes to the task's scope. Use `pnpm exec prettier --write <file>` for targeted formatting.

## Testing & Validation

Vitest uses the Node environment and discovers `packages/**/*.test.ts`, `apps/**/*.test.ts`, `tools/architecture/**/*.test.ts`, `tools/cli/src/**/*.test.ts`, and `tools/performance/**/*.test.ts`. Keep domain and application tests independent of Phaser and DOM. Use injected fakes or `@wgs/testkit` doubles. Architecture and CLI tests use isolated temporary workspaces. CLI integration cases typecheck, build and test all generated templates using installed workspace dependencies; they do not establish clean-install compatibility. Tests added under optional-adapters or other tools require explicit runner configuration or another documented invocation.

```bash
pnpm exec vitest run packages/assets
pnpm exec vitest run apps/demo/src/game/domain/gem-runner-model.test.ts
pnpm exec playwright install chromium
pnpm e2e
```

Test the behavior affected by a change, especially existing subsystem invariants:

- Module dependency failures, cancellation, partial startup rollback, and repeated shutdown.
- Concurrent asset loads/releases and cleanup after bundle failure.
- Corrupt or incompatible saves, migration, and interrupted-write recovery.
- Stale ECS handles, system ordering constraints, and object reset/disposal.
- Spatial updates/removal and exact query results against a simple reference.
- Zero/multiple simulation steps, dropped time, seed reproducibility, and replay tick/snapshot boundaries.

No numeric coverage threshold is configured. Coverage configuration targets package source, and ordinary `pnpm test` does not enable a coverage run.

The development Playwright suite starts demo (4173), Puzzle (4174), and Tower Defense (4175). Coverage includes demo smoke, Puzzle touch/keyboard placement, save/resume/undo, and tower controls and complete wave replay. Run `pnpm e2e:release` after `pnpm build:games` to test built Hub navigation and assets on port 4180. Its browser fixture on port 4181 exercises IndexedDB and pinned renderer SDKs. Extend assertions for visible behavior changes rather than assuming canvas visibility proves gameplay correctness.

Run targeted checks while developing, then `pnpm verify` for code changes and E2E for browser/runtime changes. Check formatting separately. Report commands actually executed, outcomes, skipped checks, and material coverage gaps. Documentation-only changes generally need formatting and content verification rather than the full game suite.

For performance changes, use `pnpm perf:games` and the [measurement guide](docs/implementation/REAL-GAME-PERFORMANCE-V1.5.0.md). It uses isolated `dist-performance/` output, production preview ports 4274/4275 and serial desktop/touch-viewport trials. Keep raw reports under ignored `test-results/performance/`; record environment, source fingerprint and repeat variation. Distinguish rAF cadence, scene CPU time, simulation batches, GPU time and real-device evidence. Timing budgets warn by default; `--enforce` opts into failure. Do not compare CPU-throttled and unthrottled runs as the same baseline, or run competing verification during a measurement. New games need explicit workloads.

Use `--game tower-defense --profile desktop --runs 1 --cpu-rate 4 --trace` to focus full-frame diagnosis. Keep a matching untraced run; profiler results are attribution evidence, not a replacement baseline. Preserve raw timeline/profile files and source-map metadata. Never sum inclusive trace events, sampled parent/child stacks or unrelated phase percentiles. Engine render submission does not measure GPU completion. See [the diagnostic report](docs/implementation/FULL-FRAME-DIAGNOSTICS.md) and ADR 0031 before choosing a performance refactor.

## Commit, Pull Request & Documentation Guidelines

The checkout has no established commit history yet. Use the README's `feat: ...` convention as a starting point; choose concise imperative descriptions and suitable prefixes such as `fix:`, `docs:`, or `refactor:`.

A pull request should explain the concrete problem and resulting behavior, affected apps/packages, linked issues or acceptance criteria, verification results, and remaining limitations. Include screenshots for visual changes. Keep changes focused and avoid unrelated generated files or mass formatting.

Record dependency/lifecycle/ownership decisions in `docs/adr/` using the existing numbered naming pattern. Update relevant implementation status, backlog, or acceptance documents when capability status changes. Distinguish source implementation, typechecking, unit execution, production build, and browser validation; claim each only with supporting evidence.

Keep secrets and local configuration out of version control. `.env` and `.env.*` are ignored except `.env.example`; use examples for documented configuration. Keep generated `dist/`, coverage, Playwright reports, and test results out of commits.
