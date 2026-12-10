# ADR 0024: Two game-owned vertical slices

- Status: Accepted
- Date: 2026-12-09

## Decision

Add `@games/puzzle` (Mosaic) and `@games/tower-defense` (Waypoint) as independent consumers of workspace public APIs. Keep Gem Runner and shared package implementations unchanged in this step. Rules and serializers belong to each app's Domain/Application layers, not Kernel.

Mosaic uses an accessible DOM board and discrete accepted commands. An action index is its replay tick; no render-frame input sampling is involved. Its version-2 save stores the seed and bounded semantic action history, reconstructing board, tray, RNG draw position, and undo history on load. Version-1 placement history migrates explicitly. High scores remain monotonic across undo. The game has no ECS or renderer SDK dependency.

Waypoint uses the Phaser runtime and a 30 Hz fixed simulation. Semantic UI commands are assigned once to the next unprocessed tick and processed in insertion order. This is a game-specific discrete-command queue, not the general raw-input TickInputQueue in the framework backlog. The game owns ECS components and ordered systems for spawning, movement, spatial synchronization, attacks, projectile advancement, damage, and cleanup. Queries are consumed as snapshots; destructive cleanup happens in the final phase.

Projectile and hit-effect objects have explicit pool reset/release ownership. Spatial candidates receive stable targeting order. Game-owned IDs remain stable across snapshot restoration while fresh ECS handles retain generation safety. Snapshots include RNG draw position, pending wave state, projectiles, effects, and cooldowns. The wave checkpoint is captured before any commands for the wave-start tick, so it represents the end of the preceding tick even when builds or upgrades share that tick. It becomes the replay checkpoint only when wave start succeeds. The last wave can replay from this snapshot; a game-level FNV checksum compares the complete end state on the same runtime. This checksum is diagnostic, not cryptographic or competitive verification.

## Verification and limits

Root `verify` now builds all three apps through `build:games`. Existing `build`, `dev`, and `preview` remain demo commands. Playwright starts separate app servers and verifies keyboard/touch-sized Puzzle behavior and tower controls/replay. Node tests cover terminal outcomes, save reconstruction/migration, undo, snapshot restoration, and deterministic playback. The benchmark is a synthetic Node simulation measurement, not a GPU/mobile performance budget.

Tower replay is in-memory and intentionally has no untrusted file import, cloud synchronization, or durable session storage. Advanced music/settings, a general input queue, asset production pipeline, runtime compatibility matrix, and production release certification remain separate work. Puzzle controls use selection and placement rather than drag gestures. No additional template profile is advertised by the CLI.
