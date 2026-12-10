import { describe, expect, it, vi } from 'vitest';
import type { RuntimeAdapter, RuntimeState } from '@wgs/contracts';
import { RuntimeLifecycleController } from './runtime-lifecycle-controller.js';

class FakeRuntime implements RuntimeAdapter {
  readonly id = 'fake';
  state: RuntimeState = 'running';
  canvas?: HTMLCanvasElement;
  ready?: Promise<void>;
  pause = vi.fn(() => {
    if (this.state === 'running') this.state = 'paused';
  });
  resume = vi.fn(() => {
    if (this.state === 'paused') this.state = 'running';
  });
  resize = vi.fn();
  destroy = vi.fn(async () => {
    this.state = 'destroyed';
  });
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
    const controller = new RuntimeLifecycleController({
      runtime,
      host,
      canvas,
      document: documentRef,
      observeResize: false,
      pauseWhenHidden: true,
      onContextLost: contextLost,
      onContextRestored: contextRestored,
    });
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
  runtime.ready = new Promise<void>((resolve) => {
    resolveReady = resolve;
  });
  const host = new FakeHost() as unknown as HTMLElement;
  const canvas = new EventTarget() as unknown as HTMLCanvasElement;
  const controller = new RuntimeLifecycleController({
    runtime,
    host,
    observeResize: false,
    pauseWhenHidden: false,
  });
  runtime.canvas = canvas;
  resolveReady();
  await runtime.ready;
  await Promise.resolve();
  canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
  expect(runtime.state).toBe('paused');
  await controller.destroy();
});

it('applies visibility and resize once the starting runtime becomes ready', async () => {
  const runtime = new FakeRuntime();
  runtime.state = 'starting';
  let finishBoot!: () => void;
  runtime.ready = new Promise<void>((resolve) => {
    finishBoot = resolve;
  });
  const host = new FakeHost() as unknown as HTMLElement;
  const documentRef = new FakeDocument();
  documentRef.hidden = true;
  const controller = new RuntimeLifecycleController({
    runtime,
    host,
    document: documentRef as unknown as Document,
    observeResize: false,
  });
  expect(runtime.resize).not.toHaveBeenCalled();
  expect(runtime.pause).not.toHaveBeenCalled();
  runtime.state = 'running';
  finishBoot();
  await runtime.ready;
  expect(runtime.resize).toHaveBeenCalledWith(800, 600);
  expect(runtime.state).toBe('paused');
  await controller.destroy();
});

it.each(['factory', 'observe', 'resize', 'canvas'] as const)(
  'rolls back browser bindings when %s initialization fails',
  (stage) => {
    const runtime = new FakeRuntime();
    const host = new FakeHost() as unknown as HTMLElement;
    const documentRef = new FakeDocument();
    const windowRef = new EventTarget();
    const canvas = new EventTarget();
    const failure = new Error(`${stage} failed`);
    const disconnect = vi.fn();
    const lost = vi.fn();
    const restored = vi.fn();
    if (stage === 'resize')
      runtime.resize.mockImplementationOnce(() => {
        throw failure;
      });
    if (stage === 'canvas') {
      const add = canvas.addEventListener.bind(canvas);
      vi.spyOn(canvas, 'addEventListener').mockImplementation((type, listener, options) => {
        add(type, listener, options);
        if (type === 'webglcontextrestored') throw failure;
      });
    }
    expect(
      () =>
        new RuntimeLifecycleController({
          runtime,
          host,
          canvas: canvas as HTMLCanvasElement,
          document: documentRef as unknown as Document,
          window: windowRef as Window,
          onContextLost: lost,
          onContextRestored: restored,
          resizeObserverFactory: () => {
            if (stage === 'factory') throw failure;
            return {
              disconnect,
              observe: () => {
                if (stage === 'observe') throw failure;
              },
            } as unknown as ResizeObserver;
          },
        }),
    ).toThrow(failure);
    runtime.pause.mockClear();
    runtime.resume.mockClear();
    runtime.resize.mockClear();
    documentRef.hidden = true;
    documentRef.dispatchEvent(new Event('visibilitychange'));
    canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    windowRef.dispatchEvent(new Event('resize'));
    expect(runtime.pause).not.toHaveBeenCalled();
    expect(runtime.resume).not.toHaveBeenCalled();
    expect(runtime.resize).not.toHaveBeenCalled();
    expect(lost).not.toHaveBeenCalled();
    expect(restored).not.toHaveBeenCalled();
    expect(runtime.destroy).not.toHaveBeenCalled();
    if (stage === 'observe' || stage === 'resize') expect(disconnect).toHaveBeenCalledTimes(1);
  },
);

it('restores a runtime paused during failed construction without destroying the caller-owned runtime', () => {
  const runtime = new FakeRuntime();
  const documentRef = new FakeDocument();
  documentRef.hidden = true;
  expect(
    () =>
      new RuntimeLifecycleController({
        runtime,
        host: new FakeHost() as unknown as HTMLElement,
        document: documentRef as unknown as Document,
        resizeObserverFactory: () => {
          throw new Error('failed');
        },
      }),
  ).toThrow('failed');
  expect(runtime.pause).toHaveBeenCalledTimes(1);
  expect(runtime.resume).toHaveBeenCalledTimes(1);
  expect(runtime.state).toBe('running');
  expect(runtime.destroy).not.toHaveBeenCalled();
});

it('does not reattach bindings or report errors after failed construction when readiness settles later', async () => {
  const runtime = new FakeRuntime();
  let ready!: () => void;
  runtime.ready = new Promise((resolve) => {
    ready = resolve;
  });
  const canvas = new EventTarget() as HTMLCanvasElement;
  const onReadyError = vi.fn();
  expect(
    () =>
      new RuntimeLifecycleController({
        runtime,
        host: new FakeHost() as unknown as HTMLElement,
        onReadyError,
        resizeObserverFactory: () => {
          throw new Error('failed');
        },
      }),
  ).toThrow('failed');
  runtime.canvas = canvas;
  ready();
  await runtime.ready;
  await Promise.resolve();
  canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
  expect(runtime.pause).not.toHaveBeenCalled();
  expect(runtime.resize).not.toHaveBeenCalled();
  expect(onReadyError).not.toHaveBeenCalled();
});

it('preserves initialization and rollback errors while still removing remaining listeners', () => {
  const runtime = new FakeRuntime();
  const canvas = new EventTarget() as HTMLCanvasElement;
  const failure = new Error('observe failed');
  const cleanupFailure = new Error('disconnect failed');
  expect(
    () =>
      new RuntimeLifecycleController({
        runtime,
        host: new FakeHost() as unknown as HTMLElement,
        canvas,
        resizeObserverFactory: () =>
          ({
            observe() {
              throw failure;
            },
            disconnect() {
              throw cleanupFailure;
            },
          }) as unknown as ResizeObserver,
      }),
  ).toThrow(AggregateError);
  canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
  expect(runtime.pause).not.toHaveBeenCalled();
  expect(runtime.destroy).not.toHaveBeenCalled();
});

it('shares one pending destroy result until runtime cleanup completes', async () => {
  const runtime = new FakeRuntime();
  let finish!: () => void;
  const gate = new Promise<void>((resolve) => {
    finish = resolve;
  });
  runtime.destroy.mockImplementationOnce(async () => {
    await gate;
    runtime.state = 'destroyed';
  });
  const controller = new RuntimeLifecycleController({
    runtime,
    host: new FakeHost() as unknown as HTMLElement,
    observeResize: false,
    pauseWhenHidden: false,
  });
  const first = controller.destroy();
  const second = controller.destroy();
  expect(controller.isDestroyed).toBe(true);
  expect(() => controller.pause()).toThrow('destroyed');
  let settled = false;
  void second.then(() => {
    settled = true;
  });
  await Promise.resolve();
  await Promise.resolve();
  expect(settled).toBe(false);
  expect(second).toBe(first);
  expect(runtime.destroy).toHaveBeenCalledTimes(1);
  finish();
  await Promise.all([first, second]);
  expect(controller.destroy()).toBe(first);
  expect(runtime.destroy).toHaveBeenCalledTimes(1);
});

it.each(['sync', 'async'] as const)(
  'retains the same rejection for concurrent and later callers on %s destruction failure',
  async (kind) => {
    const runtime = new FakeRuntime();
    const failure = new Error('runtime cleanup failed');
    runtime.destroy.mockImplementationOnce(
      kind === 'sync'
        ? () => {
            throw failure;
          }
        : async () => {
            await Promise.resolve();
            throw failure;
          },
    );
    const controller = new RuntimeLifecycleController({
      runtime,
      host: new FakeHost() as unknown as HTMLElement,
      observeResize: false,
      pauseWhenHidden: false,
    });
    const first = controller.destroy();
    const second = controller.destroy();
    const results = await Promise.allSettled([first, second]);
    expect(results[0]).toMatchObject({ status: 'rejected', reason: { errors: [failure] } });
    expect(results[1]).toEqual(results[0]);
    expect(second).toBe(first);
    expect(controller.destroy()).toBe(first);
    expect(runtime.destroy).toHaveBeenCalledTimes(1);
  },
);

it('publishes the shared promise before cleanup can reenter destruction', async () => {
  const runtime = new FakeRuntime();
  let reentered: Promise<void> | undefined;
  const disconnect = vi.fn(() => {
    reentered = controller.destroy();
  });
  const controller = new RuntimeLifecycleController({
    runtime,
    host: new FakeHost() as unknown as HTMLElement,
    pauseWhenHidden: false,
    resizeObserverFactory: () => ({ observe() {}, disconnect }) as unknown as ResizeObserver,
  });
  const first = controller.destroy();
  await first;
  expect(reentered).toBe(first);
  expect(disconnect).toHaveBeenCalledTimes(1);
  expect(runtime.destroy).toHaveBeenCalledTimes(1);
});

it('shares aggregate binding/runtime cleanup failure without skipping runtime destruction', async () => {
  const runtime = new FakeRuntime();
  const bindingFailure = new Error('disconnect failed');
  const runtimeFailure = new Error('runtime failed');
  runtime.destroy.mockRejectedValueOnce(runtimeFailure);
  const controller = new RuntimeLifecycleController({
    runtime,
    host: new FakeHost() as unknown as HTMLElement,
    pauseWhenHidden: false,
    resizeObserverFactory: () =>
      ({
        observe() {},
        disconnect() {
          throw bindingFailure;
        },
      }) as unknown as ResizeObserver,
  });
  const first = controller.destroy();
  const second = controller.destroy();
  const results = await Promise.allSettled([first, second]);
  expect(results[0]).toMatchObject({
    status: 'rejected',
    reason: { errors: [bindingFailure, runtimeFailure] },
  });
  expect(results[1]).toEqual(results[0]);
  expect(second).toBe(first);
  expect(runtime.destroy).toHaveBeenCalledTimes(1);
});
