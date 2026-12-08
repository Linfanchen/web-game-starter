# ADR-0009: Typed Asset Resource Leases

- Status: Accepted
- Version: V1.3.1

## Context

V1.3.0 AssetLoaderPort returned `void`, so AssetManager could track resource lifetime but consumers could not retrieve the loaded texture, audio buffer, font or model.

## Decision

Make `AssetLoaderPort<TLoadedAsset>.load()` return the loaded resource. `AssetLease<TLoadedAsset>.value` exposes it, and `unload()` receives the same resource instance. Bundle leases expose `get(assetId)` while active.

## Consequences

- The manager remains engine-neutral while the app chooses the resource union type and loader implementation.
- A manager instance uses one loaded-resource type parameter; heterogeneous projects should define a discriminated resource union or create typed managers by resource domain.
- A lease is the ownership boundary; consumers must not retain and use a resource after releasing its lease.
