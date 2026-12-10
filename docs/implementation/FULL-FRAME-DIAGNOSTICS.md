# Full Frame Diagnostics

## Capture a paired run

Run serially, with competing builds/tests closed:

```bash
# Same workload without CDP tracing/profiling
pnpm perf:games --runs 1 --game tower-defense --profile desktop --cpu-rate 4

# Diagnostic capture, retaining normal gameplay and assertions
pnpm perf:games --runs 1 --game tower-defense --profile desktop --cpu-rate 4 --trace
```

Set `PLAYWRIGHT_CHANNEL=msedge` to use installed Edge. `--game` accepts `all` (default), `puzzle`, `tower-defense`; `--profile` accepts `all` (default), `desktop`, `touch-viewport`. Existing `--runs`, `--cpu-rate` and opt-in `--enforce` apply. Tracing is off by default. Target one combination for investigation rather than mixing profiler runs into the three-repetition baseline.

Both commands use production performance-mode builds, the real UI scenario and existing gameplay assertions. Reports include selection, source/environment identity and whether profiling was enabled. A traced result has profiler overhead; a faster or slower traced run is not evidence of an optimization. One diagnostic repetition is not a replacement for a repeated target-device baseline.

## Measurements

Waypoint performance builds register Phaser `prestep`, `prerender` and `postrender` hooks after readiness. These bracket engine work outside BattleScene.update, including Graphics command consumption and WebGL render submission. The composition scope removes hooks before destroying the runtime. Ordinary production builds eliminate the conditional module import and all timing hooks.

| Measurement           | Scope                                                                                                                                                                                   |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scene update          | Existing application advance, drawing-command generation and HUD mutation. Excludes later engine rendering.                                                                             |
| Engine total          | PRE_STEP through POST_RENDER on the same engine frame. CPU wall time, including synchronous driver waits; not GPU completion.                                                           |
| Before render         | PRE_STEP through PRE_RENDER, including engine/scene updates and renderer preparation.                                                                                                   |
| Render submission     | PRE_RENDER through POST_RENDER, including scene renderer traversal and geometry/buffer submission.                                                                                      |
| Browser frame cadence | Independent rAF interval distribution across the entire gameplay measurement window.                                                                                                    |
| Long animation frames | Browser LoAF API when supported: duration, blocking duration and script/forced-layout attribution. These entries overlap other metrics and must not be summed as independent CPU costs. |
| Timeline attribution  | Renderer-main-thread duration events clipped to explicit start/end marks, partitioned into exclusive script, style/layout, paint/composite, GC and other wall time.                     |
| CPU sampling          | 1 ms requested V8 sampling interval; leaf stack weights clipped to that same trace window, with source-map function locations where available.                                          |

Engine summaries cover all measured engine frames; scene active-update summaries filter running/replay frames. Their p95 values therefore are not paired observations and must not be subtracted or added to derive a new percentile. Engine phases describe frame CPU submission; compositor/GPU execution, pixel presentation and real-device performance need separate measurements.

## Artifacts and analysis rules

Under `test-results/performance/<timestamp>/`, each traced trial retains:

- `<profile>-<game>-<run>.json`: browser samples, including engine phases and LoAF entries.
- `*.trace.json`: raw Chrome timeline, loadable through DevTools Performance's import function.
- `*.cpuprofile`: raw CPU profile, loadable in compatible DevTools CPU profiling tools.
- `*.diagnostics.json`: window/thread identity, exclusive timeline attribution, sampled hot stacks, mapped function source locations and source-map hashes.
- `report.json` / `summary.md`: workload, budgets, environment, source identity and per-run metrics. Diagnostic timing remains separate from untraced results.

Raw traces are streamed through CDP, capped at 128 MiB, and finalized from a `.partial` file only after successful transfer/closure. A browser data-loss flag, missing markers, missing CPU samples or failed gameplay invalidates the capture. Browser samples are saved before analysis so an analysis error preserves the original observations. End/close operations are attempted before closing the page, and repeated stop calls share one completion/failure.

Timeline parents include their child durations. The analyzer partitions their union rather than adding inclusive durations, which would double-count work. `idleOrUninstrumentedMs` is the unaccounted part of the window, not a guarantee of hardware idle. Other threads remain in the raw trace but are excluded from this main-thread summary. Unmatched begin/end events and overlapping intervals are reported so coverage assumptions remain inspectable.

CPU leaf weights are estimates from sample time deltas. Actual captures contained small negative deltas/local timestamp reordering. The analyzer reconstructs absolute sample timestamps, sorts them and reports `timestampReorders`; it does not clamp negative deltas and invent elapsed time. Source-map locations identify function definitions, not instruction-level hot lines. Native/system frames can remain unmapped. Source maps are read from the matching local production output; annotated stacks preserve mapped locations after the preview server closes.

See [the original performance baseline](REAL-GAME-PERFORMANCE-V1.5.0.md) for the workload, initial budgets and remaining device/memory validation.

## Recorded investigation — 2026-12-09

Windows/Node 22.22.2, Edge 158.0.4370.61 headless, i7-14700KF, RTX 4070 Ti SUPER, desktop 1280×900/DPR 1 and Chromium 4× CPU throttling. The current game uses Phaser 3.90.0. One serial untraced/traced pair used the same source fingerprint `e8f23c8088b25e63e3c7f0d93899152c714d26b8c6e29478a1d028cd10c329a0`, browser, settings and three-wave UI/replay/restart workload.

Versioned summaries: [untraced control](../performance/2026-12-09-full-frame-control.json), [traced investigation](../performance/2026-12-09-full-frame-traced.json). Their `artifactDirectory` fields locate the retained local raw browser data, approximately 45.5 MB Chrome trace and CPU profile. These large raw artifacts are ignored rather than embedded in Git. Both runs completed victory, verified replay and restart, with the same 8-enemy peak/3 towers/109 shots. Both retained four budget warnings; no rendering optimization was made in this step.

| Metric                         | Untraced control | Traced diagnostic |
| ------------------------------ | ---------------- | ----------------- |
| Browser rAF interval p95       | 100.1 ms         | 99.9 ms           |
| Engine total p95               | 88.2 ms          | 83.6 ms           |
| Before-render phase p95        | 8.0 ms           | 4.3 ms            |
| Render-submission phase p95    | **83.5 ms**      | **79.3 ms**       |
| Active scene update p95        | 6.7 ms           | 3.9 ms            |
| Advancing simulation batch p95 | 2.9 ms           | 1.7 ms            |
| Click-to-two-rAF p95           | 181.3 ms         | 176.7 ms          |
| Dropped simulation time        | 3,105 ms         | 4,372 ms          |

Percentiles have different populations and cannot be added/subtracted. Sampling, instrumentation, JIT and run variation affect the pair; the traced numbers being lower for some metrics are not a speedup. The independent phase measurements nevertheless identify render submission as the dominant measured engine cost in both runs.

The marked trace window was 21,257.8 ms; 21,202.3 ms had main-thread duration coverage. Exclusive attribution as a percentage of the entire window:

| Category                       | Exclusive wall ms | Window share |
| ------------------------------ | ----------------- | ------------ |
| Script                         | 18,680.3          | 87.9%        |
| Style/layout                   | 370.9             | 1.7%         |
| Paint/composite on main thread | 276.8             | 1.3%         |
| GC                             | 342.8             | 1.6%         |
| Other instrumented work        | 1,531.6           | 7.2%         |
| Idle/uninstrumented            | 55.4              | 0.3%         |

The raw capture reported no data loss and zero overlapping attribution segments. Six unmatched begin/end events are recorded as a coverage caveat. The CPU profile had 18,034 in-window samples; 19 local timestamp reorderings were normalized without changing elapsed time. LoAF recorded 164 long frames and zero reported forced synchronous layout duration. That does not imply layout or GPU work is absent; the timeline measured layout separately.

Mapped **leaf** sampling shares locate the concrete script hot paths:

| Function                                   | Sample weight share | Phaser distribution source line            |
| ------------------------------------------ | ------------------- | ------------------------------------------ |
| GraphicsWebGLRenderer (generated name `i`) | 19.3%               | `node_modules/phaser/dist/phaser.js:53701` |
| Earcut `sortLinked`                        | 15.4%               | `:97648`                                   |
| Earcut `isEarHashed`                       | 14.8%               | `:97428`                                   |
| MultiPipeline `batchFillPath`              | 11.2%               | `:187104`                                  |

These four distinct sampled leaves account for 60.7% of sample weight; additional Earcut functions also appear. They are leaf weights, so summing these rows does not duplicate parent/child inclusive costs. Native/system work such as `(program)` and `bufferData` remains visible in the report. This is sampled attribution, not a per-function stopwatch.

Inspection of the mapped SDK source confirms `batchFillPath()` invokes Earcut during WebGL rendering. The game rebuilds one Graphics command stream in `BattleScene.draw()` every update, including all 96 rounded map tiles, decorations and units. Command construction finishes inside the existing scene timer; path consumption, triangulation and buffer submission run later in the engine render phase. This accounts for the previously unexplained gap. The evidence supports prioritizing the game's Graphics rendering path; it does not establish ECS or spatial lookup as the bottleneck.

### Next measured change

Cache the static map/decorations as an app-owned texture or render target, retain only dynamic geometry in per-frame drawing, and verify rendering/resize/restart/resource cleanup. Then compare the same CPU-limited workload without tracing for at least three repetitions, checking frame tails, input response and dropped time. Profile again to establish the next bottleneck before changing shared simulation/ECS storage. This investigation diagnoses the cost; it does not claim the cache has been implemented or quantify its achievable benefit. Touch hardware, GPU execution and sustained memory behavior remain separate validation.
