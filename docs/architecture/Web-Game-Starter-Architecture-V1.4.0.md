# Web Game Starter — Architecture & Engineering Specification V1.4.0

> Project: `web-game-starter`  
> Version: **1.4.0**  
> Focus: Runtime & Platform Infrastructure  
> Baseline: V1.3.1

## 1. Executive Summary

V1.4 connects the previously independent infrastructure primitives into a usable browser game platform. It adds a shared browser lifecycle coordinator, concrete browser input adapters, WebAudio and Phaser audio backends, a logical Scene Manager, validated asset catalogs and a Phaser asset loader.

V1.4 does **not** replace engine-native frame loops. Phaser owns its Game Loop, Pixi owns its Application Ticker, and Three owns its WebGLRenderer animation loop. The framework standardizes lifecycle semantics and app-facing contracts while leaving engine internals inside adapters.

### 1.1 Goals

1. Unify pause/resume/destroy/resize semantics across Runtime adapters.
2. Handle tab visibility, host resizing and WebGL context loss.
3. Convert keyboard, mouse, touch and gamepad inputs into semantic Actions.
4. Separate audio policy from playback backends and require explicit browser audio unlock.
5. Coordinate logical scene/screen lifecycle with serialized, rollback-aware transitions.
6. Validate asset catalogs and connect AssetManager bundles to Phaser's loader/cache.
7. Demonstrate the new infrastructure in the Phaser Demo without importing optional Pixi/Three/Rapier/Colyseus SDKs.

### 1.2 Non-goals

- A replacement for Phaser/Pixi/Three Scene Graphs.
- A universal engine-owned frame loop.
- Analog touch joystick authoring, gesture recognition or keybinding UI.
- A complete build-time asset pipeline (packing, transcoding, compression, CDN).
- ECS, world streaming, LOD, multiplayer authority, cloud saves or monetization.
- Full CLI composition templates for every Runtime Profile.

## 2. Target Architecture

```mermaid
flowchart TB
  APP[Game App / Composition Root]
  APP --> FLOW[Scene Flow Manager]
  APP --> LIFE[Runtime Lifecycle Controller]
  APP --> INPUT[Browser Input Controller]
  APP --> AUDIO[Audio Manager]
  APP --> ASSET[Asset Manager + Manifest]
  APP --> SIM[Fixed-Step Simulation]
  FLOW --> DOMAIN[Application / Domain]
  LIFE --> RUNTIME[RuntimeAdapter Contract]
  INPUT --> INPUTPORT[InputPort / InputManager]
  AUDIO --> AUDIOPORT[AudioPort]
  ASSET --> ASSETPORT[AssetLoaderPort]
  RUNTIME --> PHASER[Phaser Runtime]
  RUNTIME --> PIXI[Pixi Runtime]
  RUNTIME --> THREE[Three Runtime]
  INPUTPORT --> BROWSER[Keyboard / Pointer / Touch / Gamepad]
  AUDIOPORT --> WEB[WebAudio Backend]
  AUDIOPORT --> PA[Phaser Audio Backend]
  ASSETPORT --> PL[Phaser Asset Loader]
  SIM --> DOMAIN
```

### 2.1 Dependency rules

- Domain imports no browser or engine modules.
- Contracts has no third-party dependencies.
- Runtime Core depends only on Contracts and browser platform types.
- Browser Input depends on `@wgs/input` and Contracts, never on Phaser.
- WebAudio depends on Contracts and Web Audio browser APIs, never on Phaser.
- Scene Manager depends on Contracts and manages logical screen lifecycles only.
- Phaser-specific Asset and Audio loaders stay in `@wgs/runtime-phaser`.
- Pixi/Three remain optional peer SDKs loaded dynamically.

## 3. Runtime Lifecycle Contract

### 3.1 RuntimeAdapter

`RuntimeAdapter` retains:

```ts
interface RuntimeAdapter {
  readonly id: string;
  readonly state: 'running' | 'paused' | 'destroyed';
  readonly canvas?: HTMLCanvasElement;
  readonly ready?: Promise<void>;
  pause(): void;
  resume(): void;
  resize?(width: number, height: number): void;
  destroy(): void | Promise<void>;
}
```

`canvas` and `resize()` are optional to preserve compatibility with headless or non-canvas adapters.

### 3.2 RuntimeLifecycleController

`@wgs/runtime-core` wraps a RuntimeAdapter and a host element.

Responsibilities:

- observe host size using ResizeObserver; fall back to window resize;
- await optional Runtime `ready` and attach WebGL events to late-created canvases (important for Phaser Boot);
- pause on `document.visibilityState === 'hidden'` by default;
- handle WebGL `contextlost` / `contextrestored` events on the canvas;
- expose explicit manual `pause()` / `resume()`;
- preserve independent pause reasons (`manual`, `document-hidden`, `webgl-context-lost`);
- resume only when all pause reasons are cleared and the Controller itself caused the pause;
- remove listeners, disconnect observers and destroy the underlying Runtime once.

The Controller does not run the frame loop and does not force engine-specific context recreation. A context-restored callback is exposed so an application can rebuild resources if its engine requires it.

### 3.3 Engine loop ownership

| Runtime | Frame-loop owner             | Pause/resume implementation       | Resize                        |
| ------- | ---------------------------- | --------------------------------- | ----------------------------- |
| Phaser  | Phaser Game Loop             | `game.loop.sleep/wake`            | `game.scale.resize`           |
| Pixi    | Pixi Application Ticker      | `app.stop/start`                  | `app.renderer.resize`         |
| Three   | WebGLRenderer Animation Loop | `setAnimationLoop(null/callback)` | camera aspect + renderer size |

Never run a second independent RAF loop on top of an engine's own ticker unless the adapter explicitly owns that loop.

## 4. Browser Input Architecture

### 4.1 Data flow

```mermaid
flowchart LR
  KEY[Keyboard Events] --> HUB[BrowserInputController]
  PTR[Mouse Pointer] --> HUB
  TOUCH[Touch Pointer] --> HUB
  PAD[Gamepad Poll] --> HUB
  HUB --> IM[InputManager]
  IM --> SNAP[InputSnapshot]
  SNAP --> SIM[Fixed-Step Simulation]
  SIM --> DOMAIN[Game Domain]
```

### 4.2 Adapters

**KeyboardInputAdapter**

- default `WASD`, arrow keys, Space, Enter, Escape mappings;
- mapping override by `KeyboardEvent.code`;
- ignores editable inputs/contenteditable targets;
- suppresses browser defaults for arrow/space keys by default;
- releases all source actions on window blur;
- tracks physical keys separately so `W` + `ArrowUp` does not release `move.up` until both keys are released.

**PointerInputAdapter / TouchInputAdapter**

- event delegation on a supplied host element;
- maps `data-wgs-action="move.left"` etc. to logical actions;
- supports multiple simultaneous pointers using per-pointer source IDs;
- releases on pointerup, pointercancel, lostpointercapture and adapter disposal;
- touch uses Pointer Events with `pointerType === 'touch'`.

**GamepadInputAdapter**

- polls only when `BrowserInputController.advanceFrame()` is called;
- maps standard buttons 0/1/9 and D-pad 12–15;
- maps left stick axes 0/1 using configurable dead-zone threshold;
- removes stale source state when a gamepad disconnects.

### 4.3 Frame boundary

The App must call `advanceFrame()` exactly once at the selected input-frame boundary. The controller polls gamepads, advances InputManager edge state, then returns one immutable `InputSnapshot`. Do not call `advanceFrame()` independently from multiple Scenes.

### 4.4 Limitations

- no analog axis value in InputSnapshot yet;
- no keybinding editor or persistence;
- no gesture recognizer;
- touch UI must provide elements with `data-wgs-action` attributes;
- gamepad vibration/haptics are not included.

## 5. Audio Architecture

### 5.1 Layers

```text
Game Use Case
    ↓
AudioManager (master / mute / per-sound / bus policy)
    ↓ AudioPort
Selected Backend
    ├── WebAudioBackend
    └── PhaserAudioBackend
```

### 5.2 WebAudioBackend

- accepts an injected AudioContext or creates its own browser AudioContext;
- `unlock()` resumes a suspended context and must be called from a user gesture;
- `registerSound(id, AudioBuffer, busId)` registers decoded sound buffers;
- `registerTone()` creates a small synthesized tone for tests/demo feedback;
- supports `sfx`, `music`, `ui` buses (additional buses are created on demand);
- tracks each BufferSource/Gain voice by instance ID;
- supports stop, stopAll, master volume, bus volume and deterministic cleanup;
- returns `null` from play while context remains locked; it does not bypass autoplay restrictions.

### 5.3 PhaserAudioBackend

- uses a Scene SoundManager and cached sound key;
- returns an instance ID for each playback voice;
- supports volume, loop, stop and stopAll;
- does not destroy the Scene SoundManager because its lifecycle belongs to Phaser Scene/Runtime.

### 5.4 Ownership

AudioManager owns the backend passed to it and calls backend dispose. Do not share one disposable backend across multiple AudioManagers unless an external owner coordinates its lifecycle.

## 6. Logical Scene Manager

### 6.1 Responsibility

`@wgs/scenes` manages logical Scene / Screen / Session lifecycle, not render objects.

```ts
interface SceneDefinition<TData = unknown> {
  readonly id: string;
  enter(context: SceneLifecycleContext<TData>): void | Promise<void>;
  exit?(context: SceneLifecycleContext<TData>): void | Promise<void>;
  suspend?(context: SceneLifecycleContext<TData>): void | Promise<void>;
  resume?(context: SceneLifecycleContext<TData>): void | Promise<void>;
}
```

### 6.2 Operations

- `register`: unique scene IDs.
- `start`: start an empty stack.
- `replace`: exit current and enter target; on target failure attempt to re-enter previous scene.
- `push`: suspend current, then enter overlay (Pause/Settings).
- `pop`: exit overlay and resume previous scene.
- `restart`: replace current with a fresh entry.
- `shutdown`: exit stack in reverse order, aggregate cleanup failures.

All transitions are serialized through a Promise queue. Every Scene Entry owns an AbortController; exiting aborts its signal before calling the exit hook. Scene hooks should use the signal to cancel asynchronous loads and work.

### 6.3 Failure semantics

- target scene enter failure aborts target and attempts to restore previous scene;
- push enter failure attempts to resume the suspended scene;
- pop resume failure attempts to re-enter the scene being popped;
- cleanup errors are aggregated and never silently swallowed;
- SceneManager shutdown is terminal; register/start/replace/push/pop are rejected after shutdown.

### 6.4 Boundary

Phaser's `SceneManager`, Pixi Containers and Three Object3D remain engine-owned. Use an engine adapter when an application needs to map logical Scene transitions to actual engine Scene transitions.

## 7. Asset Catalog and Runtime Loading

### 7.1 Manifest schema

```ts
interface AssetDescriptor {
  readonly id: string;
  readonly type: 'image' | 'spritesheet' | 'atlas' | 'audio' | 'json' | 'text';
  readonly source: string;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

interface AssetBundleManifest {
  readonly id: string;
  readonly version: string;
  readonly assets: readonly AssetDescriptor[];
}
```

`AssetCatalogSchema` validates schema version and duplicate bundle IDs. `parseAssetCatalog()` is the only untrusted JSON entry point; `toAssetBundle()` converts validated data to the engine-neutral bundle shape.

### 7.2 PhaserAssetLoader

Supported types:

| Type        | Phaser Loader      | Cache / Return value |
| ----------- | ------------------ | -------------------- |
| image       | `load.image`       | Texture              |
| spritesheet | `load.spritesheet` | Texture with frames  |
| atlas       | `load.atlas`       | Texture Atlas        |
| audio       | `load.audio`       | Audio cache entry    |
| json        | `load.json`        | JSON cache data      |
| text        | `load.text`        | Text cache data      |

Spritesheet metadata requires `frameWidth` and `frameHeight`; Atlas metadata requires `textureURL`.

The adapter serializes its own calls because a Scene Loader is a shared mutable queue. It requires exclusive ownership of that Scene Loader while bundle loads run. The App should create a dedicated Loading Scene or loader owner for production use.

### 7.3 Asset lifecycle

```mermaid
flowchart TD
  MAN[Parse Asset Catalog] --> BUNDLE[Resolve Bundle Manifest]
  BUNDLE --> AM[AssetManager.acquireBundle]
  AM --> LOADER[AssetLoaderPort]
  LOADER --> ENGINE[Phaser Loader + Cache]
  ENGINE --> LEASE[Typed AssetBundleLease]
  LEASE --> SCENE[Scene Uses Resource]
  SCENE --> RELEASE[Scene Exit Releases Lease]
  RELEASE --> REF{Reference Count = 0?}
  REF -->|yes| UNLOAD[Adapter Unloads Cache Entry]
  REF -->|no| KEEP[Shared Resource Remains Loaded]
```

### 7.4 Limitations

- manifest validation and runtime loading are implemented;
- no manifest URL fetch service or environment override system yet;
- no build-time atlas packer, image/audio transcoder, KTX2/Basis, GLTF optimizer, hash or CDN publishing;
- Phaser loader adapter must not compete with other users of the same Scene Loader queue.

## 8. Package Map

| Package            | Responsibility                              | Depends on                        |
| ------------------ | ------------------------------------------- | --------------------------------- |
| `contracts`        | Ports and shared types                      | none                              |
| `kernel`           | Module lifecycle, event and command routing | contracts                         |
| `runtime-core`     | Browser lifecycle coordination              | contracts                         |
| `scenes`           | Logical scene lifecycle                     | contracts                         |
| `input`            | Action-state aggregation                    | contracts                         |
| `input-browser`    | Keyboard/pointer/touch/gamepad adapters     | contracts, input                  |
| `audio`            | Audio policy                                | contracts                         |
| `audio-web`        | WebAudio implementation                     | contracts                         |
| `assets`           | Asset leases and bundle lifetime            | contracts                         |
| `content`          | Game and asset schemas                      | contracts, Zod                    |
| `runtime-phaser`   | Phaser runtime, loader and sound adapter    | contracts, Phaser                 |
| `runtime-pixi`     | Optional Pixi Runtime                       | contracts, optional Pixi peer     |
| `runtime-three`    | Optional Three Runtime                      | contracts, optional Three peer    |
| `physics-rapier`   | Optional physics adapter                    | contracts, optional Rapier peer   |
| `adapter-colyseus` | Optional room client adapter                | contracts, optional Colyseus peer |

## 9. Testing Strategy

| Area              | Required tests                                                                                      |
| ----------------- | --------------------------------------------------------------------------------------------------- |
| Runtime Lifecycle | independent pause reasons, resize, context loss/restoration, idempotent destroy                     |
| Input             | multiple keys mapped to one action, blur release, pointer multi-touch, gamepad dead zone/disconnect |
| Audio             | locked playback, unlock, voice stop, bus volume, disposal ownership                                 |
| Scene Manager     | serialized transitions, push/pop, failed enter rollback, shutdown cleanup                           |
| Asset Manifest    | malformed descriptors, duplicate bundle IDs, manifest conversion                                    |
| Phaser Loader     | supported asset types, load error, queue serialization, unload cache keys                           |
| E2E               | keyboard movement, touch action, pause/resume, restart, persistence                                 |

Run:

```bash
pnpm install
pnpm verify
pnpm exec playwright install chromium
pnpm e2e
```

## 10. Compatibility and Migration

V1.4 is source-compatible with existing Runtime adapters because `canvas` and `resize()` are optional additions. Apps that want automatic browser resizing must implement `resize()`.

New packages are opt-in workspace dependencies. The default Demo uses BrowserInputController, RuntimeLifecycleController, SceneManager and WebAudioBackend. Pixi/Three remain optional and are not added to the Demo dependency list.

## 11. Implementation Status

| Capability                                     | Status                                   |
| ---------------------------------------------- | ---------------------------------------- |
| RuntimeAdapter optional canvas/resize contract | implemented                              |
| RuntimeLifecycleController                     | implemented                              |
| Phaser Runtime resize/canvas                   | implemented                              |
| Pixi Runtime lifecycle                         | implemented basic adapter                |
| Three Runtime lifecycle + animation loop       | implemented basic adapter                |
| Keyboard / pointer / touch / gamepad           | implemented basic adapters               |
| WebAudio backend + named buses + unlock        | implemented basic backend                |
| Phaser Audio backend                           | implemented basic backend                |
| Logical SceneManager                           | implemented                              |
| Asset Catalog Schema + converter               | implemented                              |
| Phaser Asset Loader                            | implemented for six declared asset types |
| Complete asset build pipeline                  | not implemented                          |
| Analog touch axes / rebinding UI               | not implemented                          |
| Full CLI templates for Pixi/Three/online       | not implemented                          |
| ECS / world streaming / multiplayer authority  | not implemented                          |

A status of implemented means code exists in this repository; it does not mean all target browsers or production workloads have been certified. Full dependency install, CI and browser E2E must pass before a production release.

## 12. Async Persistence and Frame Metrics

`IndexedDbSaveStore` is an alternative to synchronous `LocalSaveStore`. Its own asynchronous API avoids pretending IndexedDB is synchronous. Writes execute a read/check/put sequence in one read-write transaction; success is returned only on transaction completion. Expected revision is optional, but callers that edit an existing save should supply it to detect conflicts. The store rejects schema downgrades; migration is read-only until callers explicitly save the migrated result. Database names isolate games; record keys isolate slots. Cloud synchronization, backups, payload schema validation and real browser acceptance remain future work.

`FrameMetrics` retains a bounded window (default 240 samples) and computes FPS and nearest-rank P95 timings when a snapshot is requested. The Demo records frame delta, simulation wall time and dropped simulation time. These measurements are diagnostic, not a benchmark certification. GPU time, memory pressure, network telemetry and CI regression budgets remain separate capabilities.

## 13. Validation limitations

See `docs/VALIDATION-V1.4.md`. Real SDK types, installation, production build, Vitest execution and E2E are pending. IndexedDB is implemented but has not been exercised against an actual browser database in this environment.
