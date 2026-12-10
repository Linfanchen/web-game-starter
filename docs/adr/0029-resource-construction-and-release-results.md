# ADR 0029: Resource Construction Rollback and Shared Release Results

- Status: Accepted
- Date: 2026-12-09

## Context

ObjectPool prewarming could create several objects and then throw without disposing them. Asset and bundle leases marked themselves released before awaiting cleanup; concurrent or later callers therefore returned success while unloading was pending or had failed.

## Decision

ObjectPool construction rolls back successfully created prewarm objects in reverse order. Rollback calls disposal directly, without reset, and continues after individual cleanup failures. Successful rollback rethrows the exact construction error. Failed rollback throws AggregateError containing that original error first, followed by the cleanup errors in execution order. Factories own partial allocations that never successfully return; pool hooks remain synchronous.

Each asset/bundle lease caches a single release Promise. Publish that Promise before invoking loader hooks by scheduling cleanup in a microtask. Concurrent, later and reentrant calls return the same Promise and receive the same success or failure. Callers await release before relying on completed bookkeeping/cleanup. Bundle access closes immediately when release is requested, even though resource cleanup starts asynchronously.

Releasing one lease still leaves other consumers' references intact; a non-final lease does not wait for another consumer's future release. The final lease waits for underlying unload. Bundle cleanup continues in reverse acquisition order and aggregates failures. Lease release and manager disposal continue coordinating through the record's existing unload operation.

## Failure handling

A failed release remains terminal for that lease; calling release again observes the original failure and does not decrement references or retry the loader. The existing manager policy retains a zero-reference loaded record after unload failure, allowing recovery through a new acquisition or manager disposal. Loader adapters must define what state a failed unload leaves behind; the manager cannot undo partial destruction inside an external backend. Reentrant cleanup hooks may observe the published Promise but must not await their own enclosing release operation.

## Verification

Fourteen additional fault/concurrency cases cover prewarm throws and invalid returns, reverse rollback, cleanup failure continuation, gated lease/bundle completion, synchronous/asynchronous unload failure retention, reentrant hooks, recovery through a new lease, and both release/dispose orderings. Twelve cases failed against the previous implementation; the two disposal-order checks guard existing coordination behavior. Public method signatures and package dependencies stay compatible.
