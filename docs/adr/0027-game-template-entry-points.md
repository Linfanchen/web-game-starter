# ADR 0027: Explicit Game Template Entry Points

- Status: Accepted
- Date: 2026-12-09

## Context

The CLI copied only Gem Runner, while Mosaic and Waypoint already demonstrate two different game architectures. Reusing these required manual copies, which could retain node_modules, build output, storage identities and conflicting development ports.

## Decision

Separate template selection from runtime profiles. Publish `rules`, `fixed-step` and legacy-default `phaser` entries through `wgs templates` and `wgs create --template`. Add `dom-local` to the manifest runtime-profile schema. Preserve the existing Phaser profile invocation and reject incompatible explicit selections.

Use current reference apps as the source of truth rather than maintain duplicated template trees. Copy app-owned source/tests/assets, excluding dependencies, generated output, symlinks and local environment files. Isolate package name, visible branding, applicable save/replay identities, manifest ID and configured dev port. Preserve existing destinations and roll back only directories created by the current operation.

Generated apps remain pnpm workspace consumers. Installation is explicit; users inspect the shared lockfile change. Architecture/unit discovery and all-app builds include new apps automatically. Browser servers/scenarios remain explicit because assertions must describe the new game's behavior.

## Consequences and verification

Template evolution follows reference-app changes. Files and classes keep their source-game naming where necessary to preserve imports; generated code still needs game-specific customization. Port selection reads static Vite literals and does not reserve operating-system sockets or coordinate concurrent generators. Pixi/Three/online/headless templates remain separate work.

CLI tests cover identity/port isolation, rejected arguments, filtered copy, non-overwrite and rollback. Real-source integration tests generate each entry, run architecture enforcement, TypeScript, Vite and retained tests against generated output. They reuse installed workspace dependencies; clean-install and generated-game browser acceptance are separate checks. See [the usage guide](../implementation/GAME-TEMPLATES.md).
