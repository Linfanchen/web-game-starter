# ADR-0012: Runtime Lifecycle Coordination

- Status: Accepted
- Version: 1.4.0

## Context
Phaser, Pixi and Three own different frame-loop implementations. A shared second RAF loop would cause duplicate ticking and unclear ownership. Browser visibility, host resize and WebGL context events nevertheless need consistent handling.

## Decision
Keep engine-native frame-loop ownership inside each Runtime adapter. Add optional `canvas` and `resize()` to RuntimeAdapter and a `RuntimeLifecycleController` that coordinates pause reasons, resize observation, page visibility and WebGL context loss/restoration.

## Consequences
- Runtime Core remains independent of engine SDKs.
- Headless adapters remain compatible because canvas/resize are optional.
- Applications should route manual pause/resume through the controller when browser lifecycle automation is enabled.
- Context restoration callbacks may require engine-specific resource rebuilding; the controller does not pretend to reconstruct arbitrary GPU resources.
