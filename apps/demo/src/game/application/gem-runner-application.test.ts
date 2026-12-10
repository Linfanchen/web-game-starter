import { describe, expect, it, vi } from 'vitest';
import { MemoryStorage } from '@wgs/testkit';
import { LocalSaveStore } from '@wgs/persistence';
import { GemRunnerApplication } from './gem-runner-application.js';

describe('GemRunnerApplication', () => {
  it('loads the saved high score when a game session starts', () => {
    const storage = new MemoryStorage();
    const saveStore = new LocalSaveStore(storage);
    saveStore.save('web-game-starter.demo.save', { highScore: 18 }, 1);
    const application = new GemRunnerApplication({ seed: 1234, saveStore });
    expect(application.start().highScore).toBe(18);
  });

  it('persists a new high score without exposing persistence to the Domain model', () => {
    const storage = new MemoryStorage();
    const application = new GemRunnerApplication({
      seed: 1234,
      saveStore: new LocalSaveStore(storage),
    });
    const initial = application.start();
    const direction = {
      x: initial.gem.x - initial.player.x,
      y: initial.gem.y - initial.player.y,
    };
    const distance = Math.hypot(direction.x, direction.y);
    const result = application.update(direction, distance / 250, { width: 960, height: 540 });

    expect(result.scoreChanged).toBe(true);
    expect(result.highScoreChanged).toBe(true);
    expect(storage.getItem('web-game-starter.demo.save')).not.toBeNull();
  });

  it('reports persistence errors without stopping gameplay', () => {
    const onPersistenceError = vi.fn();
    const application = new GemRunnerApplication({
      seed: 1234,
      saveStore: {
        save: () => {
          throw new Error('storage unavailable');
        },
        load: () => null,
        remove: () => undefined,
      },
      onPersistenceError,
    });
    const initial = application.start();
    const direction = {
      x: initial.gem.x - initial.player.x,
      y: initial.gem.y - initial.player.y,
    };
    const distance = Math.hypot(direction.x, direction.y);
    const result = application.update(direction, distance / 250, { width: 960, height: 540 });

    expect(result.snapshot.score).toBe(1);
    expect(onPersistenceError).toHaveBeenCalledTimes(1);
  });
});
