import type { PhysicsPort } from '@wgs/contracts';

export interface RapierAdapterOptions {
  readonly gravity?: { x: number; y: number; z: number };
}

interface RapierWorldLike {
  timestep: number;
  step(): void;
  free(): void;
}

interface RapierModuleLike {
  init(): Promise<void> | void;
  World: new (gravity: { x: number; y: number; z: number }) => RapierWorldLike;
}

/** Creates a Rapier world lazily. Rendering engines do not own this world. */
export async function createRapierPhysics(options: RapierAdapterOptions = {}) {
  const rapierNamespace: unknown = await import('@dimforge/rapier3d-compat');
  const namespaceWithDefault = rapierNamespace as { default?: RapierModuleLike };
  const RAPIER = namespaceWithDefault.default ?? (rapierNamespace as RapierModuleLike);
  await RAPIER.init();
  const world = new RAPIER.World(options.gravity ?? { x: 0, y: -9.81, z: 0 });

  let disposed = false;
  const adapter: PhysicsPort & { readonly world: RapierWorldLike } = {
    world,
    step(deltaSeconds) {
      if (disposed) throw new Error('Rapier physics adapter has been disposed.');
      if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) {
        throw new Error('Physics delta must be a finite number greater than zero.');
      }
      world.timestep = deltaSeconds;
      world.step();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      world.free();
    },
  };
  return adapter;
}
