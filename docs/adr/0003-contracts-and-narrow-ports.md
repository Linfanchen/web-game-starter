# ADR-0003: Stable Contracts and Narrow Ports

- Status: Accepted
- Date: 2026-12-08

## Context

Multiple rendering engines and platform SDKs are optional. If Kernel or Domain imports vendor SDKs, the default dependency graph becomes heavy and engine replacement becomes expensive.

## Decision

Keep stable interfaces in `@wgs/contracts`. Runtime lifecycle, rendering, physics, storage, asset loading, input, audio and networking use separate narrow Ports. Adapters translate third-party APIs into those Ports. A renderer is not automatically a complete Runtime.

## Consequences

- Core packages can be tested without vendor SDKs.
- Optional adapters can be loaded only by Apps that need them.
- Each Port needs contract tests before multiple implementations are treated as interchangeable.
- Do not add optional methods to a Port just to unify unrelated SDKs.
