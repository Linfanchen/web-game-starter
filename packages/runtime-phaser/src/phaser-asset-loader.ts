import type { AssetDescriptor, AssetLoaderPort } from '@wgs/contracts';

interface PhaserLoaderLike {
  isLoading(): boolean;
  once(event: string, listener: () => void): this;
  on(event: string, listener: (() => void) | ((file: { readonly key: string }) => void)): this;
  off(event: string, listener: (() => void) | ((file: { readonly key: string }) => void)): this;
  image(key: string, url: string): unknown;
  audio(key: string, url: string): unknown;
  json(key: string, url: string): unknown;
  text(key: string, url: string): unknown;
  spritesheet(
    key: string,
    url: string,
    config: { frameWidth: number; frameHeight: number; margin?: number; spacing?: number },
  ): unknown;
  atlas(key: string, textureUrl: string, atlasUrl: string): unknown;
  start(): unknown;
}

interface PhaserCacheLike {
  readonly audio: {
    exists(key: string): boolean;
    get(key: string): unknown;
    remove(key: string): void;
  };
  readonly json: {
    exists(key: string): boolean;
    get(key: string): unknown;
    remove(key: string): void;
  };
  readonly text: {
    exists(key: string): boolean;
    get(key: string): unknown;
    remove(key: string): void;
  };
}

export interface PhaserAssetSceneLike {
  readonly load: PhaserLoaderLike;
  readonly textures: {
    exists(key: string): boolean;
    get(key: string): unknown;
    remove(key: string): void;
  };
  readonly cache: PhaserCacheLike;
}

/**
 * Phaser Loader adapter for one Scene. Loads are serialized because Phaser's Scene Loader is a shared queue.
 * Reserve this Scene Loader for this adapter while bundle loading is in progress.
 */
export class PhaserAssetLoader implements AssetLoaderPort<unknown> {
  private queue: Promise<void> = Promise.resolve();
  private disposed = false;

  constructor(private readonly scene: PhaserAssetSceneLike) {}

  load(asset: AssetDescriptor): Promise<unknown> {
    if (this.disposed) return Promise.reject(new Error('PhaserAssetLoader has been disposed.'));
    const operation = this.queue.then(() => this.loadOne(asset));
    this.queue = operation.then(
      () => undefined,
      () => undefined,
    );
    return operation;
  }

  async unload(asset: AssetDescriptor, _loadedAsset: unknown): Promise<void> {
    void _loadedAsset;
    const key = asset.id;
    switch (asset.type) {
      case 'image':
      case 'spritesheet':
      case 'atlas':
        this.scene.textures.remove(key);
        break;
      case 'audio':
        this.scene.cache.audio.remove(key);
        break;
      case 'json':
        this.scene.cache.json.remove(key);
        break;
      case 'text':
        this.scene.cache.text.remove(key);
        break;
      default:
        throw new Error(`Unsupported Phaser asset type "${asset.type}".`);
    }
  }

  async dispose(): Promise<void> {
    this.disposed = true;
    await this.queue;
  }

  private loadOne(asset: AssetDescriptor): Promise<unknown> {
    if (this.disposed) throw new Error('PhaserAssetLoader has been disposed.');
    if (this.scene.load.isLoading())
      throw new Error(
        'The Scene Loader is already active; PhaserAssetLoader requires exclusive loader ownership.',
      );
    if (this.hasExistingCacheEntry(asset))
      throw new Error(
        `Phaser cache key "${asset.id}" already exists; AssetManager requires exclusive ownership of loaded keys.`,
      );

    return new Promise((resolve, reject) => {
      const loader = this.scene.load;
      const cleanup = (): void => {
        loader.off('complete', onComplete);
        loader.off('loaderror', onFileError);
      };
      const onComplete = (): void => {
        cleanup();
        try {
          resolve(this.getLoadedAsset(asset));
        } catch (error) {
          reject(error);
        }
      };
      const onFileError = (file: { readonly key: string }): void => {
        if (file.key !== asset.id) return;
        cleanup();
        reject(new Error(`Failed to load Phaser asset "${asset.id}" from "${asset.source}".`));
      };

      loader.once('complete', onComplete);
      loader.on('loaderror', onFileError);
      try {
        const metadata = asset.metadata ?? {};
        switch (asset.type) {
          case 'image':
            loader.image(asset.id, asset.source);
            break;
          case 'audio':
            loader.audio(asset.id, asset.source);
            break;
          case 'json':
            loader.json(asset.id, asset.source);
            break;
          case 'text':
            loader.text(asset.id, asset.source);
            break;
          case 'spritesheet': {
            const frameWidth = Number(metadata.frameWidth);
            const frameHeight = Number(metadata.frameHeight);
            if (
              !Number.isFinite(frameWidth) ||
              !Number.isFinite(frameHeight) ||
              frameWidth <= 0 ||
              frameHeight <= 0
            ) {
              cleanup();
              reject(
                new Error(
                  `Spritesheet "${asset.id}" requires positive metadata.frameWidth and metadata.frameHeight.`,
                ),
              );
              return;
            }
            loader.spritesheet(asset.id, asset.source, {
              frameWidth,
              frameHeight,
              margin: Number(metadata.margin ?? 0),
              spacing: Number(metadata.spacing ?? 0),
            });
            break;
          }
          case 'atlas': {
            const textureUrl = metadata.textureURL;
            if (typeof textureUrl !== 'string' || !textureUrl) {
              cleanup();
              reject(new Error(`Atlas "${asset.id}" requires metadata.textureURL.`));
              return;
            }
            loader.atlas(asset.id, textureUrl, asset.source);
            break;
          }
          default:
            cleanup();
            reject(new Error(`Unsupported Phaser asset type "${asset.type}".`));
            return;
        }
        loader.start();
      } catch (error) {
        cleanup();
        reject(error);
      }
    });
  }

  private hasExistingCacheEntry(asset: AssetDescriptor): boolean {
    switch (asset.type) {
      case 'image':
      case 'spritesheet':
      case 'atlas':
        return this.scene.textures.exists(asset.id);
      case 'audio':
        return this.scene.cache.audio.exists(asset.id);
      case 'json':
        return this.scene.cache.json.exists(asset.id);
      case 'text':
        return this.scene.cache.text.exists(asset.id);
      default:
        return false;
    }
  }

  private getLoadedAsset(asset: AssetDescriptor): unknown {
    switch (asset.type) {
      case 'image':
      case 'spritesheet':
      case 'atlas':
        if (!this.scene.textures.exists(asset.id))
          throw new Error(`Phaser texture cache does not contain "${asset.id}" after load.`);
        return this.scene.textures.get(asset.id);
      case 'audio':
        if (!this.scene.cache.audio.exists(asset.id))
          throw new Error(`Phaser audio cache does not contain "${asset.id}" after load.`);
        return this.scene.cache.audio.get(asset.id);
      case 'json':
        if (!this.scene.cache.json.exists(asset.id))
          throw new Error(`Phaser JSON cache does not contain "${asset.id}" after load.`);
        return this.scene.cache.json.get(asset.id);
      case 'text':
        if (!this.scene.cache.text.exists(asset.id))
          throw new Error(`Phaser text cache does not contain "${asset.id}" after load.`);
        return this.scene.cache.text.get(asset.id);
      default:
        throw new Error(`Unsupported Phaser asset type "${asset.type}".`);
    }
  }
}
