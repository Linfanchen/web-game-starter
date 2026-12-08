import './styles.css';
import { createDemoGame } from './game/create-game.js';

const gameContainer = document.querySelector<HTMLElement>('#game-container');
const loadingState = document.querySelector<HTMLElement>('.loading-state');
const restartButton = document.querySelector<HTMLButtonElement>('#restart-button');
const pauseButton = document.querySelector<HTMLButtonElement>('#pause-button');

const gameHost = gameContainer;
if (!gameHost) throw new Error('Missing #game-container element.');

async function bootstrap(): Promise<void> {
  try {
    const game = await createDemoGame(gameHost!);
    loadingState?.remove();

    restartButton?.addEventListener('click', game.restart);
    pauseButton?.addEventListener('click', () => {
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
    });

    window.addEventListener(
      'beforeunload',
      () => {
        void game.destroy().catch((error: unknown) => {
          console.error('Failed to destroy the game runtime.', error);
        });
      },
      { once: true },
    );
  } catch (error) {
    console.error('Failed to initialize Web Game Starter demo.', error);
    if (loadingState) {
      loadingState.textContent = 'Unable to start the game. Check the browser console.';
      loadingState.setAttribute('role', 'alert');
    }
  }
}

void bootstrap();
