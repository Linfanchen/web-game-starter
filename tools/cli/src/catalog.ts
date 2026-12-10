export const templates = [
  {
    id: 'phaser',
    source: 'demo',
    profile: '2d-phaser-local',
    description:
      'Small Phaser reference game; explicit runtime, input, audio and storage composition.',
    brand: 'Gem Runner',
  },
  {
    id: 'rules',
    source: 'puzzle',
    profile: 'dom-local',
    description:
      'Lightweight DOM puzzle; domain rules, typed commands, undo, save migration and replay. No ECS or renderer SDK.',
    brand: 'Mosaic',
  },
  {
    id: 'fixed-step',
    source: 'tower-defense',
    profile: '2d-phaser-local',
    description:
      'Phaser tower defense; fixed ticks, ECS, pools, spatial queries and wave snapshot replay.',
    brand: 'Waypoint',
  },
] as const;

export const profiles = [
  {
    id: 'dom-local',
    status: 'scaffoldable',
    description: 'DOM rules template; no rendering engine required.',
  },
  {
    id: '2d-phaser-local',
    status: 'scaffoldable',
    description: 'Phaser reference or fixed-step template.',
  },
  {
    id: '2d-pixi-local',
    status: 'adapter-only',
    description: 'Pixi adapter only; no composition template.',
  },
  {
    id: '3d-three-local',
    status: 'adapter-only',
    description: 'Three adapter only; no composition template.',
  },
  { id: '3d-three-physics', status: 'adapter-only', description: 'Three/Rapier adapters only.' },
  {
    id: '2d-phaser-online',
    status: 'adapter-only',
    description: 'Colyseus client adapter; server and app template remain separate.',
  },
  { id: 'headless-simulation', status: 'planned', description: 'No headless app template yet.' },
] as const;
