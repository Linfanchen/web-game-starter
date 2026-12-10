# ADR 0034: Persistence, replay, and release verification

- Status: Accepted
- Scope: Persistence, replay, production builds, Pixi, and Three

## Data boundaries

The synchronous and asynchronous stores share the same `inspect` results. They distinguish ready, missing, invalid, migration required, and newer-schema records. Inspection leaves stored records untouched. Local `load` still repairs a recoverable pending write. Both `load` methods throw `SaveSchemaVersionError` for a newer record. Game code owns payload validation and migrations.

IndexedDB reads validate envelope metadata. A compare-and-write and its revision check use one transaction. Revision conflicts carry the expected and observed revisions, and the newer-schema check takes precedence. An explicit deletion starts a new revision history on the next write. Local storage keeps interrupted-write recovery within its synchronous interface.

A replay advance that mutates the driver and then fails requires a restored checkpoint before playback can continue. Restoration resets the command cursor from the checkpoint tick. Players accept format 1 by default and can explicitly opt into another format. `decodeReplayLog` bounds UTF-8 bytes, command count, tick and nesting at the text import boundary. Games own semantic validation, supported game versions and format migration. Consumers can use the same `maxTick` when constructing a player to bound playback work. The decoder returns a log for integration into a game, with no file UI added by the framework.

## Release verification

Run `pnpm build:games` followed by `pnpm e2e:release`. The release test mounts the built Hub output at the root and the independent game outputs at `/puzzle/` and `/tower-defense/`. It checks navigation, refresh, failed asset requests, and optional SDK exclusion from production source maps. The release suite also exercises IndexedDB across two browser tabs.

The runtime fixture uses Pixi 8.8.1 and Three 0.170.0 with the actual browser WebGL implementations. Both adapters have independent typechecks. The fixture verifies frame progression, host resize, pause/resume, canvas removal and remount. Three additionally exercises WebGL context loss and restoration. The SDKs are fixture and adapter development dependencies. Game consumers still select their SDKs and adapters explicitly. Rapier and Colyseus SDK compatibility and production hosting remain separate.
