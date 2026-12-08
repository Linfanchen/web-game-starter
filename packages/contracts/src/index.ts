export type MaybePromise<T = void> = T | Promise<T>;
export type Unsubscribe = () => void;
export type Dispose = () => MaybePromise<void>;

export interface Logger {
  debug(message: string, context?: unknown): void;
  info(message: string, context?: unknown): void;
  warn(message: string, context?: unknown): void;
  error(message: string, context?: unknown): void;
}

export interface ServiceToken<T> {
  readonly key: symbol;
  readonly description: string;
  readonly __type?: T;
}

export function createServiceToken<T>(description: string): ServiceToken<T> {
  if (!description.trim()) throw new Error('Service token description cannot be empty.');
  return Object.freeze({
    key: Symbol(description),
    description,
  });
}

export interface ServiceRegistry {
  provide<T>(token: ServiceToken<T>, value: T): void;
  get<T>(token: ServiceToken<T>): T;
  has<T>(token: ServiceToken<T>): boolean;
  remove<T>(token: ServiceToken<T>): boolean;
}

export type EventPayloadMap = object;

export interface EventBusPort<TEvents extends EventPayloadMap = Record<string, unknown>> {
  on<TKey extends keyof TEvents & string>(
    eventName: TKey,
    handler: (payload: TEvents[TKey]) => void,
  ): Unsubscribe;
  once<TKey extends keyof TEvents & string>(
    eventName: TKey,
    handler: (payload: TEvents[TKey]) => void,
  ): Unsubscribe;
  emit<TKey extends keyof TEvents & string>(eventName: TKey, payload: TEvents[TKey]): void;
  clear(eventName?: keyof TEvents & string): void;
}

export interface ModuleContext<TEvents extends EventPayloadMap = Record<string, unknown>> {
  readonly services: ServiceRegistry;
  readonly events: EventBusPort<TEvents>;
  readonly logger: Logger;
  /** Aborted when the host begins shutdown or startup fails. Modules should cooperate. */
  readonly signal: AbortSignal;
}

export interface GameModule<TEvents extends EventPayloadMap = Record<string, unknown>> {
  readonly id: string;
  readonly dependencies?: readonly string[];
  start(context: ModuleContext<TEvents>): MaybePromise<void>;
  stop?(context: ModuleContext<TEvents>): MaybePromise<void>;
}

export type RuntimeState = 'running' | 'paused' | 'destroyed';

/** Engine-neutral lifecycle contract. Engine-specific objects must stay behind adapters. */
export interface RuntimeAdapter {
  readonly id: string;
  readonly state: RuntimeState;
  /** Present for browser runtimes that own a canvas surface. */
  readonly canvas?: HTMLCanvasElement;
  /** Resolves when an asynchronously booted runtime has created its surface and can accept resize/events. */
  readonly ready?: Promise<void>;
  pause(): void;
  resume(): void;
  /** Resize the runtime's logical surface; adapters own pixel-ratio policy. */
  resize?(width: number, height: number): void;
  destroy(): MaybePromise<void>;
}

export interface RendererPort {
  readonly id: string;
  resize(width: number, height: number): void;
  dispose(): MaybePromise<void>;
}

export interface StoragePort {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type SaveMigratorPort<TData> = (
  previousData: unknown,
  previousVersion: number,
) => TData | null;

export interface SaveStorePort {
  save<TData>(key: string, data: TData, schemaVersion?: number): void;
  load<TData>(key: string, expectedVersion: number, migrate?: SaveMigratorPort<TData>): TData | null;
  remove(key: string): void;
}

export interface AssetDescriptor {
  readonly id: string;
  readonly type: string;
  readonly source: string;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

export interface AssetLoaderPort<TLoadedAsset = unknown> {
  /** Loads and returns the runtime resource (e.g. texture, audio buffer or model). */
  load(asset: AssetDescriptor): MaybePromise<TLoadedAsset>;
  /** Releases the exact resource returned by load(). */
  unload(asset: AssetDescriptor, loadedAsset: TLoadedAsset): MaybePromise<void>;
}

export interface InputSnapshot {
  isDown(action: string): boolean;
  wasPressed(action: string): boolean;
  wasReleased(action: string): boolean;
}

export interface InputPort {
  poll(): InputSnapshot;
  dispose(): MaybePromise<void>;
}

export interface AudioPort {
  play(soundId: string, options?: { volume?: number; loop?: boolean }): string | null;
  stop(instanceId: string): void;
  stopAll(): void;
  setMasterVolume(volume: number): void;
  dispose(): MaybePromise<void>;
}

export interface PhysicsPort {
  step(deltaSeconds: number): void;
  dispose(): MaybePromise<void>;
}

export interface NetworkPort {
  readonly connected: boolean;
  send<TPayload>(messageType: string, payload: TPayload): void;
  on<TPayload>(messageType: string, handler: (payload: TPayload) => void): Unsubscribe;
  disconnect(): MaybePromise<void>;
}

export interface RoomConnectionPort {
  readonly sessionId: string;
  leave(consented?: boolean): Promise<void>;
}
