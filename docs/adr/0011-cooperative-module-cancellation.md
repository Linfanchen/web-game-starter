# ADR-0011: Cooperative Module Cancellation and Deadlines

- Status: Accepted
- Version: V1.3.1

## Context

A module start operation could wait indefinitely. A stop request during startup waited for start to settle, but modules had no cancellation signal or deadline contract.

## Decision

ModuleContext exposes an AbortSignal. ModuleHost aborts it on shutdown request or startup failure. Each module start and stop is bounded by configurable deadlines, defaulting to 30 seconds and 10 seconds respectively. Timed-out stop hooks are recorded while shutdown continues with remaining modules.

## Consequences

- Modules must observe the signal, cancel pending work and make cleanup idempotent.
- Stopping during startup rejects the pending `start()` promise after initialization settles or times out and rollback completes. The `stop()` promise resolves after cleanup unless cleanup fails; repeated concurrent stops share that operation.
- Promise timeouts do not forcibly terminate JavaScript work; non-cooperative modules can still complete late and must not mutate disposed resources.
- A stopped or failed host remains single-use.
