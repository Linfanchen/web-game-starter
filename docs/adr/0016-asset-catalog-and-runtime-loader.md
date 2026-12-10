# ADR-0016: Validated Asset Catalog and Runtime Loader Boundary

- Status: Accepted
- Version: 1.4.0

## Context

AssetManager owns resource leases but applications still need a validated content description and a concrete loader implementation.

## Decision

Add Zod Asset Catalog / Bundle Manifest schemas in `@wgs/content`; keep the data shape engine-neutral. Add PhaserAssetLoader in `@wgs/runtime-phaser` to load and unload supported asset types through Phaser Scene Loader and caches.

## Consequences

- Content validation is independent of Phaser.
- Phaser loader calls are serialized because a Scene Loader is a shared queue.
- A dedicated Loading Scene/Loader Owner is recommended; do not mix independent concurrent loader pipelines on the same Scene.
- Build-time atlas packing, compression, content hashing and CDN publishing remain separate pipeline work.
