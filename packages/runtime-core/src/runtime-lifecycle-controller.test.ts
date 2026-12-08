import { describe, expect, it, vi } from 'vitest';
import type { RuntimeAdapter } from '@wgs/contracts';
import { RuntimeLifecycleController } from './runtime-lifecycle-controller.js';

class FakeRuntime implements RuntimeAdapter {
  readonly id = 'fake';
  state: 'running' | 'paused' | 'destroyed' = 'running';
  canvas?: HTMLCanvasElement;
  ready?: Promise<void>;
  pause = vi.fn(() => { if (this.state === 'running') this.state = 'paused'; });
  resume = vi.fn(() => { if (this.state === 'paused') this.state = 'running'; });
  resize = vi.fn();
  destroy = vi.fn(async () => { this.state = 'destroyed'; });
}

class FakeHost extends EventTarget {
  clientWidth = 800;
  clientHeight = 600;
}

class FakeDocument extends EventTarget {
  hidden = false;
}

describe('RuntimeLifecycleController', () => {
  it('resizes the runtime and preserves independent pause reasons', async () => {
    const runtime = new FakeRuntime();
    const host = new FakeHost() as unknown as HTMLElement;
    const documentRef = new FakeDocument() as unknown as Document;
    const canvas = new EventTarget() as unknown as HTMLCanvasElement;
    const contextLost = vi.fn();
    const contextRestored = vi.fn();
    const controller = new RuntimeLifecycleController({ runtime, host, canvas, document: documentRef, observeResize: false, pauseWhenHidden: true, onContextLost: contextLost, onContextRestored: contextRestored });
    expect(runtime.resize).toHaveBeenCalledWith(800, 600);
    controller.pause();
    (documentRef as unknown as FakeDocument).hidden = true;
    documentRef.dispatchEvent(new Event('visibilitychange'));
    controller.resume();
    expect(runtime.state).toBe('paused');
    (documentRef as unknown as FakeDocument).hidden = false;
    documentRef.dispatchEvent(new Event('visibilitychange'));
    expect(runtime.state).toBe('running');
    const lostEvent = new Event('webglcontextlost', { cancelable: true });
    canvas.dispatchEvent(lostEvent);
    expect(lostEvent.defaultPrevented).toBe(true);
    expect(runtime.state).toBe('paused');
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    expect(runtime.state).toBe('running');
    expect(contextLost).toHaveBeenCalledTimes(1);
    expect(contextRestored).toHaveBeenCalledTimes(1);
    await controller.destroy();
    expect(runtime.destroy).toHaveBeenCalledTimes(1);
  });
});


it('attaches WebGL listeners after an asynchronously booted runtime becomes ready', async () => {
  const runtime = new FakeRuntime();
  let resolveReady!: () => void;
  runtime.ready = new Promise<void>((resolve) => { resolveReady = resolve; });
  const host = new FakeHost() as unknown as HTMLElement;
  const canvas = new EventTarget() as unknown as HTMLCanvasElement;
  const controller = new RuntimeLifecycleController({ runtime, host, observeResize: false, pauseWhenHidden: false });
  runtime.canvas = canvas;
  resolveReady();
  await runtime.ready;
  await Promise.resolve();
  canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
  expect(runtime.state).toBe('paused');
  await controller.destroy();
});
