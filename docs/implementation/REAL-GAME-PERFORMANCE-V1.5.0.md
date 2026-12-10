# Real Game Performance Baseline — V1.5.0

## Reproduce

Complete engine-phase timing, opt-in Chrome timeline/CPU profiles, and the identified Graphics triangulation hotspot are documented in [Full Frame Diagnostics](FULL-FRAME-DIAGNOSTICS.md). Its paired investigation is a later source revision; the original three-run baseline below is retained with its own fingerprint.

Install workspace dependencies and Playwright Chromium, then run from the root:

```bash
pnpm exec playwright install chromium
pnpm perf:games
pnpm perf:games --runs 1
pnpm perf:games --cpu-rate 4
pnpm perf:games --enforce
```

Runs default to three repetitions per game/profile; `--runs` and `--cpu-rate` accept integers from 1 to 10. CPU throttling is a separate experiment, not a mobile-device simulation. For installed Edge in PowerShell:

```powershell
$env:PLAYWRIGHT_CHANNEL = 'msedge'
pnpm perf:games
Remove-Item Env:PLAYWRIGHT_CHANNEL
```

The runner builds Mosaic and Waypoint in production mode with `--mode performance`, writes separate `dist-performance/` directories, and serves them through Vite preview on strict localhost ports 4274/4275. It does not reuse existing servers or overwrite normal `dist/` output. No dependency installation or external upload occurs. The mode enables game-owned tower timing marks; ordinary production builds remove them.

Raw observations, a JSON report and a Markdown table are written under ignored `test-results/performance/<UTC timestamp>/`. Keep that directory when investigating a regression. The report records source SHA-256, Git revision/dirty state, Node/browser versions, channel, CPU/RAM/OS, WebGL renderer, viewport/DPR, CPU throttle, workload assertions, budgets and each individual repetition. The fingerprint includes game/package/tool source and dependency/configuration inputs, not documentation.

Playwright correctness scenarios write to `test-results/e2e/` so their output cleanup preserves performance reports.

## Measured gameplay

All trials run serially in one headless Chromium-family browser, with a fresh context/storage per trial, DPR 1, and normal motion preferences. Profiles are desktop 1280×900 with mouse input and 390×844 with touch input. The latter uses desktop hardware with a narrow viewport and touch support; it is not a phone benchmark.

Each page receives 1.5 seconds of idle warm-up after readiness. The first combat/interaction path can still include JIT work. Startup, network delivery and asset downloading are outside the measurement window.

- **Mosaic:** first verify placement, save/reload and Continue run before measurement. Then perform 12 legal UI placements, three undos, pause/resume, finish, and visual replay completion. Legal moves are chosen from the displayed board/shapes; no domain methods are invoked by the runner. Check the final displayed score after replay. Action pacing includes 100 ms between placement iterations. Save restoration is a functional prerequisite, not a measured restoration-latency claim.
- **Waypoint:** build the three bend towers through UI controls, select 4× speed, complete all three normal waves, verify the last-wave snapshot replay, and restart to zero towers/120 credits. Measure the existing 30 Hz simulation, ECS systems, real Graphics scene and DOM HUD. No injected enemies or modified game rules are used. Entity/projectile/effect peaks and shots establish the actual load; this does not test thousand-unit capacity.

## Metric definitions

| Metric                          | Meaning and limit                                                                                                                                                                         |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frame intervals p50/p95/p99/max | Browser `requestAnimationFrame` cadence across the scenario, including controls, planning and replay. Not GPU duration or proof of presented pixels.                                      |
| Intervals over 33.34 ms         | Percentage of measured frame intervals exceeding approximately two 60 Hz frames. A separate coarse stall indicator.                                                                       |
| Click-to-two-rAF p95            | Trusted click/tap capture until the second animation-frame callback. Includes a rendering opportunity, but does not establish paint completion or INP.                                    |
| Long tasks                      | Long Tasks API count/durations starting inside the measurement window. Unsupported APIs produce an explicit warning.                                                                      |
| Tower active update p95         | CPU wall time for application advance, Graphics command generation and HUD refresh on running/replay frames. Excludes Phaser's later renderer/GPU work.                                   |
| Tower advancing simulation p95  | CPU time in `application.advance()` on active frames that execute fixed steps. This is a batch per render frame, possibly multiple 30 Hz ticks at 4× speed, not a single-tick percentile. |
| Dropped simulation ms           | Sum reported by FixedStepLoop, in simulation milliseconds after applying game speed.                                                                                                      |
| Heap/DOM counters               | CDP before/after observations without forced GC. Detached nodes, JIT, temporary allocations and probe arrays affect them; positive deltas are not evidence of a leak.                     |

Nearest-rank percentiles are computed independently per repetition; empty distributions remain null. Raw sample arrays are capped at 20,000 entries each. Visibility changes, truncation, missing frame/input samples, browser errors, failed gameplay assertions or missing combat measurements fail the run rather than publish a pass. Probe/timing overhead remains included in browser cadence. Browser clock precision limits interpretation of sub-millisecond CPU values.

## Initial review budgets

Configured in `tools/performance/metrics.ts`: frame p95 ≤35 ms, intervals over 33.34 ms ≤5%, click-to-two-rAF p95 ≤75 ms, maximum long task ≤250 ms, active tower update p95 ≤8 ms, advancing simulation batch p95 ≤4 ms, and zero dropped simulation time.

These are initial reference-workload review targets, not a universal 60 FPS guarantee. Functional/measurement errors always exit nonzero. Timing violations are reported as `budget-warnings`; use `--enforce` to turn them into a nonzero exit. Performance runs remain separate from the shared CI quality suite to avoid treating variable runner timing as stable hardware evidence.

For comparisons, keep browser/channel, viewport/DPR, throttle, power settings and machine load comparable. Close competing workloads and repeat at least three times. Compare per-run p95 ranges and worst cases, then inspect raw observations before changing budgets. Keep CPU-throttled results in a distinct series. A new game's browser workload must be written explicitly; CLI generation does not create a performance scenario.

## Remaining validation

Real mobile hardware/Safari/Firefox, GPU timing and overdraw, cold start/network/asset budgets, sustained sessions/GC-normalized leak testing, thousand-entity capacity, and a pool-versus-allocation comparison remain separate work. The earlier Node benchmark is useful for simulation isolation but is not interchangeable with this browser baseline.

## Recorded baseline — 2026-12-09

Environment: Windows 10.0.26300 x64, Node 22.22.2, Edge 158.0.4370.61 headless, Intel i7-14700KF (28 logical CPUs), approximately 64 GiB RAM, ANGLE/D3D11 on NVIDIA RTX 4070 Ti SUPER. Initial game seed: 20261209. The checkout had uncommitted changes; source fingerprint: `92725599aafe9c28eced7bf5be7899372039064b590efb201f269bc88c596f18`.

The [versioned unthrottled report](../performance/2026-12-09-reference-games.json) preserves all 12 per-run summaries, workload assertions, environment, heap counters and original artifact filenames. Raw sample arrays remain in the ignored local artifact directory recorded in that report. Table values below are ranges across three independent repetitions, not pooled percentiles:

| Profile/game            | Frame p95 ms | Frame p99 ms | Click-to-two-rAF p95 ms | Active update p95 ms | Advancing simulation p95 ms |
| ----------------------- | ------------ | ------------ | ----------------------- | -------------------- | --------------------------- |
| Desktop Mosaic          | 16.8         | 16.8–16.9    | 29.9–30.1               | —                    | —                           |
| Desktop Waypoint        | 16.8         | 16.9–33.3    | 33.0–34.3               | 0.6–0.7              | 0.2                         |
| Touch viewport Mosaic   | 16.8         | 16.8–16.9    | 32.4–32.5               | —                    | —                           |
| Touch viewport Waypoint | 16.8         | 16.9–33.3    | 32.7–34.2               | 0.6                  | 0.2                         |

All 12 unthrottled trials completed their asserted gameplay with zero budget warnings, long tasks or dropped simulation time. Waypoint still had isolated slow intervals: 0.11–0.84% exceeded 33.34 ms. Measurement windows were approximately 6.0–6.5 seconds for Mosaic and 15.8–16.5 seconds for Waypoint. Tower peaks were only **8 enemies, 3 towers, 2 projectiles and 2 effects**, with 109 live-run shots. This is evidence for the current reference workload, not a high-entity capacity result. Unnormalized tower heap readings rose from roughly 11–19 MB to 24–53 MB; retain them as observations for a future sustained/GC-controlled investigation, not a leak verdict.

### CPU-limited diagnostic: budget failure retained

Command: `pnpm perf:games --runs 1 --cpu-rate 4 --enforce`. The [separate diagnostic report](../performance/2026-12-09-cpu4-diagnostic.json) uses the same source/hardware but Chromium's 4× CPU throttle. It is one repetition per combination, not a stable three-run baseline or a real phone test.

| Profile/game            | Frame p95 ms | Click-to-two-rAF p95 ms | Long tasks | Dropped simulation ms | Budget result |
| ----------------------- | ------------ | ----------------------- | ---------- | --------------------- | ------------- |
| Desktop Mosaic          | 16.8         | 30.1                    | 0          | —                     | Pass          |
| Desktop Waypoint        | 116.7        | 218.8                   | 350        | 28,707                | 4 warnings    |
| Touch viewport Mosaic   | 16.8         | 33.3                    | 0          | —                     | Pass          |
| Touch viewport Waypoint | 116.7        | 229.4                   | 357        | 29,090                | 4 warnings    |

All gameplay assertions still completed, including tower victory, verified replay and restart. Enforcement correctly exited **1** because tower frame cadence, slow-interval percentage, response proxy and dropped simulation time exceeded their budgets. Scene update p95 was 4.9–5.3 ms and advancing simulation p95 was 2.1–2.2 ms, both below their individual CPU targets. Those timings do not account for the much larger full-frame stalls. CDP counted roughly one layout/style pass per rendered frame and substantial main-thread task time; a full browser timeline is needed to attribute the remaining cost.

Prioritize a trace of Phaser's complete frame plus deferred style/layout/paint and HUD mutations before rewriting ECS or pooling. Investigate reducing unchanged per-frame HUD/plot updates and static Graphics regeneration only with before/after evidence from the same workload. Repeat the CPU-limited series and validate actual target devices before claiming low-end readiness. This baseline establishes both the fast-machine result and an explicit unresolved performance limit.
