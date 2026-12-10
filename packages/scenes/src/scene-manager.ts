import type { MaybePromise } from '@wgs/contracts';

export interface SceneLifecycleContext<TData = unknown> {
  readonly data: TData;
  readonly signal: AbortSignal;
}

export interface SceneDefinition<TData = unknown> {
  readonly id: string;
  enter(context: SceneLifecycleContext<TData>): MaybePromise<void>;
  exit?(context: SceneLifecycleContext<TData>): MaybePromise<void>;
  suspend?(context: SceneLifecycleContext<TData>): MaybePromise<void>;
  resume?(context: SceneLifecycleContext<TData>): MaybePromise<void>;
}

interface SceneEntry {
  readonly definition: SceneDefinition<unknown>;
  readonly data: unknown;
  readonly controller: AbortController;
}

/**
 * Engine-neutral scene-flow coordinator. It manages logical screen/session lifecycles;
 * Phaser/Pixi/Three still own their own display scene graphs and render objects.
 */
export class SceneManager {
  private readonly definitions = new Map<string, SceneDefinition<unknown>>();
  private stack: SceneEntry[] = [];
  private queue: Promise<void> = Promise.resolve();
  private disposed = false;

  register<TData>(definition: SceneDefinition<TData>): void {
    this.assertActive();
    if (!definition.id.trim()) throw new Error('Scene id cannot be empty.');
    if (this.definitions.has(definition.id))
      throw new Error(`Scene "${definition.id}" is already registered.`);
    this.definitions.set(definition.id, definition as SceneDefinition<unknown>);
  }

  get currentSceneId(): string | null {
    return this.stack.at(-1)?.definition.id ?? null;
  }

  get depth(): number {
    return this.stack.length;
  }

  start<TData = unknown>(sceneId: string, data?: TData): Promise<void> {
    return this.enqueue(async () => {
      this.assertEmpty();
      const entry = this.createEntry(sceneId, data);
      try {
        await entry.definition.enter(this.context(entry));
        this.stack.push(entry);
      } catch (error) {
        entry.controller.abort(error);
        throw error;
      }
    });
  }

  replace<TData = unknown>(sceneId: string, data?: TData): Promise<void> {
    return this.enqueue(async () => {
      this.assertActive();
      await this.replaceInternal(sceneId, data);
    });
  }

  push<TData = unknown>(sceneId: string, data?: TData): Promise<void> {
    return this.enqueue(async () => {
      this.assertActive();
      if (this.stack.some((entry) => entry.definition.id === sceneId)) {
        throw new Error(`Scene "${sceneId}" is already present in the scene stack.`);
      }
      const previous = this.stack.at(-1);
      const next = this.createEntry(sceneId, data);
      let previousSuspended = false;
      try {
        if (previous) {
          await previous.definition.suspend?.(this.context(previous));
          previousSuspended = true;
        }
        await next.definition.enter(this.context(next));
        this.stack.push(next);
      } catch (error) {
        next.controller.abort(error);
        try {
          if (previous && previousSuspended)
            await previous.definition.resume?.(this.context(previous));
        } catch (resumeError) {
          throw new AggregateError(
            [error, resumeError],
            `Scene push for "${sceneId}" failed and previous scene could not resume.`,
          );
        }
        throw error;
      }
    });
  }

  pop(): Promise<void> {
    return this.enqueue(async () => {
      this.assertActive();
      if (this.stack.length === 0) throw new Error('Cannot pop an empty scene stack.');
      const current = this.stack.pop()!;
      try {
        await this.exitEntry(current);
        const previous = this.stack.at(-1);
        if (previous) await previous.definition.resume?.(this.context(previous));
      } catch (error) {
        const restored = this.createEntry(current.definition.id, current.data);
        try {
          await restored.definition.enter(this.context(restored));
          this.stack.push(restored);
        } catch (restoreError) {
          throw new AggregateError(
            [error, restoreError],
            'Scene pop failed and current scene could not be restored.',
          );
        }
        throw error;
      }
    });
  }

  restart<TData = unknown>(data?: TData): Promise<void> {
    return this.enqueue(async () => {
      this.assertActive();
      const current = this.stack.at(-1);
      if (!current) throw new Error('Cannot restart when no scene is active.');
      await this.replaceInternal(current.definition.id, data === undefined ? current.data : data);
    });
  }

  shutdown(): Promise<void> {
    return this.enqueue(async () => {
      if (this.disposed) return;
      const errors: unknown[] = [];
      for (const entry of [...this.stack].reverse()) {
        try {
          await this.exitEntry(entry);
        } catch (error) {
          errors.push(error);
        }
      }
      this.stack = [];
      this.disposed = true;
      if (errors.length) throw new AggregateError(errors, 'One or more scenes failed to exit.');
    });
  }

  private async replaceInternal(sceneId: string, data: unknown): Promise<void> {
    const next = this.createEntry(sceneId, data);
    const previous = this.stack.pop();
    try {
      if (previous) await this.exitEntry(previous);
      await next.definition.enter(this.context(next));
      this.stack.push(next);
    } catch (error) {
      next.controller.abort(error);
      if (previous) {
        const restored = this.createEntry(previous.definition.id, previous.data);
        try {
          await restored.definition.enter(this.context(restored));
          this.stack.push(restored);
        } catch (restoreError) {
          throw new AggregateError(
            [error, restoreError],
            `Scene transition to "${sceneId}" failed and previous scene could not be restored.`,
          );
        }
      }
      throw error;
    }
  }

  private createEntry(sceneId: string, data: unknown): SceneEntry {
    const definition = this.definitions.get(sceneId);
    if (!definition) throw new Error(`Scene "${sceneId}" is not registered.`);
    return { definition, data, controller: new AbortController() };
  }

  private context(entry: SceneEntry): SceneLifecycleContext<unknown> {
    return { data: entry.data, signal: entry.controller.signal };
  }

  private async exitEntry(entry: SceneEntry): Promise<void> {
    entry.controller.abort(new Error(`Scene "${entry.definition.id}" is exiting.`));
    await entry.definition.exit?.(this.context(entry));
  }

  private enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.queue.then(operation);
    this.queue = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  private assertEmpty(): void {
    this.assertActive();
    if (this.stack.length) throw new Error('A scene is already active; use replace() or push().');
  }

  private assertActive(): void {
    if (this.disposed) throw new Error('SceneManager has been shut down.');
  }
}
