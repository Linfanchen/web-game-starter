# ADR-0008: Revision-Aware Save Recovery

- Status: Accepted
- Version: V1.3.1

## Context

The V1.3.0 two-key write protocol wrote a pending copy before replacing the primary key. Recovery preferred any valid primary record, even when the pending record represented a newer write. A primary-write failure could therefore silently discard the newest save.

## Decision

Every new save envelope receives a monotonic `revision`, computed from the maximum revision found in primary and pending records. Loading compares both structurally valid envelopes and selects the highest revision, using `savedAt` only as a tie-breaker. Legacy envelopes without a revision are treated as revision zero.

## Consequences

- A failed primary replacement leaves a higher-revision pending record that can be recovered.
- Old V1.3.0 saves remain readable.
- This is not a multi-tab transaction or cloud conflict protocol; concurrent writers still require a stronger storage adapter or coordination strategy.
