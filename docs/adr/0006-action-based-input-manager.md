# ADR-0006: Action-Based Multi-Source Input Manager

- Status: Accepted
- Date: 2026-12-08

## Context

Gameplay code should not depend directly on physical keyboard codes, touch gestures or gamepad button indices. Multiple devices may hold the same logical action at the same time.

## Decision

`InputManager` aggregates logical action states by source ID. Input adapters call `setActionState(sourceId, action, isDown)`. The App calls `advanceFrame()` once at the input-frame boundary and reads an immutable snapshot with `isDown`, `wasPressed` and `wasReleased`.

ADR 0030 adds immediate effective-transition capture and ordered immutable frame data. Complete between-frame taps retain both edges; edge queries reflect any matching change in the frame rather than only the net final-state difference. TickInputQueue assigns those changes to explicit simulation ticks.

## Consequences

- Keyboard, touch and gamepad can map to the same action names.
- An action remains down while any source still holds it.
- Source removal produces a release edge on the next frame when no other source holds the action.
- DOM listeners, physical key maps, rebinding and gamepad polling remain adapter responsibilities.
