import { describe, expect, it } from 'vitest';
import type { AssetDescriptor } from '@wgs/contracts';
import { PhaserAssetLoader, type PhaserAssetSceneLike } from './phaser-asset-loader.js';

type LoaderListener = (() => void) | ((file: { readonly key: string }) => void);

class FakeLoader {
  private readonly listeners = new Map<string, Set<LoaderListener>>();
  private queued?: {
    key: string;
    type: string;
    source: string;
    metadata?: Record<string, unknown>;
  };
  private loading = false;
  failKey?: string;
  onStart?: (file: NonNullable<FakeLoader['queued']>) => void;

  isLoading(): boolean {
    return this.loading;
  }
  once(event: string, listener: () => void): this {
    return this.on(event, listener);
  }
  on(event: string, listener: LoaderListener): this {
    const listeners = this.listeners.get(event) ?? new Set<LoaderListener>();
    listeners.add(listener);
    this.listeners.set(event, listeners);
    return this;
  }
  off(event: string, listener: LoaderListener): this {
    this.listeners.get(event)?.delete(listener);
    return this;
  }
  image(key: string, source: string): unknown {
    this.queued = { key, source, type: 'image' };
    return this;
  }
  audio(key: string, source: string): unknown {
    this.queued = { key, source, type: 'audio' };
    return this;
  }
  json(key: string, source: string): unknown {
    this.queued = { key, source, type: 'json' };
    return this;
  }
  text(key: string, source: string): unknown {
    this.queued = { key, source, type: 'text' };
    return this;
  }
  spritesheet(
    key: string,
    source: string,
    metadata: { frameWidth: number; frameHeight: number },
  ): unknown {
    this.queued = { key, source, type: 'spritesheet', metadata };
    return this;
  }
  atlas(key: string, textureURL: string, source: string): unknown {
    this.queued = { key, source, type: 'atlas', metadata: { textureURL } };
    return this;
  }
  start(): unknown {
    if (this.loading) throw new Error('already loading');
    this.loading = true;
    const file = this.queued!;
    queueMicrotask(() => {
      this.loading = false;
      if (file.key === this.failKey) this.emit('loaderror', { key: file.key });
      else {
        this.onStart?.(file);
        this.emit('complete');
      }
    });
    return this;
  }
  private emit(event: string, file?: { key: string }): void {
    for (const listener of [...(this.listeners.get(event) ?? [])]) {
      if (file) (listener as (value: { key: string }) => void)(file);
      else (listener as () => void)();
    }
  }
}

function createFakeScene(): { scene: PhaserAssetSceneLike; loader: FakeLoader } {
  const loader = new FakeLoader();
  const textures = new Map<string, unknown>();
  const audio = new Map<string, unknown>();
  const json = new Map<string, unknown>();
  const text = new Map<string, unknown>();
  loader.onStart = (file) => {
    if (file.type === 'image' || file.type === 'spritesheet' || file.type === 'atlas')
      textures.set(file.key, { key: file.key });
    if (file.type === 'audio') audio.set(file.key, { key: file.key });
    if (file.type === 'json') json.set(file.key, { key: file.key });
    if (file.type === 'text') text.set(file.key, `asset:${file.key}`);
  };
  return {
    loader,
    scene: {
      load: loader,
      textures: {
        exists: (key) => textures.has(key),
        get: (key) => textures.get(key),
        remove: (key) => {
          textures.delete(key);
        },
      },
      cache: {
        audio: {
          exists: (key) => audio.has(key),
          get: (key) => audio.get(key),
          remove: (key) => {
            audio.delete(key);
          },
        },
        json: {
          exists: (key) => json.has(key),
          get: (key) => json.get(key),
          remove: (key) => {
            json.delete(key);
          },
        },
        text: {
          exists: (key) => text.has(key),
          get: (key) => text.get(key),
          remove: (key) => {
            text.delete(key);
          },
        },
      },
    },
  };
}

describe('PhaserAssetLoader', () => {
  it('loads an image into the texture cache and removes it on unload', async () => {
    const { scene } = createFakeScene();
    const loader = new PhaserAssetLoader(scene);
    const asset: AssetDescriptor = { id: 'hero', type: 'image', source: '/hero.png' };
    const texture = await loader.load(asset);
    expect(texture).toEqual({ key: 'hero' });
    await loader.unload(asset, texture);
    expect(scene.textures.exists('hero')).toBe(false);
    await loader.dispose();
  });

  it('serializes its own load requests and rejects failed files', async () => {
    const { scene, loader: fakeLoader } = createFakeScene();
    const loader = new PhaserAssetLoader(scene);
    fakeLoader.failKey = 'broken';
    const first = loader.load({ id: 'first', type: 'image', source: '/first.png' });
    const second = loader.load({ id: 'broken', type: 'image', source: '/broken.png' });
    await expect(first).resolves.toEqual({ key: 'first' });
    await expect(second).rejects.toThrow('Failed to load Phaser asset');
    await loader.dispose();
  });

  it('validates spritesheet metadata before starting the loader', async () => {
    const { scene, loader: fakeLoader } = createFakeScene();
    const loader = new PhaserAssetLoader(scene);
    await expect(
      loader.load({ id: 'bad-sheet', type: 'spritesheet', source: '/sheet.png' }),
    ).rejects.toThrow('frameWidth');
    expect(fakeLoader.isLoading()).toBe(false);
    await loader.dispose();
  });
});
