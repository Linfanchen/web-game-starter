# ADR-0004: Reference-Counted Asset Leases

- Status: Accepted
- Date: 2026-12-08

## Context

Assets are shared by scenes, UI and gameplay entities. Loading the same asset repeatedly wastes time and memory; unloading too early breaks active consumers.

## Decision

The engine-independent AssetManager deduplicates concurrent loads by asset ID and descriptor. Each consumer receives a lease. The asset is unloaded when the final lease is released or the manager is disposed.

Each lease's concurrent, reentrant and subsequent `release()` calls share one Promise, including its failure. Cleanup begins in a microtask after publishing the operation; bundle access closes immediately. Non-final leases retain the normal reference-counting semantics. See ADR 0029 for failure recovery and coordination with manager disposal.

## Consequences

- Consumers must release leases when their lifecycle ends.
- Asset IDs must be stable and descriptors must not conflict.
- The loader adapter owns engine-specific loading and destruction.
- Build-time atlas packing, compression, CDN publishing and memory budgeting remain separate future work.
