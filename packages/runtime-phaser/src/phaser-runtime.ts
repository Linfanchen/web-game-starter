import Phaser from 'phaser';
import type { RuntimeAdapter, RuntimeState } from '@wgs/contracts';

export interface PhaserRuntimeOptions {
  readonly parent: HTMLElement;
  readonly width: number;
  readonly height: number;
  readonly backgroundColor?: string;
  readonly scenes: Phaser.Types.Scenes.SceneType[];
  readonly signal?: AbortSignal;
}

// The default textures finish in an image callback. Keep errors from initial scene
// creation on the same startup promise as the rest of Phaser's initialization.
const phaserTexturesReady = (Phaser.Game.prototype as Phaser.Game & { texturesReady(): void })
  .texturesReady;

class BootTrackedGame extends Phaser.Game {
  declare isRunning: boolean;
  onStartupError?: (error: unknown) => void;
  private browserEvents?: AbortController;

  protected override boot(): void {
    try {
      super.boot();
    } catch (error) {
      if (!this.onStartupError) throw error;
      this.onStartupError(error);
    }
  }

  texturesReady(): void {
    try {
      phaserTexturesReady.call(this);
    } catch (error) {
      if (!this.onStartupError) throw error;
      this.onStartupError(error);
    }
  }

  protected override start(): void {
    this.isRunning = true;
    this.config.postBoot(this);
    this.loop.start(this.step.bind(this));

    // Phaser 3.90's default visibility handler installs a document listener and
    // overwrites the window focus handlers without unregistering them on destroy.
    const browserEvents = new AbortController();
    this.browserEvents = browserEvents;
    const { signal } = browserEvents;
    const { HIDDEN, VISIBLE, BLUR, FOCUS } = Phaser.Core.Events;
    this.events.on(HIDDEN, this.onHidden, this);
    this.events.on(VISIBLE, this.onVisible, this);
    this.events.on(BLUR, this.onBlur, this);
    this.events.on(FOCUS, this.onFocus, this);
    document.addEventListener(
      'visibilitychange',
      () => this.events.emit(document.hidden ? HIDDEN : VISIBLE),
      { signal },
    );
    window.addEventListener('blur', () => this.events.emit(BLUR), { signal });
    window.addEventListener('focus', () => this.events.emit(FOCUS), { signal });
    if (this.config.autoFocus) window.focus();
  }

  shutdown(): void {
    this.browserEvents?.abort();
    this.destroy(true);
    // The pending-destroy branch runs before any update, even with a sleeping loop.
    this.step(0, 0);
    this.isRunning = false;
  }
}

/** Phaser-specific runtime lifecycle, kept behind the engine-neutral RuntimeAdapter contract. */
export class PhaserRuntimeAdapter implements RuntimeAdapter {
  readonly id = 'phaser';
  readonly ready: Promise<void>;
  private readonly engine: BootTrackedGame;
  private readonly startup: Promise<void>;
  private rejectReady!: (error: unknown) => void;
  private detachAbort?: () => void;
  private destroyOperation?: Promise<void>;
  private currentState: RuntimeState = 'starting';

  constructor(options: PhaserRuntimeOptions) {
    if (
      !Number.isFinite(options.width) ||
      !Number.isFinite(options.height) ||
      options.width <= 0 ||
      options.height <= 0
    ) {
      throw new Error('Runtime width and height must be finite numbers greater than zero.');
    }

    const signal = options.signal;
    signal?.throwIfAborted();
    let started!: () => void;
    let failStartup!: (error: unknown) => void;
    this.startup = new Promise<void>((resolve, reject) => {
      started = resolve;
      failStartup = reject;
    });
    const scenes = [...options.scenes];
    const game = new BootTrackedGame({
      type: Phaser.AUTO,
      parent: options.parent,
      width: options.width,
      height: options.height,
      backgroundColor: options.backgroundColor ?? '#0b1220',
      callbacks: {
        preBoot: (booting) => {
          booting.events.once(Phaser.Core.Events.SYSTEM_READY, () => {
            if (this.currentState === 'destroyed' || signal?.aborted) return;
            // Phaser creates its internal scene before consuming the pending game scenes.
            scenes.forEach((scene, index) => booting.scene.add('default', scene, index === 0));
          });
        },
        postBoot: () => queueMicrotask(started),
      },
      scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH,
      },
      render: {
        antialias: true,
        pixelArt: false,
        roundPixels: true,
      },
    });
    this.engine = game;
    game.onStartupError = failStartup;
    this.ready = new Promise<void>((resolve, reject) => {
      this.rejectReady = reject;
      void this.startup.then(() => {
        if (this.currentState !== 'starting') return;
        this.detachAbort?.();
        this.detachAbort = undefined;
        this.currentState = 'running';
        resolve();
      }, reject);
    });
    // A caller may destroy before it observes readiness.
    void this.ready.catch(() => undefined);
    if (signal) {
      const abort = () => {
        this.rejectReady(signal.reason);
        void this.destroy().catch(() => undefined);
      };
      this.detachAbort = () => signal.removeEventListener('abort', abort);
      signal.addEventListener('abort', abort, { once: true });
      if (signal.aborted) abort();
    }
  }

  get state(): RuntimeState {
    return this.currentState;
  }

  get game(): Phaser.Game {
    return this.engine;
  }

  get canvas(): HTMLCanvasElement | undefined {
    return this.game.canvas ?? undefined;
  }

  resize(width: number, height: number): void {
    if (this.currentState === 'starting' || this.currentState === 'destroyed') return;
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return;
    this.game.scale.resize(Math.floor(width), Math.floor(height));
  }

  pause(): void {
    if (this.currentState !== 'running') return;
    this.game.loop.sleep();
    this.currentState = 'paused';
  }

  resume(): void {
    if (this.currentState !== 'paused') return;
    this.game.loop.wake();
    this.currentState = 'running';
  }

  destroy(): Promise<void> {
    if (this.destroyOperation) return this.destroyOperation;
    this.currentState = 'destroyed';
    this.detachAbort?.();
    this.detachAbort = undefined;
    this.rejectReady(
      new DOMException('Phaser runtime was destroyed before readiness.', 'AbortError'),
    );
    this.destroyOperation = Promise.resolve().then(async () => {
      // Keep the composition alive until Phaser's scene and texture managers can tear down.
      await this.startup.catch(() => undefined);
      this.engine.shutdown();
    });
    return this.destroyOperation;
  }
}

export function createPhaserRuntime(options: PhaserRuntimeOptions): PhaserRuntimeAdapter {
  return new PhaserRuntimeAdapter(options);
}
