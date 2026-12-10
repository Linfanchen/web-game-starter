import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ModuleHost } from '@wgs/kernel';
import { SceneManager } from '@wgs/scenes';
import { MemoryStorage } from '@wgs/testkit';
import { createDemoGame } from './create-game.js';

const fakes = vi.hoisted(() => ({
  inputDispose: vi.fn(),
  audioDispose: vi.fn(async () => undefined),
  registerTone: vi.fn(),
  stopAll: vi.fn(),
  unlock: vi.fn(async () => undefined),
  runtimeDestroy: vi.fn(),
  lifecycleDestroy: vi.fn(async () => undefined),
  createRuntime: vi.fn(),
  restart: vi.fn(),
}));

vi.mock('@wgs/input-browser', () => ({
  BrowserInputController: class {
    dispose = fakes.inputDispose;
  },
}));
vi.mock('@wgs/audio-web', () => ({
  WebAudioBackend: class {
    registerTone = fakes.registerTone;
    setBusVolume = vi.fn();
    stopAll = fakes.stopAll;
    dispose = fakes.audioDispose;
    unlock = fakes.unlock;
  },
}));
vi.mock('@wgs/runtime-core', () => ({
  RuntimeLifecycleController: class {
    destroy = fakes.lifecycleDestroy;
    pause = vi.fn();
    resume = vi.fn();
  },
}));
vi.mock('@wgs/runtime-phaser', () => ({ createPhaserRuntime: fakes.createRuntime }));
vi.mock('./scenes/play-scene.js', () => ({ PlayScene: class {} }));

const parent = {} as HTMLElement;

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal('window', Object.assign(new EventTarget(), { localStorage: new MemoryStorage() }));
  vi.spyOn(console, 'info').mockImplementation(() => undefined);
  vi.spyOn(console, 'debug').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  fakes.createRuntime.mockReturnValue({
    state: 'running',
    ready: Promise.resolve(),
    destroy: fakes.runtimeDestroy,
    game: { scene: { getScene: () => ({ scene: { restart: fakes.restart } }) } },
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('demo resource ownership', () => {
  it('shares shutdown and releases each owner once', async () => {
    const stop = vi.spyOn(ModuleHost.prototype, 'stop');
    const shutdown = vi.spyOn(SceneManager.prototype, 'shutdown');
    const removeListener = vi.spyOn(window, 'removeEventListener');
    const game = await createDemoGame(parent);
    const disposing = game.destroy();
    expect(game.destroy()).toBe(disposing);
    await disposing;
    expect(game.destroy()).toBe(disposing);
    expect(fakes.lifecycleDestroy).toHaveBeenCalledTimes(1);
    expect(fakes.runtimeDestroy).not.toHaveBeenCalled();
    expect(shutdown).toHaveBeenCalledTimes(1);
    expect(fakes.audioDispose).toHaveBeenCalledTimes(1);
    expect(fakes.inputDispose).toHaveBeenCalledTimes(1);
    expect(stop).toHaveBeenCalledTimes(1);
    expect(removeListener.mock.calls.map(([event]) => event)).toEqual(['pointerdown', 'keydown']);
    game.restart();
    expect(fakes.restart).not.toHaveBeenCalled();
  });

  it('rolls back the raw runtime if readiness fails before lifecycle ownership transfers', async () => {
    const failure = new Error('runtime boot failed');
    fakes.createRuntime.mockImplementationOnce(() => ({
      ready: Promise.reject(failure),
      destroy: fakes.runtimeDestroy,
    }));
    const shutdown = vi.spyOn(SceneManager.prototype, 'shutdown');
    const stop = vi.spyOn(ModuleHost.prototype, 'stop');
    await expect(createDemoGame(parent)).rejects.toBe(failure);
    expect(fakes.runtimeDestroy).toHaveBeenCalledTimes(1);
    expect(fakes.lifecycleDestroy).not.toHaveBeenCalled();
    expect(shutdown).toHaveBeenCalledTimes(1);
    expect(fakes.audioDispose).toHaveBeenCalledTimes(1);
    expect(fakes.inputDispose).toHaveBeenCalledTimes(1);
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('preserves initialization and cleanup failures while releasing remaining resources', async () => {
    const failure = new Error('scene startup failed');
    const cleanupFailure = new Error('input cleanup failed');
    vi.spyOn(SceneManager.prototype, 'start').mockRejectedValueOnce(failure);
    fakes.inputDispose.mockImplementationOnce(() => {
      throw cleanupFailure;
    });
    const stop = vi.spyOn(ModuleHost.prototype, 'stop');
    await expect(createDemoGame(parent)).rejects.toMatchObject({
      errors: [failure, { errors: [cleanupFailure] }],
    });
    expect(fakes.createRuntime).not.toHaveBeenCalled();
    expect(fakes.audioDispose).toHaveBeenCalledTimes(1);
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('releases partial audio initialization immediately and continues without sound', async () => {
    fakes.registerTone.mockImplementationOnce(() => {
      throw new Error('audio setup failed');
    });
    const game = await createDemoGame(parent);
    expect(fakes.audioDispose).toHaveBeenCalledTimes(1);
    await game.destroy();
    expect(fakes.audioDispose).toHaveBeenCalledTimes(1);
    expect(fakes.inputDispose).toHaveBeenCalledTimes(1);
  });
});
