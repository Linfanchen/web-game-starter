# ADR 0033: Cancellable browser game startup

- Status: Accepted
- Scope: Runtime Core, Phaser, Gem Runner, and Waypoint

## Context

The Phaser apps attached their browser lifetime after asynchronous setup. A navigation or development replacement during setup could miss cleanup. Separately, Phaser 3.90 marks a game for destruction on its next step. A paused game stops requesting frames, so the adapter could return from disposal while the canvas and engine remained mounted.

## Decision

Bind browser lifetime before starting asynchronous setup with `mountBrowserGame`. Terminal `pagehide` and HMR abort the startup signal and share a disposal operation. A persisted `pagehide` preserves the existing mount. Composition roots register cleanup immediately and check cancellation after asynchronous work. Each root retains responsibility for adapter choice and rollback.

The Phaser adapter reports `starting` before successful engine boot. Its readiness rejects on cancellation or startup failure. Phaser creates its internal scene before scheduling game scenes, so cancellation observed at that boundary skips game-scene registration while letting engine managers finish booting safely. Runtime Core applies pending pause reasons and resize when the runtime is ready.

Phaser disposal closes the adapter immediately and shares one completion promise. At a microtask boundary it uses Phaser's documented destruction request and runs the pending-destroy branch of the engine step. Cleanup can then finish in a hidden document or while the frame loop is sleeping. The adapter owns its Phaser visibility and focus listeners so same-page remounts can release them without overwriting window handlers.

The Phaser adapter follows the installed Phaser 3.90 startup and teardown order. Browser regression tests cover scene startup failure, exit while booting, paused destruction, remount, and simulated cached and terminal navigation. Recheck the SDK boot and destroy hooks with these tests when upgrading Phaser.
