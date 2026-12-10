# ADR-0013: Browser Input Adapters and Action Mapping

- Status: Accepted
- Version: 1.4.0

## Context

Gameplay code should not branch on physical key codes, pointer types or gamepad indices. InputManager already aggregates logical action states but does not subscribe to browser events.

## Decision

Keep `@wgs/input` DOM-free. Add `@wgs/input-browser` adapters for keyboard, pointer, touch and gamepad. `BrowserInputController.advanceFrame()` is the single frame boundary that polls gamepads and advances edge states.

Frame results now include ordered effective transitions for TickInputQueue (ADR 0030). Gamepad aliases/axes are merged before each action write. Controller shutdown ends collection before adapter source removal; buffer capacity does not block teardown.

## Consequences

- Domain consumes semantic Actions only.
- Browser listeners are owned/disposed by the App composition root.
- Touch controls use declarative `data-wgs-action` zones.
- Analog axes, keybinding UI, haptics and gestures remain later work.
