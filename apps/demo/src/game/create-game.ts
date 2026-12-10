import type { Dispose, Logger, RuntimeAdapter } from '@wgs/contracts';
import { AudioManager } from '@wgs/audio';
import { WebAudioBackend } from '@wgs/audio-web';
import { BrowserInputController } from '@wgs/input-browser';
import {
  EventBus,
  ModuleHost,
  ResourceScope,
  ServiceContainer,
  composeResources,
} from '@wgs/kernel';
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
  try {
    return new LocalSaveStore(window.localStorage);
  } catch (error) {
    logger.warn('Browser storage is unavailable; the demo will run without persistence.', error);
    return undefined;
  }
}

async function createAudio(
  owner: ResourceScope,
): Promise<{ backend?: WebAudioBackend; manager?: AudioManager }> {
  const scope = new ResourceScope();
  try {
    const backend = new WebAudioBackend();
    let disposeAudio: Dispose = () => backend.dispose();
    scope.defer(() => disposeAudio());
    backend.registerTone('gem.collect', 740, 0.09, 'sfx');
    const manager = new AudioManager(backend);
    disposeAudio = () => manager.dispose();
    manager.setBusVolume('sfx', 0.8);
    owner.defer(() => scope.dispose());
    return { backend, manager };
  } catch (error) {
    try {
      await scope.dispose();
    } catch (cleanupError) {
      logger.warn('Failed to release partially initialized audio.', cleanupError);
    }
    logger.warn('WebAudio is unavailable; the demo will run without sound.', error);
    return {};
  }
}

export async function createDemoGame(
  parent: HTMLElement,
  signal?: AbortSignal,
): Promise<DemoGameHandle> {
  signal?.throwIfAborted();
  const manifest = parseGameManifest({
    id: 'gem-runner',
    title: 'Gem Runner',
    version: '0.3.0',
    profile: '2d-phaser-local',
    capabilities: ['persistence'],
  });
  logger.info(`Booting ${manifest.title} (${manifest.profile}).`);

  const composition = await composeResources(async (scope) => {
    const events = new EventBus<Record<string, unknown>>();
    const services = new ServiceContainer();
    const moduleHost = new ModuleHost<Record<string, unknown>>(
      [
        {
          id: 'demo.lifecycle',
          start: () => logger.info('Demo game modules started.'),
          stop: () => logger.info('Demo game modules stopped.'),
        },
      ],
      { services, events, logger },
    );

    scope.defer(() => services.clear());
    scope.defer(() => events.clear());
    scope.defer(() => moduleHost.stop());

    await moduleHost.start();
    signal?.throwIfAborted();
    const application = new GemRunnerApplication({
      seed: 20261208,
      saveStore: createSaveStore(),
      onPersistenceError: (error) => logger.warn('High score persistence failed.', error),
    });

    const input = new BrowserInputController({
      keyboard: {},
      pointer: { target: parent },
      touch: { target: parent },
      gamepad: {},
    });
    scope.defer(() => input.dispose());
    const audio = await createAudio(scope);
    signal?.throwIfAborted();
    let unlockAudio: (() => void) | undefined;
    if (audio.backend) {
      unlockAudio = () => {
        void audio.backend
          ?.unlock()
          .then(() => {
            window.removeEventListener('pointerdown', unlockAudio!);
            window.removeEventListener('keydown', unlockAudio!);
            unlockAudio = undefined;
          })
          .catch((error: unknown) =>
            logger.warn('Audio unlock will be retried after another user gesture.', error),
          );
      };
      scope.defer(() => {
        if (!unlockAudio) return;
        window.removeEventListener('pointerdown', unlockAudio);
        window.removeEventListener('keydown', unlockAudio);
        unlockAudio = undefined;
      });
      window.addEventListener('pointerdown', unlockAudio);
      window.addEventListener('keydown', unlockAudio);
    }

    const sceneFlow = new SceneManager();
    scope.defer(() => sceneFlow.shutdown());
    sceneFlow.register({
      id: 'gameplay',
      enter: () => {
        application.start();
      },
    });
    await sceneFlow.start('gameplay');
    signal?.throwIfAborted();

    const activeRuntime = createPhaserRuntime({
      parent,
      width: 960,
      height: 540,
      backgroundColor: '#09111e',
      scenes: [new PlayScene(application, input, audio.manager)],
      signal,
    });
    let disposeRuntime: Dispose = () => activeRuntime.destroy();
    scope.defer(() => disposeRuntime());
    await activeRuntime.ready;
    signal?.throwIfAborted();
    const runtimeLifecycle = new RuntimeLifecycleController({
      runtime: activeRuntime,
      host: parent,
      canvas: activeRuntime.canvas,
      pauseWhenHidden: true,
      observeResize: true,
    });
    disposeRuntime = () => runtimeLifecycle.destroy();

    return {
      runtime: activeRuntime,
      restart() {
        if (scope.isDisposed || activeRuntime.state === 'destroyed') return;
        const resumeAfterRestart = activeRuntime.state === 'running';
        if (resumeAfterRestart) runtimeLifecycle?.pause();
        void sceneFlow
          .restart()
          .then(() => {
            if (scope.isDisposed) return;
            activeRuntime.game.scene.getScene('play').scene.restart();
            if (resumeAfterRestart) runtimeLifecycle?.resume();
          })
          .catch((error: unknown) => {
            if (resumeAfterRestart && !scope.isDisposed) runtimeLifecycle?.resume();
            logger.error('Failed to restart the gameplay scene.', error);
          });
      },
      pause: () => runtimeLifecycle?.pause(),
      resume: () => runtimeLifecycle?.resume(),
    };
  });
  return { ...composition.value, destroy: composition.dispose };
}
