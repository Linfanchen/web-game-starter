# Game Vertical Slices — V1.5.0

## Run and build

| Game     | Command                  | Address               |
| -------- | ------------------------ | --------------------- |
| Mosaic   | `pnpm dev:puzzle`        | http://localhost:5174 |
| Waypoint | `pnpm dev:tower-defense` | http://localhost:5175 |

Run `pnpm build:games` to build all apps. Each app's `dist/` is an independent static deployment. `pnpm build` still builds Gem Runner only. Run `pnpm install --frozen-lockfile` after checkout.

## Mosaic

Choose one of three shapes and select its anchor cell on the 8×8 board. Full rows/columns clear simultaneously. Consecutive clearing moves increase the combo. The run ends when no remaining shape fits, or through Finish run. Undo restores the previous board, tray, score and random generation state, while preserving the personal best. Use Pause/Keep playing, New board, or Replay this run.

Keyboard: 1–3 select a shape; arrows move the board focus; Enter places; U undoes; Escape pauses. Touch uses select-then-place. Progress saves after accepted actions under `wgs.mosaic.save`. Version-1 placement histories migrate to version 2. Storage errors allow play to continue with a visible notice. Saves from a newer version are preserved, and the session is explicitly marked unsaved; restart does not re-enable writes until a compatible client reloads.

## Waypoint

Build towers on grass for 40 credits. The three bend shortcuts provide good initial positions and large touch targets. Select an existing tower to upgrade for 40 credits, up to level 3. Send each of three waves when ready. Defeating enemies earns credits; enemies reaching the clearing cost lives. All three waves completed with lives remaining wins; zero lives loses.

Pause/resume and 1×/2×/4× controls affect live play. Replay last wave restores its pre-wave snapshot and checks the resulting state against the live run. Restart releases the previous world's pool leases and creates a new seeded session. Replay and tower progress are session-local.

## Evidence

- Pure Node tests exercise Puzzle invalid placements, RNG/undo, save migration/reconstruction, replay, paused behavior, and storage failure.
- Tower tests exercise building constraints, complete victory and defeat, pool disposal, zero-step input retention, complete replay equality, and midwave snapshot restoration.
- Browser scenarios cover Puzzle placement/undo/reload/pause/finish, and tower building/upgrading/pause/restart and wave replay. The local browser is installed Edge; bundled Chromium remains a separate environment check.
- Screenshots are generated in Playwright's ignored `test-results/` directory.

## Synthetic simulation benchmark

For real browser gameplay, use `pnpm perf:games` and [the production performance guide](REAL-GAME-PERFORMANCE-V1.5.0.md). It measures normal waves and UI flows; the injected-enemy Node workload below remains a distinct experiment.

Command: `pnpm --filter @games/tower-defense benchmark`.

Windows, Node 22.22.2, one local run; 120 simulation ticks per case, one tower, 50/250/1000 injected enemies:

| Enemies | Total milliseconds | Mean tick milliseconds |
| ------- | ------------------ | ---------------------- |
| 50      | 17.39              | 0.145                  |
| 250     | 23.92              | 0.199                  |
| 1000    | 55.83              | 0.465                  |

These are synthetic CPU timings without rendering or repeated statistical sampling. They establish a reproducible script, not device certification, pool speedup evidence, or a browser frame-time budget.

See ADR 0024 for ownership and determinism boundaries. General TickInputQueue is now implemented and integrated into Gem Runner (ADR 0030); Mosaic and Waypoint retain their game-owned semantic command flows. Deferred ECS command buffers, production asset pipeline, replay file import/persistence, and cross-device verification remain open.
