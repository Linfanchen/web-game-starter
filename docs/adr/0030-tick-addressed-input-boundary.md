# ADR 0030: Tick-Addressed Input Transitions

- Status: Accepted
- Date: 2026-12-09

## Context

InputManager compared final source state at render-frame boundaries. A complete press/release between frames vanished. Reusing frame edge flags in a fixed-step callback could also lose input on zero-step frames or repeat it during catch-up. Gamepad polling wrote overlapping button/axis actions separately, which would create artificial release/repress transitions once event capture became precise.

## Decision

InputManager records effective aggregate action changes immediately, with positive, monotonically increasing sequence numbers. Repeated source state writes and overlapping held sources do not emit duplicate changes. Frame snapshots expose deeply immutable held names and ordered transitions in addition to the existing query methods. A complete tap makes both edge queries true and leaves the final held state false. Multiple taps remain individually observable in the transition list.

Add TickInputQueue to the DOM-free input package. Callers explicitly enqueue ordered transitions at future ticks and consume each consecutive tick once. Live integration assigns each newly sampled batch to the next unprocessed tick. Zero-step frames retain events; later ticks retain held state without replaying edges. Dropped wall time does not create skipped simulation ticks. Explicitly tick-stamped streams produce the same tick records regardless of render-frame grouping; event order alone cannot determine identical physical-time assignment under different live polling schedules.

Validate enqueue batches atomically: ticks are safe integers in non-decreasing target order, sequences strictly increase, transitions change the projected aggregate state, and pending capacity is respected. Manager and queue buffers default to 4096 transitions and throw before mutation on overflow rather than silently discard input. Consumers own pause/overflow policy. Queue reset restores end-of-tick held state and consumed sequence, discarding future queued events; the game/replay driver resupplies future commands.

Contracts define data/query interfaces. Input exports JSON record validation/conversion without depending on simulation or replay at runtime; those packages are development dependencies for real integration tests only. Game replay envelopes own compatibility, file limits, RNG/domain snapshots and command validation. Query methods are stripped before recording plain input payloads.

Gamepad adapters OR aliases, axes and directional buttons before writing each action once per poll. Browser controller disposal closes collection before removing adapter sources, so a bounded dying buffer cannot prevent teardown. Source removal after manager disposal is an idempotent no-op; new input and polling still reject disposal.

## Integration and verification

Gem Runner consumes input once per fixed tick, resets input/loop state together on scene restart, and synchronizes held movement without replaying menu edges. Its rules still use held movement only. Mosaic's command-based input and Waypoint's game-specific semantic command queue remain appropriate independent consumers.

Tests first reproduced lost taps, missing ordered transitions and unbounded collection. Additional tests cover 0/1/2/5-step grouping, multiple taps/sources, blur, touch cancellation/capture loss, gamepad aliases/disconnection, immutable frames, invalid/overflow batches, reset, dropped time and actual ReplayRecorder/ReplayPlayer snapshot restoration. Browser smoke remains Edge coverage; unobserved changes between gamepad polls and cross-device bitwise determinism are outside this guarantee. See [the integration guide](../implementation/TICK-INPUT-BOUNDARY.md).
