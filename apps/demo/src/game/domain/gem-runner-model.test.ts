import { describe, expect, it } from 'vitest';
import { GemRunnerModel } from './gem-runner-model.js';

describe('GemRunnerModel', () => {
  it('is deterministic for the same seed', () => {
    const a = new GemRunnerModel(1234);
    const b = new GemRunnerModel(1234);
    expect(a.snapshot()).toEqual(b.snapshot());
  });

  it('moves independently of the rendering engine and clamps to bounds', () => {
    const model = new GemRunnerModel(1234);
    const result = model.update({ x: -1, y: 0 }, 10, { width: 960, height: 540 });
    expect(result.snapshot.player.x).toBe(20);
  });

  it('starts each new model with a clean score while preserving supplied best score', () => {
    const model = new GemRunnerModel(1234, 25);
    expect(model.snapshot()).toMatchObject({ score: 0, highScore: 25 });
  });
});
