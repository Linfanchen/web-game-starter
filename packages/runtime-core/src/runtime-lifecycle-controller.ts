import type { RuntimeAdapter } from '@wgs/contracts';

export interface RuntimeLifecycleControllerOptions {
  readonly runtime: RuntimeAdapter;
  readonly host: HTMLElement;
  readonly canvas?: HTMLCanvasElement;
  readonly pauseWhenHidden?: boolean;
  readonly observeResize?: boolean;
  readonly document?: Document;
  readonly window?: Window;
  readonly resizeObserverFactory?: (callback: ResizeObserverCallback) => ResizeObserver;
  readonly onContextLost?: () => void;
  readonly onContextRestored?: () => void;
  readonly onReadyError?: (error: unknown) => void;
}

/**
 * Coordinates browser lifecycle signals without taking ownership of an engine's frame loop.
 * Phaser may own its loop, Pixi may own its ticker, and Three may own RAF; all share this policy.
 */
export class RuntimeLifecycleController {
  private readonly runtime: RuntimeAdapter;
  private readonly host: HTMLElement;
  private readonly documentRef?: Document;
  private readonly windowRef?: Window;
  private canvas?: HTMLCanvasElement;
  private readonly pauseReasons = new Set<string>();
  private resizeObserver?: ResizeObserver;
  private pausedByController = false;
  private destroyed = false;
  private destroyOperation?: Promise<void>;

  private readonly handleVisibility = (): void => {
    if (this.documentRef?.hidden) this.addPauseReason('document-hidden');
    else this.removePauseReason('document-hidden');
  };

  private readonly handleContextLost = (event: Event): void => {
    if (this.destroyed) return;
    event.preventDefault();
    this.addPauseReason('webgl-context-lost');
    this.options.onContextLost?.();
  };

  private readonly handleContextRestored = (): void => {
    if (this.destroyed) return;
    this.removePauseReason('webgl-context-lost');
    this.options.onContextRestored?.();
  };

  constructor(private readonly options: RuntimeLifecycleControllerOptions) {
    this.runtime = options.runtime;
    this.host = options.host;
    this.documentRef = options.document ?? (typeof document !== 'undefined' ? document : undefined);
    this.windowRef = options.window ?? (typeof window !== 'undefined' ? window : undefined);
    try {
      this.attachCanvas(options.canvas ?? options.runtime.canvas);

      if (options.pauseWhenHidden !== false && this.documentRef) {
        this.documentRef.addEventListener('visibilitychange', this.handleVisibility);
        this.handleVisibility();
      }

      if (options.runtime.ready) {
        void options.runtime.ready
          .then(() => {
            if (this.destroyed) return;
            this.attachCanvas(options.canvas ?? options.runtime.canvas);
            this.syncPauseState();
            this.resizeNow();
          })
          .catch((error: unknown) => {
            if (this.destroyed) return;
            if (options.onReadyError) options.onReadyError(error);
            else console.error('[WGS] Runtime readiness failed.', error);
          });
      }

      if (options.observeResize !== false) this.observeHostSize();
      this.resizeNow();
    } catch (error) {
      // A failed constructor never transfers runtime ownership to this controller.
      this.destroyed = true;
      const errors = this.detachBindings();
      if (this.pausedByController && this.runtime.state === 'paused') {
        try {
          this.runtime.resume();
        } catch (resumeError) {
          errors.push(resumeError);
        }
      }
      this.pausedByController = false;
      if (errors.length)
        throw new AggregateError(
          [error, ...errors],
          'Runtime lifecycle initialization and rollback failed.',
        );
      throw error;
    }
  }

  get isDestroyed(): boolean {
    return this.destroyed;
  }

  get pauseReasonsSnapshot(): readonly string[] {
    return [...this.pauseReasons];
  }

  /** Adds a user-controlled pause reason. Other reasons (e.g. hidden tab) remain independent. */
  pause(): void {
    this.assertActive();
    this.addPauseReason('manual');
  }

  /** Removes only the user-controlled pause reason. */
  resume(): void {
    this.assertActive();
    this.removePauseReason('manual');
  }

  resizeNow(): void {
    if (this.destroyed || this.runtime.state === 'starting' || !this.runtime.resize) return;
    const width = Math.floor(this.host.clientWidth);
    const height = Math.floor(this.host.clientHeight);
    if (width > 0 && height > 0) this.runtime.resize(width, height);
  }

  /** Close immediately; all callers share completion or failure of the same cleanup. */
  destroy(): Promise<void> {
    if (this.destroyOperation) return this.destroyOperation;
    this.destroyed = true;
    // Publish before invoking external hooks, which may reenter destroy().
    this.destroyOperation = Promise.resolve().then(() => this.performDestroy());
    return this.destroyOperation;
  }

  private async performDestroy(): Promise<void> {
    const errors = this.detachBindings();
    try {
      await this.runtime.destroy();
    } catch (error) {
      errors.push(error);
    }
    if (errors.length) throw new AggregateError(errors, 'Runtime lifecycle destruction failed.');
  }

  private detachBindings(): unknown[] {
    const errors: unknown[] = [];
    const observer = this.resizeObserver;
    const canvas = this.canvas;
    this.resizeObserver = undefined;
    this.canvas = undefined;
    const release = (cleanup: () => void): void => {
      try {
        cleanup();
      } catch (error) {
        errors.push(error);
      }
    };
    release(() => observer?.disconnect());
    release(() => this.windowRef?.removeEventListener('resize', this.resizeNowBound));
    release(() => this.documentRef?.removeEventListener('visibilitychange', this.handleVisibility));
    release(() => canvas?.removeEventListener('webglcontextlost', this.handleContextLost));
    release(() => canvas?.removeEventListener('webglcontextrestored', this.handleContextRestored));
    this.pauseReasons.clear();
    return errors;
  }

  private attachCanvas(canvas?: HTMLCanvasElement): void {
    if (canvas === this.canvas) return;
    this.canvas?.removeEventListener('webglcontextlost', this.handleContextLost);
    this.canvas?.removeEventListener('webglcontextrestored', this.handleContextRestored);
    this.canvas = canvas;
    this.canvas?.addEventListener('webglcontextlost', this.handleContextLost);
    this.canvas?.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private readonly resizeNowBound = (): void => this.resizeNow();

  private observeHostSize(): void {
    const factory =
      this.options.resizeObserverFactory ??
      (typeof ResizeObserver !== 'undefined'
        ? (callback: ResizeObserverCallback) => new ResizeObserver(callback)
        : undefined);
    if (factory) {
      this.resizeObserver = factory(() => this.resizeNow());
      this.resizeObserver.observe(this.host);
    } else {
      this.windowRef?.addEventListener('resize', this.resizeNowBound);
    }
  }

  private addPauseReason(reason: string): void {
    if (this.destroyed || this.pauseReasons.has(reason)) return;
    this.pauseReasons.add(reason);
    this.syncPauseState();
  }

  private removePauseReason(reason: string): void {
    if (this.destroyed || !this.pauseReasons.delete(reason)) return;
    this.syncPauseState();
  }

  private syncPauseState(): void {
    if (this.pauseReasons.size > 0) {
      if (this.runtime.state === 'running') {
        this.runtime.pause();
        this.pausedByController = true;
      }
      return;
    }
    if (this.pausedByController && this.runtime.state === 'paused') {
      this.runtime.resume();
      this.pausedByController = false;
    }
  }

  private assertActive(): void {
    if (this.destroyed) throw new Error('RuntimeLifecycleController has been destroyed.');
  }
}
