# ADR 0031: Complete Renderer Frame Diagnostics

- Status: Accepted
- Date: 2026-12-09

## Context

Waypoint's CPU-limited browser baseline had approximately 117 ms frame p95 while its scene update p95 was only about 5 ms. Measuring application advance and Graphics command generation did not account for later engine rendering or browser work. Optimizing ECS or HUD on that evidence alone would be premature.

## Decision

Extend the existing production-preview performance runner with explicit game/profile selection and opt-in `--trace`. Capture Chrome timeline events and a 1 ms CPU sampling profile around the same marked gameplay window. Save raw browser observations before analysis, preserve trace/profile files and reject data loss/incomplete captures. Resolve sampled function locations against the matching build's source maps with the pinned development-only trace-mapping library.

Add optional LoAF observations and performance-build-only Phaser PRE_STEP/PRE_RENDER/POST_RENDER hooks. Report full engine submission, before-render and render-submission distributions alongside existing scene timings. Register engine hooks with the composition scope; ordinary production builds contain no diagnostic import or hooks.

Timeline attribution partitions nested/overlapping duration spans into exclusive main-thread wall time. CPU sampling retains leaf weights and stacks rather than summing inclusive parent/child costs. Normalize locally reordered samples by absolute timestamps while recording correction counts. Keep unmapped/native stacks and timeline coverage anomalies visible.

## Consequences

The tool can distinguish application/scene update from engine geometry/render submission, deferred browser layout/paint and GC. This is not GPU execution timing or pixel presentation evidence. LoAF, engine, timeline and CPU sampling metrics overlap and have different populations; they must not be added into a synthetic frame percentile. Tracing/profiling overhead requires a separate untraced comparison, with the same source, browser, CPU rate and workload.

The current renderer-specific diagnostic hooks belong to the tower app, not Kernel or game rules. Baseline performance budgets remain unchanged and strict enforcement remains opt-in. Rendering optimizations require a subsequent measured change; recording a hotspot does not establish its achievable speedup. See [the diagnostic guide](../implementation/FULL-FRAME-DIAGNOSTICS.md).
