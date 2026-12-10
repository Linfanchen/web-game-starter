# Validation Report - V1.5.0

## World identity and immutable content releases

- `pnpm verify` passed with 278 Vitest tests in 40 files and all three production builds. ECS tests cover cross-world rejection, stable query membership and seeded mutation checks. Generated Phaser templates build with the content compiler.
- Edge passed 16 development and 10 release scenarios. The production content scenario verifies that Playroom and Gem Runner use the same release and that the bytes served for the catalog and icon match their SHA-256 paths.
- `pnpm content:publish apps/demo/assets apps/demo/assets/catalog.json test-results/playroom-content` produced the same release as the Vite build. Local tests force an install failure and verify that the previous pointer, catalog and asset still work. The demo chunk-size warning remains. See [ADR 0035](adr/0035-world-identity-and-content-releases.md).

## Persistence, replay, and release verification

- `pnpm verify` passed with 271 Vitest tests in 39 files, Pixi and Three adapter typechecks, architecture, lint and all three production builds. The existing Gem Runner chunk-size warning remains.
- `PLAYWRIGHT_CHANNEL=msedge` with `pnpm e2e:release --workers=3` passed nine scenarios. These cover deployed subpaths and refresh from staged production files, optional-SDK exclusion from the shipped bundles, two-tab IndexedDB revision conflicts, malformed and newer envelopes, Pixi/Three lifecycle, and actual Three WebGL context loss and restoration.
- `pnpm install --offline --frozen-lockfile` passed in the existing checkout. Browser validation used local Edge and software WebGL. Remote CI, Rapier and Colyseus SDK behavior, real devices, and production gameplay performance remain open.

See [ADR 0034](adr/0034-persistence-replay-and-release-verification.md) for the data and release contracts.

## Game library - 2026-12-09

The root page is now the Playroom library. Gem Runner moved to `gem-runner.html`; Mosaic and Waypoint retain independent apps. Root `pnpm dev` starts all three servers. No dependency was added. See [ADR 0032](adr/0032-game-library-entry-points.md) for navigation, template and hosting boundaries.

- Final `pnpm verify`: exit 0, 39 Vitest files / 264 tests, configured typechecks, architecture, lint and all three app builds. Generated Phaser apps still open the game directly and omit library-only code; real-source template tests check this behavior.
- Final `PLAYWRIGHT_CHANNEL=msedge` with `pnpm e2e`: exit 0, ten scenarios passed in 13.8 seconds. Five new scenarios cover category/search/reset, runtime isolation, 320/390 px overflow, keyboard filtering and all three game destinations. The original five gameplay scenarios remain passing.
- Screenshots captured and inspected at 1440 px desktop and 390 px mobile widths under `test-results/e2e/`. Covers are illustrative CSS/SVG artwork, not live game instances.
- Production smoke: `node test-results/check-library-production.mjs` passed against freshly built output mounted at `/`, `/puzzle/` and `/tower-defense/` on one temporary local HTTP server. Edge followed all three library links, started Mosaic and observed both Phaser canvases; no HTTP/page errors occurred. The temporary server and browser closed afterward. This is a navigation/resource-loading smoke, not the full gameplay E2E suite against production.
- The library production entry is 1.09 kB JS (0.60 kB gzip), plus the 0.77 kB shared module-preload helper. The 1,309.01 kB Gem Runner game chunk loads on its own page and retains the existing 900 kB warning. No runtime/performance optimization claim is made.
- Root `pnpm dev` successfully started library/Gem Runner at 5173, Mosaic at 5174 and Waypoint at 5175.
- Final `pnpm format:check` and scoped `git diff --check` passed after documentation updates.

Default bundled Chromium remains unavailable from the preceding baseline. Optional-adapter typechecking/SDK coverage, clean-install/remote-CI verification, real devices and historical tower performance limits remain open. Performance benchmarks were not rerun.

## Earlier P0 baseline reconciliation - 2026-12-09

This section records commands rerun during the P0 reconciliation in the existing Windows checkout, using Node.js 22.22.2 and pnpm 10.12.1. The checkout already contains extensive modified and untracked source/documents; these results apply to the working tree, not a clean commit or remote CI run. Reconciliation changes only the README, implementation status, backlog, acceptance matrix and this report.

| Command                                     | Result                                                                                                                           |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm verify`                               | Exit 0: tooling and configured workspace typechecks, architecture boundaries, ESLint, Vitest and three production builds         |
| Vitest within `verify`                      | 39 files / 264 tests passed; includes generated `phaser`, `rules`, `fixed-step` template architecture/typecheck/build/test cases |
| `pnpm format:check`                         | Exit 0 before reconciliation and after the final documentation edits                                                             |
| `pnpm e2e` (default browser)                | Exit 1: all five scenarios blocked at launch by missing `chromium_headless_shell-1255`; no gameplay assertion executed           |
| `pnpm e2e` with `PLAYWRIGHT_CHANNEL=msedge` | Exit 0: five scenarios passed in 13.4 seconds                                                                                    |

Production outputs observed in this run (decimal kB):

| App        |  Main JS |   Gzip | Result                                               |
| ---------- | -------: | -----: | ---------------------------------------------------- |
| Gem Runner | 1,309.68 | 358.55 | Built; exceeds demo's 900 kB chunk warning threshold |
| Mosaic     |    24.73 |   8.78 | Built                                                |
| Waypoint   | 1,251.85 | 346.22 | Built                                                |

Edge scenarios cover demo loading/restart, Mosaic touch/keyboard placement, undo/save/resume/end, newer-save preservation, Waypoint build/upgrade/pause/restart and complete-wave replay verification. They use Vite development servers. Node integration additionally checks replay final-state equality and midwave snapshot/RNG restoration. Neither path establishes cross-device determinism.

To reproduce the local browser fallback in PowerShell:

```powershell
$env:PLAYWRIGHT_CHANNEL = 'msedge'
pnpm.cmd e2e
Remove-Item Env:PLAYWRIGHT_CHANNEL
```

The project named `chromium` in Playwright output uses Edge when this variable is set; that result does not verify the missing bundled browser. CI still installs default Chromium. Install it with `pnpm exec playwright install chromium` before rerunning the default command.

Remaining gates:

- Fresh checkout / empty-cache installation and remote CI were not run. Earlier frozen/offline installs below remain existing-checkout evidence.
- Optional adapters lack typecheck scripts and real SDK acceptance; recursive typechecking does not cover them.
- IndexedDB browser recovery, Firefox/WebKit and physical mobile/gamepad/device coverage remain open.
- Performance was not rerun. Earlier unthrottled results and the unresolved CPU-limited Waypoint failures retain their original environment/source identity.
- Builds do not establish production-preview browser acceptance, content-pipeline readiness or commercial release certification.

Current capability status is summarized in [the acceptance matrix](acceptance/V1.5-ACCEPTANCE-MATRIX.md); remaining work and completion criteria are in [the backlog](implementation/IDE-IMPLEMENTATION-BACKLOG-V1.5.0.md).

## Historical verification chronology

Everything below records earlier stages. Counts and pending statements describe those stages only; the current baseline above takes precedence. Historical commands were not automatically rerun during reconciliation.

## Local quality baseline — 2026-12-09

The following checks ran against real installed dependencies on Windows with Node.js 22.22.2 and pnpm 10.12.1:

| Check                            | Result                                                                                                                                                                           |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm install --frozen-lockfile` | Passed in the existing checkout; not a clean-clone or empty-cache test                                                                                                           |
| `pnpm verify`                    | Passed: configured workspace typechecks, architecture boundaries, ESLint, Vitest, and all three app production builds                                                            |
| Vitest                           | 39 files, 264 tests passed                                                                                                                                                       |
| `pnpm format:check`              | Passed after normalizing the existing formatting baseline                                                                                                                        |
| Chromium E2E                     | Passed on Microsoft Edge via `PLAYWRIGHT_CHANNEL=msedge`: 5 scenarios: demo smoke, Puzzle session and newer-save preservation, tower controls, and verified complete-wave replay |

Fixed the Phaser restart API call, aligned pending-start shutdown tests with cooperative cancellation, and corrected the pool test to retain both an active and an idle object. CI now uses frozen installation and checks formatting. The generated lockfile is excluded from Prettier to preserve pnpm's native format.

The second hardening step adds a typed command map and `ResourceScope` ([ADR 0022](adr/0022-typed-command-map-and-resource-scope.md)). `pnpm verify:full` passed with `PLAYWRIGHT_CHANNEL=msedge`. Typechecking verifies expected errors for unknown commands, incorrect payloads, and incompatible synchronous/asynchronous handlers. New runtime tests cover reverse async cleanup, shared disposal, cleanup failures, partial initialization rollback, and silent audio fallback.

The third hardening step replaces the hardcoded import checker with automatic workspace discovery and TypeScript AST/module resolution ([ADR 0023](adr/0023-workspace-architecture-enforcement.md)). All apps now receive domain/application policies. Public exports, declared dependencies, package/source cycles, and lazy optional SDK loading are checked. Architecture tooling is included in typechecking; 33 new filesystem fixture tests pass. The updated full verification and Edge E2E pass.

The production JS chunk remains approximately 1.30 MB (357 kB gzip), exceeding the configured 900 kB warning threshold. Optional adapters lack typecheck scripts and are not covered by the recursive typecheck. Real SDK contract tests, IndexedDB browser acceptance, cross-browser/mobile coverage, performance budgets, general deterministic input integration and production game certification remain outstanding. These results do not establish production certification or remote CI success.

Bundled Playwright Chromium downloads stalled and were cancelled. Its exact browser revision remains unverified locally; CI still installs and uses the default bundled browser. To reproduce with installed Edge in PowerShell:

```powershell
$env:PLAYWRIGHT_CHANNEL = 'msedge'
pnpm verify:full
Remove-Item Env:PLAYWRIGHT_CHANNEL
```

At that stage, E2E exercised the Vite development server without replay assertions. Current E2E additionally verifies complete-wave replay; it still does not exercise production preview. A favicon was added to remove a browser resource 404 exposed by console-error assertions.

## Game consumers - 2026-12-09

Mosaic and Waypoint now exercise shared public APIs without modifying Gem Runner or shared implementations. Puzzle command-history save migration and replay, and tower ECS/pools/spatial/snapshot playback are covered by nine added Node tests and three added browser scenarios. See [the game report](implementation/GAME-VERTICAL-SLICES-V1.5.0.md) for controls, build sizes, synthetic CPU timing and limits. The generic tick-input queue and production device validation remain open.

## Shared composition - 2026-12-09

The fifth step extracts `composeResources` into Kernel and `bindBrowserLifetime` into Runtime Core. All three entry points use browser lifetime binding; DOM and Phaser consumers share scoped composition. Six additional tests cover initialization rollback, cleanup failures, cached navigation, HMR/navigation/manual disposal coalescing, and error reporting. `pnpm verify:full` passes on Edge after the migration. The browser binding does not cancel unfinished startup or guarantee asynchronous cleanup during terminal unload. See [the composition reference](implementation/SHARED-COMPOSITION-REFERENCE.md) and ADR 0025.

## Same-tick wave checkpoint regression

Four regression cases cover build/upgrade commands before and after wave start on the same simulation tick. Before the fix, both before-wave cases fail because the checkpoint contains partial tick effects. Checkpoints now capture the preceding end-of-tick state before processing any queued commands and are committed only on accepted wave start. Tests assert checkpoint contents, command ordering, successful full-wave replay, and exact final-state equality.

## Newer-save protection

LocalSaveStore now checks both primary/pending schemas before repair or writing and throws the typed Contracts error for newer versions, preserving raw records. Puzzle stops saving in this case and displays an unsaved-session warning, including after restart. Ten additional Node cases and one browser scenario cover preservation and normal writes/migration. See ADR 0026 for compatibility and localStorage concurrency limits.

## Replay data isolation

Six additional regression cases first reproduced mutable record/log/seal payloads, recorder option mutation, player input aliasing, and mutating drivers/snapshot reuse. These now pass with independent copies at each ownership boundary. Puzzle and tower deterministic integration tests remain green. ADR 0021 documents editable detached payloads, unchanged tick semantics and serialization cost.

## Lifecycle construction rollback

Seven added fault-injection cases first reproduced partial-registration leaks and then passed after constructor rollback. Cases cover observer factory/observe/resize/canvas failures, restoring controller-introduced pauses, suppressing late readiness, and cleanup failure continuation. Runtime ownership remains with the caller on failed construction. See ADR 0012. The concurrent-destroy promise issue is resolved by the shared-operation change described below.

## Concurrent destruction

Five additional regressions first reproduced premature concurrent success, lost sync/async cleanup failure, reentrant promise mismatch and inconsistent aggregate failures. They now pass with a cached destroy operation published before invoking cleanup hooks. All callers wait for the same result; runtime destruction runs once. ADR 0012 documents terminal-state timing and the no-self-await requirement.

## Game template entry points

The CLI now generates `rules`, `fixed-step` and legacy-default `phaser` apps. Twenty-one CLI cases cover option validation, isolation, copy filtering, non-overwrite, rollback and real-source generation. For each real template, tests execute architecture checks, TypeScript, Vite builds and the retained tests against generated files. A further manifest case accepts `dom-local`. The full suite passes: 209 tests across 34 files, all three reference app builds, and five existing Edge browser scenarios. Generated fixtures reuse installed dependencies; clean installation and browser coverage for a new app remain separate. See [ADR 0027](adr/0027-game-template-entry-points.md) and [the usage guide](implementation/GAME-TEMPLATES.md).

## Real game performance measurements — 2026-12-09

`pnpm verify:full` passes with 213 tests across 35 files, all app builds and five Edge correctness scenarios. Ordinary tower production JS was inspected and contains no `waypoint.frame` measurement marker. The dedicated production-preview `perf:games` run completed three repetitions for each game/viewport: all 12 trials met the initial budgets. A separate 4× CPU-throttled diagnostic completed all gameplay but tower cadence/input/dropped-time budgets failed; `--enforce` correctly exited 1. This failure remains open rather than being counted as a quality pass. Four metric tests cover percentiles, invalid windows, simulation-batch accounting and warnings. E2E output now uses `test-results/e2e/` and a repeated Edge run confirmed performance reports survive cleanup. See [the measured results and limits](implementation/REAL-GAME-PERFORMANCE-V1.5.0.md) and ADR 0028. Device performance, GPU attribution, sustained memory behavior and high-entity browser load remain unverified.

## Resource cleanup correctness — 2026-12-09

Fourteen additional tests cover ObjectPool prewarm rollback and asset/bundle shared release completion. Before the fix, twelve cases failed: allocations were not rolled back, repeat release completed early, and unload failures disappeared for concurrent/later callers. Two disposal-order cases already passed and protect coordination with manager shutdown. The corrected targeted suite passes all 27 cases, including reentrant loader hooks, reverse cleanup continuation and explicit recovery through a new lease. `pnpm verify:full` passes with 227 tests, all three app builds and five Edge scenarios. See ADR 0029. Cleanup cannot undo a backend's partial failure; loader/factory hooks retain ownership of their internal partial work. Performance measurements were not rerun in this step; the recorded baseline retains its original source fingerprint and unresolved CPU-limited tower result.

## Tick input boundary — 2026-12-09

Three initial regressions reproduced vanished between-frame taps, absent ordered aggregate transitions and unbounded between-frame collection. InputManager now retains effective changes and TickInputQueue assigns/consumes them exactly once. Twenty-nine added cases cover immutable data, invalid/overflow batches, zero/multiple steps, repeated taps, source aggregation, blur/touch cancellation/disconnection, gamepad alias merging, bounded controller teardown, dropped time and actual simulation/replay snapshot restoration. Only equal tick-stamped streams have grouping-independent results; live next-tick assignment still depends on observation timing. Gem Runner's held movement uses the queue, including copied Phaser templates. `pnpm verify:full` passes: 256 tests across 37 files, workspace typechecks/architecture/lint, all app builds and five existing Edge browser scenarios. Offline installation and a subsequent offline frozen install pass; replay/simulation were added only as input package development dependencies. Formatting is checked separately. The browser scenarios remain regression coverage rather than real gamepad/other-engine acceptance. Performance was not remeasured; recorded baselines retain their earlier source identity. See ADR 0030 and [the input guide](implementation/TICK-INPUT-BOUNDARY.md).

## Complete renderer frame diagnosis — 2026-12-09

Added engine before-render/render-submission timings, optional LoAF observations, focused game/profile selection, and opt-in Chrome timeline/CPU captures with source-mapped leaf stacks. Eight added tests cover nested/overlap attribution, window/thread clipping, malformed captures, sample timestamp normalization, LoAF summaries and engine phase/lifetime boundaries. The first real capture exposed small locally reordered CPU sample timestamps; its initial analysis was rejected, then absolute-time normalization and regression coverage were added. Raw evidence was retained. A subsequent valid same-source desktop 4× CPU control/trace pair completed gameplay but retained four budget warnings. Untraced engine/render p95 were 88.2/83.5 ms versus scene update p95 6.7 ms; traced samples and SDK source identify Graphics/Earcut rendering work. A separate narrow-touch Puzzle trace also passed, with 16.8 ms frame p95 and no budget warnings; it validates the DOM diagnostic path, not mobile hardware. No rendering optimization or GPU timing claim is made. `pnpm verify:full` passes with 264 tests across 39 files, all app builds and five Edge scenarios. Offline frozen installation passes; normal production JS contains no scene/engine timing marker or diagnostic import. See [the measured investigation](implementation/FULL-FRAME-DIAGNOSTICS.md) and ADR 0031. Default report output additionally exposes engine phases and links raw diagnostic artifacts.

## Historical authoring-environment record

The sections below describe the original source authoring environment, not the current local verification baseline above.

## Executed successfully in the authoring environment

- Strict TypeScript compile of the four new package implementations.
- TypeScript compile of the new test source using a minimal Vitest declaration stub (syntax/type check only; not a Vitest run).
- Architecture boundary check: passed.
- Compiled the new packages to JavaScript and ran a Node integration smoke test covering:
  - ECS component storage, system phase ordering and stale entity generation.
  - Object-pool acquire/release and duplicate-release protection.
  - Spatial AABB/radius queries, invalid-update rollback and extreme-coordinate guards.
  - Replay seed initialization, tick playback, JSON payload isolation and invalid payload rejection.
- All repository JSON manifests parsed successfully.
- Verified that ECS, Object Pool, Spatial, Replay, Pixi, Three, Rapier and Colyseus are absent from the default Demo direct dependencies.

## Not executed / not claimed as passed

- pnpm install against the package registry.
- pnpm-lock.yaml generation.
- Full workspace typecheck with all real third-party SDKs.
- Actual Vitest execution.
- Vite production build.
- Playwright E2E.
- Cross-browser, mobile-device and performance benchmark runs.

## Local verification

```bash
corepack enable
corepack prepare pnpm@10.12.1 --activate
pnpm install
pnpm typecheck
pnpm check:architecture
pnpm lint
pnpm test
pnpm build
pnpm exec playwright install chromium
pnpm e2e
```

After generating and reviewing `pnpm-lock.yaml`, commit it and switch CI to `pnpm install --frozen-lockfile`.
