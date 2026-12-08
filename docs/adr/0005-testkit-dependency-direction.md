# ADR-0005: Keep Testkit Below Production Packages

- Status: Accepted
- Date: 2026-12-08

## Context

The initial persistence test imported MemoryStorage through a relative path into the testkit package, while testkit depended on persistence. This inverted the intended dependency direction and made package boundaries harder to reason about.

## Decision

Testkit depends only on Contracts. Persistence depends on Contracts and declares Testkit as a development dependency for its tests. Production packages do not depend on Testkit.

## Consequences

- Test doubles can be reused by multiple packages.
- Test helpers cannot accidentally become production runtime dependencies.
- Shared test fixtures should implement Ports, not import concrete production stores.
