import Phaser from 'phaser';
import type { RuntimeAdapter, RuntimeState } from '@wgs/contracts';

export interface PhaserRuntimeOptions {
  readonly parent: HTMLElement;
  readonly width: number;
  readonly height: number;
  readonly backgroundColor?: string;
  readonly scenes: Phaser.Types.Scenes.SceneType[];
}

/** Phaser-specific runtime lifecycle, kept behind the engine-neutral RuntimeAdapter contract. */
export class PhaserRuntimeAdapter implements RuntimeAdapter {
  readonly id = 'phaser';
  readonly game: Phaser.Game;
  readonly ready: Promise<void>;
  private resolveReady!: () => void;
  private currentState: RuntimeState = 'running';

  constructor(options: PhaserRuntimeOptions) {
    if (!Number.isFinite(options.width) || !Number.isFinite(options.height) || options.width <= 0 || options.height <= 0) {
      throw new Error('Runtime width and height must be finite numbers greater than zero.');
    }

    this.game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: options.parent,
      width: options.width,
      height: options.height,
      backgroundColor: options.backgroundColor ?? '#0b1220',
      scene: options.scenes,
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
    this.ready = new Promise<void>((resolve) => { this.resolveReady = resolve; });
    if (this.game.isBooted) this.resolveReady();
    else this.game.events.once(Phaser.Core.Events.READY, this.handleGameReady);
  }

  private readonly handleGameReady = (): void => this.resolveReady();

  get state(): RuntimeState {
    return this.currentState;
  }

  get canvas(): HTMLCanvasElement | undefined {
    return this.game.canvas ?? undefined;
  }

  resize(width: number, height: number): void {
    if (this.currentState === 'destroyed') return;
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

  destroy(): void {
    if (this.currentState === 'destroyed') return;
    this.currentState = 'destroyed';
    this.game.events.off(Phaser.Core.Events.READY, this.handleGameReady);
    this.resolveReady();
    this.game.destroy(true);
  }
}

export function createPhaserRuntime(options: PhaserRuntimeOptions): PhaserRuntimeAdapter {
  return new PhaserRuntimeAdapter(options);
}
