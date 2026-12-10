# ADR-0015: Engine-Agnostic Logical Scene Manager

- Status: Accepted
- Version: 1.4.0

## Context

Applications need a consistent lifecycle for logical screens/sessions (gameplay, pause, settings, result) without coupling Application logic to Phaser Scene Manager or Pixi/Three display trees.

## Decision

Add `@wgs/scenes` with serialized start/replace/push/pop/restart/shutdown operations. Scene definitions expose enter/exit/suspend/resume hooks and an AbortSignal per entry.

## Consequences

- SceneManager owns logical flow, not engine display objects.
- Engine-specific transitions require a separate adapter.
- Failed target entry attempts to restore the previous logical scene.
- All transitions are serialized to avoid overlapping lifecycle mutations.
