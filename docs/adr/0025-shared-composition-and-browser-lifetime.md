# ADR 0025: Share composition ownership and browser lifetime

- Status: Accepted
- Date: 2026-12-09

## Evidence and decision

Mosaic and Waypoint expose the same ownership problem with different renderers: mounting acquires resources, failure must unwind them, and final navigation or development replacement must release them once. Gem Runner duplicates the same pattern. Extract two small functions into existing packages rather than add a game superclass or new package.

`composeResources(setup)` in Kernel accepts a typed synchronous/asynchronous setup callback with a ResourceScope. It returns `{ value, dispose }`; setup failure awaits rollback and rethrows the original error, combining it with cleanup failure only when necessary. The caller owns dependency selection, acquisition order, and cleanup registration. Concurrent normal shutdown inherits ResourceScope's shared promise.

`bindBrowserLifetime({ dispose, target?, hot?, onError? })` in Runtime Core binds an already mounted game to terminal `pagehide` and an optional structural HMR hook. Explicit destruction shares the same promise and unregisters the page listener. Event-triggered rejection is reported. Cached navigation (`persisted=true`) preserves the mounted game so back/forward restoration retains working controls. Final navigation is best effort: browsers do not guarantee completion of asynchronous unload cleanup; persist important state during play.

Kernel remains DOM-free. Runtime Core depends only on Contracts, not Kernel or Vite. The common capability is the existing `Dispose` callback; engine-specific runtime handles and optional HMR integration remain explicit at the composition root.

## Consumers and boundaries

All three game entry points use the browser lifetime binding. Puzzle, tower defense and Gem Runner use scoped composition. Phaser readiness and transfer of cleanup to RuntimeLifecycleController remain explicit, as do optional audio fallback and game control listeners.

Do not generalize Puzzle's command-step replay and saves into Tower Defense's fixed-tick simulation, or introduce a universal snapshot schema. Rules, command maps, RNG capture, pool/spatial integration, replay policy and UI remain game-owned. The shared functions neither create a frame loop nor invent a plugin system.

Tests cover sync/async startup failure, rollback failures, reverse-order shutdown, cached navigation, concurrent HMR/navigation/manual disposal, event error reporting and listener removal. Existing game integration and browser scenarios validate the migrated consumers.
