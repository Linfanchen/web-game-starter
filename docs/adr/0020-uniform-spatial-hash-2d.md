# ADR 0020: Start with a uniform 2D spatial hash

- Status: Accepted
- Version: V1.5.0

## Context

Tower defense, action and projectile games often need nearby candidate lookup. A general spatial tree or physics engine would be too heavy as a default dependency.

## Decision

Provide `SpatialHash2D` with AABB insertion, update, removal, AABB query and radius-vs-AABB query. It returns broad-phase candidates only and validates bounds/cell expansion.

## Consequences

- No collision response or narrow-phase polygon tests are implied.
- Cell size is workload-specific and must be benchmarked.
- Query result order is not a gameplay ordering contract; callers sort by stable IDs when order matters.
- Dynamic trees and 3D indexing remain separate future decisions.
