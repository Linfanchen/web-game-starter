# ADR-0012: Runtime Lifecycle Coordination

- Status: Accepted
- Version: 1.4.0

## Context

Phaser, Pixi and Three own different frame-loop implementations. A shared second RAF loop would cause duplicate ticking and unclear ownership. Browser visibility, host resize and WebGL context events nevertheless need consistent handling.

## Decision

Keep engine-native frame-loop ownership inside each Runtime adapter. Add optional `canvas` and `resize()` to RuntimeAdapter and a `RuntimeLifecycleController` that coordinates pause reasons, resize observation, page visibility and WebGL context loss/restoration.

## Initialization failure ownership ? 2026-12-09

Synchronous construction is exception-safe for browser registrations. Canvas/document/window listeners and any created ResizeObserver are detached if later initialization fails. Cleanup attempts every binding even when one operation throws; the original initialization error and rollback errors are preserved in an AggregateError when needed. A failed controller becomes inactive so queued readiness/observer callbacks cannot reattach bindings or touch the runtime.

If initialization paused a running runtime, rollback attempts to restore it. Failure does not destroy the runtime: ownership transfers to the controller only after successful construction, so the app's existing composition scope retains raw-runtime cleanup responsibility. Normal destruction uses the same binding-detachment routine and still attempts runtime destruction if a binding cleanup fails. This does not add in-flight setup cancellation.

## Shared destruction result - 2026-12-09

`destroy()` marks the controller terminal synchronously and returns a cached promise. Binding cleanup and runtime destruction begin in a following microtask, after that promise is published, so cleanup hooks that reenter destruction observe the same operation. Concurrent, repeated, and later calls share both success and rejection; destruction is not retried after failure. Every binding cleanup and runtime destruction is attempted, with errors aggregated in the shared result.

`isDestroyed` means the controller no longer accepts activity, not that asynchronous runtime cleanup has finished. Callers must await `destroy()` for completion. Cleanup hooks must not await the destruction operation they are currently participating in, which would create a self-dependency.

## Consequences

- Runtime Core remains independent of engine SDKs.
- Headless adapters remain compatible because canvas/resize are optional.
- Applications should route manual pause/resume through the controller when browser lifecycle automation is enabled.
- Context restoration callbacks may require engine-specific resource rebuilding; the controller does not pretend to reconstruct arbitrary GPU resources.
