# ADR 0035: World identity and immutable content releases

- Status: Accepted
- Scope: ECS handles, build-time content tooling, Playroom demo

## World identity

An ECS handle identifies its World, index and generation. A World issues the same identity through creation and queries and rejects handles from other worlds even when an index and generation coincide. Queries return an array of handles in ascending index order. That array retains its membership through later mutations. Its handles still undergo normal liveness checks. Waypoint keeps logical IDs and snapshot data app-owned.

Entity handles are process-local. Rebuild references through the destination World during restoration. Waypoint's scheduler relies on immediate structural updates between systems. Deferred mutation remains a separate change for a consumer that needs explicit flush semantics.

## Content release

An app owns its source directory and catalog. The compiler validates the existing `@wgs/content` schema and resolves relative source files within that directory. Bundle IDs, asset IDs and metadata keys are ordered deterministically. File names contain SHA-256 digests and descriptors include the digest and byte length. Catalogs use paths relative to the generated catalog file.

Playroom builds its existing favicon from `apps/demo/assets/catalog.json`. Vite emits the validated catalog and hashed asset in `dist/content/releases/<catalog-sha256>/`. Both demo pages reference the same hashed asset in production and use the source file in development.

For a local publish, run from the repository root:

```bash
pnpm content:publish apps/demo/assets apps/demo/assets/catalog.json test-results/playroom-content
```

The publisher creates an immutable release directory on the destination filesystem before replacing `current.json` with a same-filesystem rename. A repeat or concurrent publish can reuse an existing byte-identical release. Failed installation leaves the previous pointer and its files available. Older releases remain available to readers and rollback operators. Selected releases can be staged and published on a local filesystem. Atlas assembly, transcoding, CDN upload, release pruning and crash durability across filesystem or power failure remain separate work.
