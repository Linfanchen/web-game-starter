# ADR 0021: Replay records semantic commands at simulation tick boundaries

- Status: Accepted
- Version: V1.5.0

## Context

Raw browser events are tied to render frames and device timing. Replay needs a stable, game-level command representation and an explicit simulation boundary.

## Decision

`@wgs/replay` records semantic commands with target tick and sequence. Commands for tick N are applied before advancing from N-1 to N. Snapshots represent state after their tick. Payloads and snapshots are JSON-cloned and must be JSON-compatible. A game-specific driver owns state capture, restore, command application and one-tick advancement.

## Data ownership hardening ? 2026-12-09

Recorder options are copied at construction. `record()`, `toLog()` and `seal()` return independent JSON payload copies; successive exports do not share nested payload data with one another or the recorder. Command metadata and log/command arrays remain shallow-frozen. Payloads in a returned copy remain editable to preserve the existing generic API: seal prevents further recording, not editing a caller-owned detached copy.

ReplayPlayer owns a validated copy of its input log before calling driver initialization. Each command passed to a driver and each snapshot state passed to restore is copied again, so driver mutation cannot alter the player's future playback, source logs, recorder history or a reusable caller snapshot. This adds serialization work at ownership boundaries; games should avoid exporting whole logs simply to query metadata in hot paths. The JSON data restrictions and tick semantics remain unchanged.

## Consequences

- Replay is engine-neutral and can be unit-tested without a browser.
- Input must first be assigned to simulation ticks by an input queue; V1.5 does not implement that queue.
- This does not guarantee deterministic physics or cross-platform bit-identical results.
- Durable storage, checksums, migrations, rollback networking and server verification are future work.
