# Shared Composition Reference

Two different game consumers validate this pattern: Mosaic has DOM controls and command-stepped rules; Waypoint has a Phaser loop and fixed-tick ECS simulation. They share ownership mechanics through public APIs while keeping their models separate.

## Minimal DOM game

```ts
import { composeResources } from '@wgs/kernel';
import { bindBrowserLifetime } from '@wgs/runtime-core';

const mounted = await composeResources((scope) => {
  const application = createApplication(); // Game-owned factory.
  scope.defer(() => application.dispose());
  const view = mountView(application); // Game-owned factory.
  scope.defer(() => view.destroy());
  return application;
});
const lifetime = bindBrowserLifetime({
  dispose: mounted.dispose,
  hot: import.meta.hot, // Optional, at the Vite application boundary only.
});
// An embedding host can await lifetime.destroy() when removing the game.
```

Register cleanup immediately after acquisition, before the next awaited operation. Never await disposal of the scope from one of its own cleanup callbacks. Disposal is sequential and reverse-order; every cleanup is attempted even if earlier callbacks fail.

Actual DOM consumer: `apps/puzzle/src/main.ts`. Its view's own ResourceScope owns event listeners and the replay timer; the outer scope owns that view and the command registry.

## Engine game

Inside the composition callback, own a newly created runtime before waiting for readiness. Transfer cleanup to its lifecycle controller after construction succeeds:

```ts
import type { Dispose } from '@wgs/contracts';

// runtimeFactory and controllerFactory are the concrete choices made by the app.
const runtime = runtimeFactory();
let release: Dispose = () => runtime.destroy();
scope.defer(() => release());
await runtime.ready;
const controller = controllerFactory(runtime);
release = () => controller.destroy(); // Controller now owns runtime shutdown.
```

Actual consumers: `apps/tower-defense/src/main.ts` and `apps/demo/src/game/create-game.ts`. The engine continues to own its frame loop. The controller owns visibility/resize policy, while game pause, input assignment and replay remain application decisions.

## Failure and navigation semantics

| Situation                           | Result                                                |
| ----------------------------------- | ----------------------------------------------------- |
| Setup throws or rejects             | Await registered rollback, then reject initialization |
| Setup and rollback both fail        | Aggregate original initialization and cleanup errors  |
| Repeated/concurrent destruction     | Share one cleanup result, including rejection         |
| Final pagehide or HMR               | Request cleanup and report event-triggered errors     |
| Cached pagehide                     | Preserve mounted resources for browser restoration    |
| Explicit embedding-host destruction | Remove page listener and await cleanup                |

The browser binding is for a successfully mounted game. It does not cancel an in-flight setup callback, guarantee asynchronous completion during unload, or manage save durability. Games must save during play, and asynchronous setup still needs its own cancellation policy when an embedding host can remove it before mounting completes.

No universal base game, mandatory ECS, generic save serializer or new package is needed. New capabilities should follow the same rule: demonstrate common responsibility in actual consumers before extracting an interface.
