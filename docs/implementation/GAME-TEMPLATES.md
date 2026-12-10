# Game Template Entry Points

## Choose a starting point

Run `pnpm wgs templates` to compare templates; `pnpm wgs profiles` lists runtime readiness. Templates select a reference game and its capabilities; profiles describe the runtime composition.

| Template     | Source               | Runtime           | Included behavior                                                                          |
| ------------ | -------------------- | ----------------- | ------------------------------------------------------------------------------------------ |
| `rules`      | `apps/puzzle`        | `dom-local`       | DOM board, pure domain/application, typed commands, undo, versioned saves, semantic replay |
| `fixed-step` | `apps/tower-defense` | `2d-phaser-local` | Phaser, fixed ticks, ECS, object pools, spatial targeting, wave snapshot replay            |
| `phaser`     | `apps/demo`          | `2d-phaser-local` | Small Gem Runner reference, input/audio/assets, saves and explicit runtime composition     |

Use rules for board/card/turn-based games. Choose fixed-step when entity count and real-time simulation justify its extra systems. These are editable reference games, not empty genre engines. The Phaser default remains compatible with `pnpm wgs create my-game` and `--profile 2d-phaser-local`; `--profile dom-local` selects rules. Explicit template/profile combinations must match. Alternative renderer, physics, online and headless templates are not available yet.

## Create and run

From the repository root:

```bash
pnpm wgs create my-puzzle --template rules --title "My Puzzle"
# Or: pnpm wgs create my-defense --template fixed-step --port 5180
pnpm install --no-frozen-lockfile
pnpm --filter @games/my-puzzle dev
```

Names use lowercase kebab-case; Windows reserved names are rejected. Titles accept 1–60 Unicode letters/numbers, spaces, dots, underscores and hyphens. Quote titles containing spaces. The CLI prints the selected port; without `--port` it chooses the first port from 5173 absent from existing apps' literal Vite port configuration. This does not detect unrelated running processes; Vite's strict port setting reports those conflicts. Ports must be integers from 1024 through 65535.

The app is created exclusively under `apps/<name>` and existing destinations are preserved. Copy/configuration failure removes the newly created directory. Parallel CLI invocations are not a port-reservation service; assign explicit distinct ports when scaffolding concurrently.

## What to customize

The generator changes package name, visible title, save key where present, replay game version where present, demo manifest ID and dev port. It retains source tests, assets and dependency selection. Dependencies, builds, coverage, browser reports, symlinks, log files and local `.env*` files are excluded; `.env.example` is retained. Audit any other app-owned files before copying sensitive material into a reference app.

For rules/fixed-step, start in `src/domain/`, `src/application/`, then `src/main.ts` and presentation. Phaser uses `src/game/domain/`, `src/game/application/`, `src/game/create-game.ts` and scenes. Replace rules, UI copy, content, test expectations and identifiers as the new game evolves. Advance save schemas/migrations and replay compatibility deliberately. Keep browser/engine objects outside domain/application.

These apps depend on sibling `@wgs/*` packages and root tooling. They are not standalone exports. Review and commit the updated shared lockfile after installation; frozen CI installation should then work with the new importer.

## Validate the new game

```bash
pnpm --filter @games/my-puzzle typecheck
pnpm exec vitest run apps/my-puzzle
pnpm --filter @games/my-puzzle build
pnpm check:architecture
pnpm verify
pnpm format:check
```

Architecture checks and unit discovery cover new apps automatically; `build:games` and `verify` build all apps. Root `dev` starts the library and all three references; `build` and `preview` select the library/Gem Runner app. The `phaser` generator promotes `gem-runner.html` to the generated `index.html` and removes the library script/styles and extra HTML entry, so a new game opens directly. Add a dedicated server and scenarios to `playwright.config.ts` and `e2e/` before claiming browser validation for the generated game.

CLI regressions generate all three real templates in temporary workspaces, check boundaries, typecheck, build, and run retained source tests against the generated files. They reuse locally installed dependencies and do not verify a clean install, generated-app browser interaction, or production readiness. Run them with `pnpm exec vitest run tools/cli/src`.
