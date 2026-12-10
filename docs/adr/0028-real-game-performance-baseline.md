# ADR 0028: Production Game Performance Measurements

- Status: Accepted
- Date: 2026-12-09

## Context

The tower benchmark times synthetic Node simulation with injected enemies. Browser smoke scenarios assert correctness but do not establish actual frame cadence, UI response or workload size. A repeatable browser baseline is needed before adopting the foundation for a new game.

## Decision

Add a separate `perf:games` tool using existing Vite/Playwright dependencies. Build dedicated production performance outputs, serve strict local preview ports and run the real Mosaic/Waypoint UI flows serially on desktop and narrow touch viewports. Default to three repetitions with fresh browser contexts and fixed initial seeds. Record full environment/source identity and retain raw measurements beside summaries.

Collect browser rAF intervals, click-to-two-rAF response proxies, long tasks and CDP heap/DOM counters. Waypoint's presentation layer emits a performance-mode-only measure around simulation and scene/HUD update, with actual object counts and fixed-loop results. Reuse the snapshot already produced for drawing; expose no mutable game state or test command API. Application advance returns the existing FixedStepResult for dropped-time accounting. Normal builds eliminate the measurement branch.

Keep metric units and ownership explicit: batched simulation CPU cost is not tick/GPU time, viewport emulation is not hardware certification, and non-GC-normalized heap deltas do not prove leaks. Reject incomplete/backgrounded/truncated samples and failed gameplay. Report timing targets separately; `--enforce` is opt-in rather than a default noisy shared-CI gate.

## Consequences

This establishes bounded reference-game load and a comparison method. It does not establish production asset delivery, mobile performance, high-entity capacity or pooling benefits. Instrumentation has overhead and first combat can still include JIT work despite idle warm-up. Browser-specific CDP and Long Tasks measurements restrict this implementation to Chromium-family browsers. New games need their own verified workloads.

Generated performance output is ignored by Git, formatting, lint, architecture traversal and CLI app copies. Ordinary verification still builds/tests the normal games. See [the measurement guide](../implementation/REAL-GAME-PERFORMANCE-V1.5.0.md) for commands, budgets and limitations.
