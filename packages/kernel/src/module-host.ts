import type {
  EventBusPort,
  EventPayloadMap,
  GameModule,
  Logger,
  ModuleContext,
  ServiceRegistry,
} from '@wgs/contracts';
import { EventBus } from './event-bus.js';

export type ModuleHostState =
  'idle' | 'starting' | 'running' | 'rolling-back' | 'stopping' | 'stopped' | 'failed';

export interface ModuleHostOptions<TEvents extends EventPayloadMap = Record<string, unknown>> {
  readonly services: ServiceRegistry;
  readonly events?: EventBusPort<TEvents>;
  readonly logger: Logger;
  /** Per-module startup deadline. Defaults to 30 seconds; set to Infinity is not supported. */
  readonly startTimeoutMs?: number;
  /** Per-module shutdown deadline. Defaults to 10 seconds. */
  readonly stopTimeoutMs?: number;
}

function resolveOrder<TEvents extends EventPayloadMap>(
  modules: readonly GameModule<TEvents>[],
): GameModule<TEvents>[] {
  const byId = new Map<string, GameModule<TEvents>>();

  for (const module of modules) {
    const id = module.id.trim();
    if (!id) throw new Error('Module id cannot be empty.');
    if (id !== module.id)
      throw new Error(`Module id must not contain surrounding whitespace: "${module.id}".`);
    if (byId.has(id)) throw new Error(`Duplicate module id: ${id}`);
    byId.set(id, module);
  }

  const visited = new Set<string>();
  const visiting = new Set<string>();
  const ordered: GameModule<TEvents>[] = [];

  const visit = (id: string): void => {
    if (visited.has(id)) return;
    if (visiting.has(id)) throw new Error(`Module dependency cycle detected at "${id}".`);

    const module = byId.get(id);
    if (!module) throw new Error(`Required module not found: ${id}`);

    visiting.add(id);
    const dependencies = module.dependencies ?? [];
    if (new Set(dependencies).size !== dependencies.length) {
      throw new Error(`Module "${id}" declares a dependency more than once.`);
    }
    for (const dependency of dependencies) {
      if (!byId.has(dependency)) {
        throw new Error(`Module "${id}" requires missing module "${dependency}".`);
      }
      visit(dependency);
    }
    visiting.delete(id);
    visited.add(id);
    ordered.push(module);
  };

  for (const module of modules) visit(module.id);
  return ordered;
}

/**
 * Owns module startup and teardown. Calls are serialized so a stop request made
 * during startup cannot race module initialization or skip partial rollback.
 */
export class ModuleHost<TEvents extends EventPayloadMap = Record<string, unknown>> {
  private readonly orderedModules: readonly GameModule<TEvents>[];
  private readonly startedModules: GameModule<TEvents>[] = [];
  private readonly context: ModuleContext<TEvents>;
  private currentState: ModuleHostState = 'idle';
  private startOperation?: Promise<void>;
  private stopOperation?: Promise<void>;
  private readonly abortController = new AbortController();
  private readonly startTimeoutMs?: number;
  private readonly stopTimeoutMs?: number;

  constructor(modules: readonly GameModule<TEvents>[], options: ModuleHostOptions<TEvents>) {
    this.orderedModules = resolveOrder([...modules]);
    this.validateTimeout(options.startTimeoutMs, 'startTimeoutMs');
    this.validateTimeout(options.stopTimeoutMs, 'stopTimeoutMs');
    this.startTimeoutMs = options.startTimeoutMs ?? 30_000;
    this.stopTimeoutMs = options.stopTimeoutMs ?? 10_000;
    this.context = Object.freeze({
      services: options.services,
      events: options.events ?? new EventBus<TEvents>(),
      logger: options.logger,
      signal: this.abortController.signal,
    });
  }

  get state(): ModuleHostState {
    return this.currentState;
  }

  get moduleOrder(): readonly string[] {
    return this.orderedModules.map((module) => module.id);
  }

  start(): Promise<void> {
    if (this.currentState === 'running') return Promise.resolve();
    if (this.startOperation) return this.startOperation;
    if (this.currentState !== 'idle') {
      return Promise.reject(
        new Error(`Cannot start ModuleHost from state "${this.currentState}".`),
      );
    }

    const operation = this.performStart();
    this.startOperation = operation;
    void operation
      .finally(() => {
        if (this.startOperation === operation) this.startOperation = undefined;
      })
      .catch(() => undefined);
    return operation;
  }

  stop(): Promise<void> {
    if (this.stopOperation) return this.stopOperation;
    if (this.currentState === 'stopped') return Promise.resolve();

    this.abortController.abort(new Error('ModuleHost shutdown requested.'));
    const operation = this.performStop();
    this.stopOperation = operation;
    void operation
      .finally(() => {
        if (this.stopOperation === operation) this.stopOperation = undefined;
      })
      .catch(() => undefined);
    return operation;
  }

  private async performStart(): Promise<void> {
    this.currentState = 'starting';
    try {
      for (const module of this.orderedModules) {
        if (this.context.signal.aborted) throw this.abortReason();
        // Register before start: a module that partially initializes must still be stopped.
        this.startedModules.push(module);
        this.context.logger.debug(`Starting module: ${module.id}`);
        const start = Promise.resolve(module.start(this.context));
        await this.withTimeout(start, this.startTimeoutMs, `Starting module "${module.id}"`);
        if (this.context.signal.aborted) throw this.abortReason();
      }
      this.currentState = 'running';
    } catch (startupError) {
      this.abortController.abort(startupError);
      this.currentState = 'rolling-back';
      const rollbackErrors = await this.stopStartedModules();
      this.currentState = 'failed';

      if (rollbackErrors.length > 0) {
        throw new AggregateError(
          [startupError, ...rollbackErrors],
          'Module startup failed and rollback reported additional errors.',
        );
      }
      throw startupError;
    }
  }

  private async performStop(): Promise<void> {
    // If startup is in flight, let it finish or roll back before tearing down.
    const pendingStart = this.startOperation;
    if (pendingStart) {
      try {
        await pendingStart;
      } catch {
        // Startup has already attempted rollback. Continue to finalize the host.
      }
    }

    if (this.currentState === 'stopped') return;
    this.currentState = 'stopping';
    const errors = await this.stopStartedModules();
    this.currentState = 'stopped';

    if (errors.length > 0) {
      throw new AggregateError(errors, 'One or more modules failed to stop.');
    }
  }

  private validateTimeout(timeoutMs: number | undefined, name: string): void {
    if (timeoutMs !== undefined && (!Number.isFinite(timeoutMs) || timeoutMs <= 0)) {
      throw new Error(`${name} must be a finite number greater than zero.`);
    }
  }

  private async withTimeout<T>(
    operation: Promise<T>,
    timeoutMs: number | undefined,
    label: string,
  ): Promise<T> {
    if (timeoutMs === undefined) return operation;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        operation,
        new Promise<T>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error(`${label} timed out after ${timeoutMs}ms.`)),
            timeoutMs,
          );
        }),
      ]);
    } finally {
      if (timer !== undefined) clearTimeout(timer);
    }
  }

  private abortReason(): unknown {
    return this.context.signal.reason ?? new Error('ModuleHost operation was aborted.');
  }

  private async stopStartedModules(): Promise<unknown[]> {
    const errors: unknown[] = [];
    for (const module of [...this.startedModules].reverse()) {
      try {
        this.context.logger.debug(`Stopping module: ${module.id}`);
        const stop = Promise.resolve(module.stop?.(this.context));
        await this.withTimeout(stop, this.stopTimeoutMs, `Stopping module "${module.id}"`);
      } catch (error) {
        errors.push(error);
        this.context.logger.error(`Failed to stop module: ${module.id}`, error);
      }
    }
    this.startedModules.length = 0;
    return errors;
  }
}
