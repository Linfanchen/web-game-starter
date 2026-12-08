# Web Game Starter

**Web Game Starter** is a modular, engine-agnostic TypeScript engineering foundation for building browser games. It provides reusable infrastructure and engineering conventions so each game can focus on its own rules, levels, content, presentation and commercial features.

> Current source baseline: **V1.5.0 — Scalable Game Systems**. This is a starter framework and reference implementation, not a replacement for Phaser/Pixi/Three and not a production certification. See the implementation status and IDE backlog before adopting it for a commercial game.

## 1. Core Principles

1. **Small core, optional capabilities** — ECS, pooling, spatial indexing, replay, physics and networking are opt-in.
2. **Dependency inversion** — Domain does not import engine SDKs, browser globals or storage implementations.
3. **Composition root** — every game explicitly selects and assembles its runtime and capabilities.
4. **Engine ownership** — Phaser owns its Game Loop, Pixi owns its Ticker, Three owns its animation loop; adapters coordinate lifecycle without replacing engine internals.
5. **Explicit resource ownership** — assets, audio voices, scenes and pooled objects have clear acquire/release semantics.
6. **Tick-based simulation** — fixed-step simulation is the foundation for stable gameplay and replay, not a guarantee of cross-device deterministic physics.
7. **Honest verification** — source presence, type-check, unit tests, production build and browser E2E are reported separately.

## 2. Technology Stack

| Area | Default | Optional |
|---|---|---|
| Language | TypeScript strict | Rust/WASM only after profiling |
| Monorepo | pnpm workspace | — |
| Build | Vite | — |
| 2D Runtime | Phaser | PixiJS |
| 3D Runtime | — | Three.js |
| Physics | — | Rapier |
| Multiplayer client | — | Colyseus |
| Unit tests | Vitest | property/performance tests later |
| Browser tests | Playwright | more browser engines later |

## 3. Environment & Run

- Node.js `>=20.19.0` (Node 22 recommended)
- pnpm `10.12.1`

```bash
corepack enable
corepack prepare pnpm@10.12.1 --activate
pnpm install
pnpm dev
```

Open `http://localhost:5173` for the Gem Runner Phaser demo.

## 4. Common Commands

```bash
pnpm dev                    # run Phaser demo
pnpm build                  # production build
pnpm preview                # preview production build
pnpm test                   # all Vitest unit tests
pnpm typecheck              # workspace TypeScript checks
pnpm check:architecture     # dependency boundary and optional dependency checks
pnpm lint                   # ESLint
pnpm format                 # Prettier write
pnpm format:check           # Prettier check
pnpm quality                # typecheck + architecture + lint + tests + build
pnpm verify                 # quality alias
pnpm verify:full            # verify + Playwright E2E

pnpm exec playwright install chromium
pnpm e2e

pnpm wgs doctor
pnpm wgs profiles
pnpm wgs create my-puzzle --profile 2d-phaser-local
```

The CLI currently scaffolds the Phaser local 2D profile only. Pixi/Three lifecycle adapters exist, but full Pixi/Three composition templates are not yet included.

## 5. Repository Structure

```text
web-game-starter/
├── apps/demo/                    # Gem Runner + Composition Root
│   └── src/game/
│       ├── application/           # game use cases
│       ├── domain/                # engine-independent rules
│       └── scenes/                # Phaser presentation
├── packages/
│   ├── contracts/                # stable ports and contracts
│   ├── kernel/                   # module host, services, event/command bus
│   ├── simulation/               # fixed-step loop, scheduler, seeded random
│   ├── state/                    # generic state machine
│   ├── runtime-core/             # browser lifecycle coordination
│   ├── runtime-phaser/           # Phaser runtime, asset and audio adapters
│   ├── scenes/                   # logical scene flow manager
│   ├── input/                    # action input state
│   ├── input-browser/             # keyboard, pointer, touch, gamepad
│   ├── audio/                    # audio policy manager
│   ├── audio-web/                # WebAudio backend
│   ├── assets/                   # asset manager and leases
│   ├── content/                  # game/asset schemas
│   ├── persistence/              # local and IndexedDB saves
│   ├── ecs/                      # optional entity/component world + systems
│   ├── object-pool/              # optional generic object pool
│   ├── spatial/                  # optional 2D spatial hash
│   ├── replay/                   # optional tick-based command replay
│   └── testkit/                  # test doubles
├── optional-adapters/
│   ├── runtime-pixi/
│   ├── runtime-three/
│   ├── physics-rapier/
│   └── adapter-colyseus/
├── tools/cli/                    # wgs CLI
├── docs/
│   ├── product/                  # product specification
│   ├── architecture/             # versioned technical specs
│   ├── implementation/           # implementation status and IDE backlog
│   ├── acceptance/               # acceptance matrix
│   └── adr/                      # architecture decision records
├── e2e/
└── .github/workflows/ci.yml
```

## 6. Package Selection Guide

| If the game needs... | Use | Do not use it for... |
|---|---|---|
| Many entities with component-based updates | `@wgs/ecs` | every small board/card game by default |
| Reuse high-churn objects | `@wgs/object-pool` | objects without measured allocation pressure |
| Nearby 2D candidate lookup | `@wgs/spatial` | collision response or pathfinding |
| Record semantic actions and replay ticks | `@wgs/replay` | raw DOM event recording or competitive anti-cheat |
| Physics simulation | Rapier adapter | renderer responsibilities |
| Multiplayer rooms | Colyseus adapter | authoritative server implementation (not included) |

## 7. Documentation

### Product and technical specifications

- [Product Specification V1.5.0](docs/product/WEB-GAME-STARTER-PRODUCT-SPEC-V1.5.0.md)
- [Architecture & Technical Design V1.5.0](docs/architecture/Web-Game-Starter-Architecture-V1.5.0.md)
- [V1.4.0 Architecture](docs/architecture/Web-Game-Starter-Architecture-V1.4.0.md)
- [V1.3.1 Architecture](docs/architecture/Web-Game-Starter-Architecture-V1.3.1.md)
- [V1.3 Architecture](docs/architecture/Web-Game-Starter-Architecture-V1.3.md)
- [Original V1.2.1 Architecture](docs/architecture/Web-Game-Starter-Architecture-V1.2.1.md)

### Engineering handoff

- [Implementation Status V1.5.0](docs/implementation/IMPLEMENTATION-STATUS-V1.5.0.md)
- [IDE Implementation Backlog V1.5.0](docs/implementation/IDE-IMPLEMENTATION-BACKLOG-V1.5.0.md)
- [New Game Implementation Guide](docs/implementation/NEW-GAME-IMPLEMENTATION-GUIDE-V1.5.0.md)
- [V1.5 Acceptance Matrix](docs/acceptance/V1.5-ACCEPTANCE-MATRIX.md)
- [Validation Report V1.5.0](docs/VALIDATION-V1.5.0.md)
- [Validation V1.4.0](docs/VALIDATION-V1.4.md)
- [Architecture Decision Records](docs/adr/)

## 8. Current V1.5 Boundaries

Implemented source-level capabilities:

- generation-safe entity/component World and deterministic system ordering;
- generic object pool with explicit reset/disposal ownership;
- uniform 2D spatial hash with exact AABB/radius filtering;
- semantic tick command log, end-of-tick snapshots and replay driver;
- prior V1.4 runtime, browser input, audio, logical scenes, asset and persistence foundations.

Not included yet:

- archetype/chunk ECS and deferred structural command buffer;
- tick input queue integrating browser events with zero/multiple fixed steps;
- automatic replay integration, state hashes, replay persistence and format migration;
- Phaser GameObject pool and ECS-to-renderer binding;
- collision response, navmesh, 3D spatial indexing;
- full content build pipeline and CDN publisher;
- complete Pixi/Three CLI templates;
- puzzle and tower-defense vertical slices;
- real registry install, generated lockfile, full Vitest run, production build and browser E2E for this V1.5 package.

See the [IDE Backlog](docs/implementation/IDE-IMPLEMENTATION-BACKLOG-V1.5.0.md) for exact tasks and acceptance criteria.

## 9. GitHub Push

After local install and verification:

```bash
git status
git add .
git commit -m "feat: add scalable game systems v1.5.0"
git push origin main
```

If this is an existing repository, do not run `git init` again. Review `git status` and your branch/remote first.

## 10. License

No license has been selected in this starter. Choose a license before making the repository public or accepting external contributions.
