import './styles.css';
import { composeResources } from '@wgs/kernel';
import { mountBrowserGame } from '@wgs/runtime-core';
import { createDemoGame } from './game/create-game.js';

const gameContainer = document.querySelector<HTMLElement>('#game-container');
const loadingState = document.querySelector<HTMLElement>('.loading-state');
const restartButton = document.querySelector<HTMLButtonElement>('#restart-button');
const pauseButton = document.querySelector<HTMLButtonElement>('#pause-button');

const gameHost = gameContainer;
if (!gameHost) throw new Error('Missing #game-container element.');

async function bootstrap(signal: AbortSignal): Promise<() => Promise<void>> {
  const composition = await composeResources(async (scope) => {
    const game = await createDemoGame(gameHost!, signal);
    scope.defer(() => game.destroy());
    signal.throwIfAborted();
    loadingState?.remove();

    restartButton?.addEventListener('click', game.restart);
    const onPause = () => {
      if (!pauseButton) return;
      const isPaused = pauseButton.dataset.paused === 'true';
      if (isPaused) {
        game.resume();
        pauseButton.dataset.paused = 'false';
        pauseButton.textContent = 'Pause';
      } else {
        game.pause();
        pauseButton.dataset.paused = 'true';
        pauseButton.textContent = 'Resume';
      }
    };
    pauseButton?.addEventListener('click', onPause);
    scope.defer(() => {
      restartButton?.removeEventListener('click', game.restart);
      pauseButton?.removeEventListener('click', onPause);
    });
  });
  return composition.dispose;
}

void mountBrowserGame(bootstrap, { hot: import.meta.hot }).catch((error: unknown) => {
  console.error('Failed to initialize Web Game Starter demo.', error);
  if (loadingState) {
    loadingState.textContent = 'Unable to start the game. Check the browser console.';
    loadingState.setAttribute('role', 'alert');
  }
});
