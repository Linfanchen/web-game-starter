# ADR 0001: Optional Adapter Dependencies

- Status: Accepted
- Date: 2026-12-08

## Context

The framework must support 2D, 3D, physics and multiplayer projects without forcing every game to install every engine and SDK.

## Decision

- Phaser is the default 2D runtime for the starter demo.
- PixiJS is an alternative 2D renderer, not a second mandatory renderer.
- Three.js is installed only by a 3D game.
- Rapier is installed only when physics capability is selected.
- Colyseus Client is installed only by a multiplayer game.
- Optional adapter packages declare optional peer dependencies. Apps explicitly add both the Adapter and the SDK they use.
- Kernel and Simulation depend on Contracts, never on concrete engines.

## Consequences

- The default app has a smaller dependency graph.
- Each adapter can be versioned and tested independently.
- Runtime selection must be explicit in the App Composition Root.
- Adding an Adapter does not automatically migrate the sample game's scene code.
