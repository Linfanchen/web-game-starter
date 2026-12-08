# ADR 0021: Replay records semantic commands at simulation tick boundaries

- Status: Accepted
- Version: V1.5.0

## Context

Raw browser events are tied to render frames and device timing. Replay needs a stable, game-level command representation and an explicit simulation boundary.

## Decision

`@wgs/replay` records semantic commands with target tick and sequence. Commands for tick N are applied before advancing from N-1 to N. Snapshots represent state after their tick. Payloads and snapshots are JSON-cloned and must be JSON-compatible. A game-specific driver owns state capture, restore, command application and one-tick advancement.

## Consequences

- Replay is engine-neutral and can be unit-tested without a browser.
- Input must first be assigned to simulation ticks by an input queue; V1.5 does not implement that queue.
- This does not guarantee deterministic physics or cross-platform bit-identical results.
- Durable storage, checksums, migrations, rollback networking and server verification are future work.
