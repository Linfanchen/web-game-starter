import { describe, expect, it, vi } from 'vitest';
import { bindBrowserLifetime, mountBrowserGame } from './browser-lifetime.js';
function pageHide(persisted: boolean): Event {
  return Object.assign(new Event('pagehide'), { persisted });
}

describe('bindBrowserLifetime', () => {
  it('preserves the game through cached navigation and releases on final navigation', async () => {
    const target = new EventTarget(),
      dispose = vi.fn();
    const lifetime = bindBrowserLifetime({ target, dispose });
    target.dispatchEvent(pageHide(true));
    await Promise.resolve();
    expect(dispose).not.toHaveBeenCalled();
    target.dispatchEvent(new Event('pageshow'));
    target.dispatchEvent(pageHide(false));
    await lifetime.destroy();
    expect(dispose).toHaveBeenCalledTimes(1);
  });
  it('coalesces navigation, HMR and explicit destruction and removes its listener', async () => {
    const target = new EventTarget();
    const remove = vi.spyOn(target, 'removeEventListener');
    let hotDispose!: () => Promise<void>;
    let finish!: () => void;
    const gate = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const dispose = vi.fn(() => gate);
    const lifetime = bindBrowserLifetime({
      target,
      dispose,
      hot: {
        dispose(callback) {
          hotDispose = callback;
        },
      },
    });
    const replacing = hotDispose();
    const operation = lifetime.destroy();
    target.dispatchEvent(pageHide(false));
    expect(lifetime.destroy()).toBe(operation);
    await Promise.resolve();
    expect(dispose).toHaveBeenCalledTimes(1);
    finish();
    await operation;
    await replacing;
    expect(remove).toHaveBeenCalledWith('pagehide', expect.any(Function));
  });
  it('reports event-triggered disposal failures and retains the rejection for callers', async () => {
    const failure = Error('cleanup');
    const target = new EventTarget();
    const reported = vi.fn();
    const lifetime = bindBrowserLifetime({
      target,
      dispose: () => {
        throw failure;
      },
      onError: reported,
    });
    target.dispatchEvent(pageHide(false));
    const operation = lifetime.destroy();
    await expect(operation).rejects.toBe(failure);
    expect(reported).toHaveBeenCalledWith(failure);
    expect(lifetime.destroy()).toBe(operation);
  });
});

describe('mountBrowserGame', () => {
  it('aborts startup on terminal exit and releases resources returned after cancellation', async () => {
    const target = new EventTarget();
    const dispose = vi.fn();
    let finish!: (cleanup: typeof dispose) => void;
    const gate = new Promise<typeof dispose>((resolve) => {
      finish = resolve;
    });
    const setup = vi.fn<(signal: AbortSignal) => Promise<typeof dispose>>(() => gate);
    const mounting = mountBrowserGame(setup, { target });

    await Promise.resolve();
    const signal = setup.mock.calls[0]![0];
    target.dispatchEvent(pageHide(true));
    expect(signal.aborted).toBe(false);
    target.dispatchEvent(pageHide(false));
    expect(signal.aborted).toBe(true);
    finish(dispose);
    await mounting;
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it('removes the page listener and surfaces a startup error', async () => {
    const target = new EventTarget();
    const remove = vi.spyOn(target, 'removeEventListener');
    const failure = new Error('startup failed');
    await expect(
      mountBrowserGame(
        () => {
          throw failure;
        },
        { target },
      ),
    ).rejects.toBe(failure);
    expect(remove).toHaveBeenCalledWith('pagehide', expect.any(Function));
  });
});
