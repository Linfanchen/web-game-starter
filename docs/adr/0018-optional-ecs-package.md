# ADR 0018: Keep ECS as an optional capability package

- Status: Accepted
- Version: V1.5.0

## Context

Some games have many independently updated entities; other games (Sudoku, Block Blast, card games) are better represented by small domain models. Making ECS mandatory would add conceptual and runtime overhead to simple games.

## Decision

Provide a minimal engine-agnostic ECS in `@wgs/ecs`, not in Kernel. It is Map-backed and focuses on generation-safe entities, typed components, queries and deterministic system ordering. Applications opt in from their composition root.

## Consequences

- Kernel remains small and game-agnostic.
- The starter can support entity-heavy games without forcing ECS on every title.
- The first implementation is not an archetype ECS and must be benchmarked before high-scale claims.
