import type { Dispose } from '@wgs/contracts';

export interface BrowserLifetimeOptions {
  readonly dispose: Dispose;
  readonly target?: EventTarget;
  /** Structurally compatible with Vite; no bundler dependency in runtime-core. */
  readonly hot?: { dispose(callback: () => Promise<void>): void };
  readonly onError?: (error: unknown) => void;
}

/** Bind game ownership to terminal navigation and optional development replacement. */
export function bindBrowserLifetime(options: BrowserLifetimeOptions): {
  readonly signal: AbortSignal;
  destroy(): Promise<void>;
} {
  const target = options.target ?? (typeof window === 'undefined' ? undefined : window);
  const controller = new AbortController();
  let operation: Promise<void> | undefined;
  const report =
    options.onError ?? ((error: unknown) => console.error('Game disposal failed.', error));
  const destroy = (): Promise<void> => {
    if (operation) return operation;
    target?.removeEventListener('pagehide', onPageHide);
    operation = Promise.resolve().then(() => options.dispose());
    controller.abort();
    return operation;
  };
  const release = (): Promise<void> => destroy().catch(report);
  const onPageHide = (event: Event) => {
    // A cached document will return with its existing mounted game and listeners.
    if ('persisted' in event && event.persisted === true) return;
    void release();
  };
  target?.addEventListener('pagehide', onPageHide);
  options.hot?.dispose(release);
  return { signal: controller.signal, destroy };
}

/** Observe browser exit before starting asynchronous composition. */
export async function mountBrowserGame(
  setup: (signal: AbortSignal) => Dispose | Promise<Dispose>,
  options: Omit<BrowserLifetimeOptions, 'dispose'> = {},
): Promise<void> {
  const lifetime = bindBrowserLifetime({
    ...options,
    dispose: async () => {
      const dispose = await mounted.catch(() => undefined);
      await dispose?.();
    },
  });
  const mounted = Promise.resolve().then(() => {
    lifetime.signal.throwIfAborted();
    return setup(lifetime.signal);
  });
  try {
    await mounted;
  } catch (error) {
    await lifetime.destroy();
    if (error !== lifetime.signal.reason) throw error;
    return;
  }
  if (lifetime.signal.aborted) await lifetime.destroy();
}
