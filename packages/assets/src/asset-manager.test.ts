import { describe, expect, it, vi } from 'vitest';
import { AssetManager } from './asset-manager.js';

const texture = { id: 'ui.atlas', type: 'texture-atlas', source: '/assets/ui.json' } as const;

describe('AssetManager', () => {
  it('deduplicates concurrent loads and unloads after the final lease releases', async () => {
    const load = vi.fn(async () => undefined);
    const unload = vi.fn(async () => undefined);
    const manager = new AssetManager({ load, unload });

    const [first, second] = await Promise.all([manager.acquire(texture), manager.acquire(texture)]);
    expect(load).toHaveBeenCalledTimes(1);
    expect(manager.referenceCount).toBe(2);

    await first.release();
    expect(unload).not.toHaveBeenCalled();
    await second.release();
    expect(unload).toHaveBeenCalledTimes(1);
    expect(manager.loadedAssetCount).toBe(0);
  });

  it('releases already-acquired assets if a bundle load fails', async () => {
    const manager = new AssetManager({
      load: async (asset) => { if (asset.id === 'broken') throw new Error('load failed'); },
      unload: vi.fn(async () => undefined),
    });
    await expect(manager.acquireBundle({
      id: 'level-1',
      assets: [texture, { id: 'broken', type: 'image', source: '/broken.png' }],
    })).rejects.toThrow('load failed');
    expect(manager.referenceCount).toBe(0);
  });



  it('unloads once after concurrent leases are released', async () => {
    const unload = vi.fn(async () => undefined);
    const manager = new AssetManager({ load: async () => undefined, unload });
    const [first, second] = await Promise.all([manager.acquire(texture), manager.acquire(texture)]);
    await Promise.all([first.release(), second.release()]);
    expect(unload).toHaveBeenCalledTimes(1);
  });

  it('shares the in-flight dispose operation', async () => {
    let finishUnload!: () => void;
    const unloadGate = new Promise<void>((resolve) => { finishUnload = resolve; });
    const manager = new AssetManager({ load: async () => undefined, unload: async () => unloadGate });
    await manager.acquire(texture);
    const first = manager.dispose();
    const second = manager.dispose();
    expect(first).toBe(second);
    finishUnload();
    await Promise.all([first, second]);
  });

  it('rejects reuse of an asset id with a different descriptor', async () => {
    const manager = new AssetManager({ load: async () => undefined, unload: async () => undefined });
    const lease = await manager.acquire(texture);
    await expect(manager.acquire({ ...texture, source: '/other.json' })).rejects.toThrow('different descriptor');
    await lease.release();
  });



  it('rejects an in-flight acquisition when disposal begins and unloads the loaded asset', async () => {
    let finishLoad!: () => void;
    const loadGate = new Promise<void>((resolve) => { finishLoad = resolve; });
    const unload = vi.fn(async () => undefined);
    const manager = new AssetManager({ load: async () => loadGate, unload });
    const acquisition = manager.acquire(texture);
    const disposal = manager.dispose();
    finishLoad();
    await expect(acquisition).rejects.toThrow('disposed while an asset was loading');
    await disposal;
    expect(unload).toHaveBeenCalledTimes(1);
  });

  it('is idempotently disposable and rejects new acquisitions after disposal', async () => {
    const unload = vi.fn(async () => undefined);
    const manager = new AssetManager({ load: async () => undefined, unload });
    await manager.acquire(texture);
    await manager.dispose();
    await manager.dispose();
    expect(unload).toHaveBeenCalledTimes(1);
    await expect(manager.acquire(texture)).rejects.toThrow('disposed');
  });
});

it('exposes the loaded resource through a typed lease and passes it to unload', async () => {
  const resource = { textureKey: 'ui-atlas' };
  const unloaded: unknown[] = [];
  const manager = new AssetManager<typeof resource>({
    load: async () => resource,
    unload: async (_asset, loaded) => { unloaded.push(loaded); },
  });

  const lease = await manager.acquire(texture);
  expect(lease.value).toBe(resource);
  await lease.release();
  expect(unloaded).toEqual([resource]);
});

it('exposes bundle resources by asset id and prevents access after release', async () => {
  const manager = new AssetManager<{ id: string }>({
    load: async (asset) => ({ id: asset.id }),
    unload: async () => undefined,
  });
  const bundle = await manager.acquireBundle({ id: 'level-1', assets: [texture] });

  expect(bundle.get('ui.atlas')).toEqual({ id: 'ui.atlas' });
  expect(() => bundle.get('missing')).toThrow('not part of bundle');
  await bundle.release();
  expect(() => bundle.get('ui.atlas')).toThrow('already been released');
});


it('loads bundle assets concurrently and rolls back all successful acquisitions on failure', async () => {
  let loadCount = 0;
  let markBothStarted!: () => void;
  const bothStarted = new Promise<void>((resolve) => { markBothStarted = resolve; });
  let releaseLoads!: () => void;
  const gate = new Promise<void>((resolve) => { releaseLoads = resolve; });
  const unloaded: string[] = [];
  const manager = new AssetManager<{ id: string }>({
    load: async (asset) => {
      loadCount += 1;
      if (loadCount === 2) markBothStarted();
      await gate;
      if (asset.id === 'broken') throw new Error('broken asset');
      return { id: asset.id };
    },
    unload: async (_asset, loaded) => { unloaded.push(loaded.id); },
  });

  const acquisition = manager.acquireBundle({
    id: 'parallel-level',
    assets: [texture, { id: 'broken', type: 'image', source: '/broken.png' }],
  });
  await bothStarted;
  expect(loadCount).toBe(2);
  releaseLoads();
  await expect(acquisition).rejects.toThrow('broken asset');
  expect(unloaded).toEqual(['ui.atlas']);
  expect(manager.referenceCount).toBe(0);
});
