# ADR 0019: Explicit ownership for generic object pools

- Status: Accepted
- Version: V1.5.0

## Context

Pooling is useful for high-churn objects but can cause stale state, retained memory and use-after-release bugs when ownership is unclear.

## Decision

`@wgs/object-pool` owns objects created by its factory. Callers explicitly acquire and release. Reset runs before retention. `maxRetained` caps idle objects. Terminal dispose releases idle and active objects and invalidates outstanding references.

Construction failure rolls back successful prewarm allocations in reverse order, continues through cleanup errors and preserves the original failure. Hooks are synchronous; a factory owns partial allocations that never return to the pool. See ADR 0029 for error aggregation and verification.

## Consequences

- Pooling remains opt-in and engine-neutral.
- Game adapters must reset timers, listeners, tweens, physics state and scene membership.
- The pool does not promise that pooling is faster; benchmark the target workload.
