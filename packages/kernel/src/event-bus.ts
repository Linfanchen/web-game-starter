import type { EventBusPort, EventPayloadMap, Unsubscribe } from '@wgs/contracts';

type Listener = (payload: unknown) => void;

/** Synchronous in-process event bus with snapshot dispatch semantics. */
export class EventBus<
  TEvents extends EventPayloadMap = Record<string, unknown>,
> implements EventBusPort<TEvents> {
  private readonly listeners = new Map<string, Set<Listener>>();

  on<TKey extends keyof TEvents & string>(
    eventName: TKey,
    handler: (payload: TEvents[TKey]) => void,
  ): Unsubscribe {
    return this.addListener(eventName, handler as Listener);
  }

  once<TKey extends keyof TEvents & string>(
    eventName: TKey,
    handler: (payload: TEvents[TKey]) => void,
  ): Unsubscribe {
    let unsubscribe: Unsubscribe = () => undefined;
    const onceHandler: Listener = (payload) => {
      unsubscribe();
      handler(payload as TEvents[TKey]);
    };
    unsubscribe = this.addListener(eventName, onceHandler);
    return unsubscribe;
  }

  emit<TKey extends keyof TEvents & string>(eventName: TKey, payload: TEvents[TKey]): void {
    const listeners = this.listeners.get(eventName);
    if (!listeners) return;

    const errors: unknown[] = [];
    for (const listener of [...listeners]) {
      if (!listeners.has(listener)) continue;
      try {
        listener(payload);
      } catch (error) {
        errors.push(error);
      }
    }

    if (errors.length === 1) throw errors[0];
    if (errors.length > 1) throw new AggregateError(errors, `Listeners for "${eventName}" failed.`);
  }

  clear(eventName?: keyof TEvents & string): void {
    if (eventName !== undefined) {
      this.listeners.delete(eventName);
      return;
    }
    this.listeners.clear();
  }

  listenerCount(eventName: string): number {
    return this.listeners.get(eventName)?.size ?? 0;
  }

  private addListener(eventName: string, listener: Listener): Unsubscribe {
    if (!eventName.trim()) throw new Error('Event name cannot be empty.');
    const listeners = this.listeners.get(eventName) ?? new Set<Listener>();
    listeners.add(listener);
    this.listeners.set(eventName, listeners);

    let active = true;
    return () => {
      if (!active) return;
      active = false;
      listeners.delete(listener);
      if (listeners.size === 0) this.listeners.delete(eventName);
    };
  }
}
