# ADR-0002: Separate Domain, Application and Engine Presentation

- Status: Accepted
- Date: 2026-12-08

## Context

The initial Demo placed movement, collision, score mutation, random placement and persistence inside a Phaser Scene. This makes gameplay rules difficult to test without booting Phaser and encourages future games to couple business logic to engine APIs.

## Decision

Use three explicit responsibilities:

1. **Domain** owns pure gameplay rules and state transitions.
2. **Application** coordinates use cases, session initialization and persistence through Ports.
3. **Presentation** translates engine input into application calls and renders returned snapshots.

The Gem Runner vertical slice demonstrates this structure with `GemRunnerModel`, `GemRunnerApplication` and `PlayScene`.

## Consequences

- Domain tests run in Node without a browser or Phaser.
- Application tests use Port implementations or test doubles and do not boot the renderer.
- The same rules can later be hosted by a headless simulation or server.
- Scenes remain responsible for rendering and engine input mapping only.
- More complex games should add Application Use Cases rather than moving orchestration back into Scenes.
