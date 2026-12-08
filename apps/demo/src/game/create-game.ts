import type { Logger, RuntimeAdapter } from '@wgs/contracts';
import { AudioManager } from '@wgs/audio';
import { WebAudioBackend } from '@wgs/audio-web';
import { BrowserInputController } from '@wgs/input-browser';
import { EventBus, ModuleHost, ServiceContainer } from '@wgs/kernel';
import { LocalSaveStore } from '@wgs/persistence';
import { RuntimeLifecycleController } from '@wgs/runtime-core';
import { createPhaserRuntime } from '@wgs/runtime-phaser';
import { SceneManager } from '@wgs/scenes';
import { parseGameManifest } from '@wgs/content';
import { GemRunnerApplication } from './application/gem-runner-application.js';
import { PlayScene } from './scenes/play-scene.js';

const logger: Logger = {
  debug: (message, context) => console.debug(`[WGS] ${message}`, context ?? ''),
  info: (message, context) => console.info(`[WGS] ${message}`, context ?? ''),
  warn: (message, context) => console.warn(`[WGS] ${message}`, context ?? ''),
  error: (message, context) => console.error(`[WGS] ${message}`, context ?? ''),
};

export interface DemoGameHandle {
  readonly runtime: RuntimeAdapter;
  restart(): void;
  pause(): void;
  resume(): void;
  destroy(): Promise<void>;
}

function createSaveStore(): LocalSaveStore | undefined {
  try { return new LocalSaveStore(window.localStorage); }
  catch (error) {
    logger.warn('Browser storage is unavailable; the demo will run without persistence.', error);
    return undefined;
  }
}

function createAudio(): { backend?: WebAudioBackend; manager?: AudioManager } {
  try {
    const backend = new WebAudioBackend();
    backend.registerTone('gem.collect', 740, 0.09, 'sfx');
    const manager = new AudioManager(backend);
    manager.setBusVolume('sfx', 0.8);
    return { backend, manager };
  } catch (error) {
    logger.warn('WebAudio is unavailable; the demo will run without sound.', error);
    return {};
  }
}

export async function createDemoGame(parent: HTMLElement): Promise<DemoGameHandle> {
  const manifest = parseGameManifest({
    id: 'gem-runner', title: 'Gem Runner', version: '0.3.0', profile: '2d-phaser-local',
    capabilities: ['persistence'],
  });
  logger.info(`Booting ${manifest.title} (${manifest.profile}).`);

  const events = new EventBus<Record<string, unknown>>();
  const services = new ServiceContainer();
  const moduleHost = new ModuleHost<Record<string, unknown>>([{
    id: 'demo.lifecycle',
    start: () => logger.info('Demo game modules started.'),
    stop: () => logger.info('Demo game modules stopped.'),
  }], { services, events, logger });

  let runtime: ReturnType<typeof createPhaserRuntime> | undefined;
  let runtimeLifecycle: RuntimeLifecycleController | undefined;
  let input: BrowserInputController | undefined;
  let audio: ReturnType<typeof createAudio> = {};
  let sceneFlow: SceneManager | undefined;
  let unlockAudio: (() => void) | undefined;

  try {
    await moduleHost.start();
    const application = new GemRunnerApplication({
      seed: 20261208,
      saveStore: createSaveStore(),
      onPersistenceError: (error) => logger.warn('High score persistence failed.', error),
    });

    input = new BrowserInputController({
      keyboard: {},
      pointer: { target: parent },
      touch: { target: parent },
      gamepad: {},
    });
    audio = createAudio();
    if (audio.backend) {
      unlockAudio = () => {
        void audio.backend?.unlock().then(() => {
          window.removeEventListener('pointerdown', unlockAudio!);
          window.removeEventListener('keydown', unlockAudio!);
          unlockAudio = undefined;
        }).catch((error: unknown) => logger.warn('Audio unlock will be retried after another user gesture.', error));
      };
      window.addEventListener('pointerdown', unlockAudio);
      window.addEventListener('keydown', unlockAudio);
    }

    sceneFlow = new SceneManager();
    sceneFlow.register({ id: 'gameplay', enter: () => { application.start(); } });
    await sceneFlow.start('gameplay');

    const activeRuntime = createPhaserRuntime({
      parent, width: 960, height: 540, backgroundColor: '#09111e',
      scenes: [new PlayScene(application, input, audio.manager)],
    });
    runtime = activeRuntime;
    await activeRuntime.ready;
    runtimeLifecycle = new RuntimeLifecycleController({
      runtime: activeRuntime, host: parent, canvas: activeRuntime.canvas, pauseWhenHidden: true, observeResize: true,
    });

    let destroyed = false;
    return {
      runtime: activeRuntime,
      restart() {
        if (activeRuntime.state === 'destroyed' || !sceneFlow) return;
        const resumeAfterRestart = activeRuntime.state === 'running';
        if (resumeAfterRestart) runtimeLifecycle?.pause();
        void sceneFlow.restart().then(() => {
          activeRuntime.game.scene.restart('play');
          if (resumeAfterRestart) runtimeLifecycle?.resume();
        }).catch((error: unknown) => {
          if (resumeAfterRestart) runtimeLifecycle?.resume();
          logger.error('Failed to restart the gameplay scene.', error);
        });
      },
      pause: () => runtimeLifecycle?.pause(),
      resume: () => runtimeLifecycle?.resume(),
      async destroy() {
        if (destroyed) return;
        destroyed = true;
        const errors: unknown[] = [];
        if (unlockAudio) {
          window.removeEventListener('pointerdown', unlockAudio);
          window.removeEventListener('keydown', unlockAudio);
        }
        try { await runtimeLifecycle?.destroy(); }
        catch (error) { errors.push(error); }
        try { await sceneFlow?.shutdown(); }
        catch (error) { errors.push(error); }
        try { input?.dispose(); }
        catch (error) { errors.push(error); }
        try { await audio.manager?.dispose(); }
        catch (error) { errors.push(error); }
        try { await moduleHost.stop(); }
        catch (error) { errors.push(error); }
        events.clear();
        services.clear();
        if (errors.length) throw new AggregateError(errors, 'Demo game shutdown failed.');
      },
    };
  } catch (error) {
    const errors: unknown[] = [error];
    try { if (runtimeLifecycle) await runtimeLifecycle.destroy(); else await runtime?.destroy(); }
    catch (cleanupError) { errors.push(cleanupError); }
    try { await sceneFlow?.shutdown(); }
    catch (cleanupError) { errors.push(cleanupError); }
    try { input?.dispose(); }
    catch (cleanupError) { errors.push(cleanupError); }
    try { await audio.manager?.dispose(); }
    catch (cleanupError) { errors.push(cleanupError); }
    try { await moduleHost.stop(); }
    catch (cleanupError) { errors.push(cleanupError); }
    events.clear();
    services.clear();
    if (errors.length === 1) throw error;
    throw new AggregateError(errors, 'Demo game initialization and rollback failed.');
  }
}
