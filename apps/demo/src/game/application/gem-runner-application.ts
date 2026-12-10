import type { SaveStorePort } from '@wgs/contracts';
import {
  GemRunnerModel,
  type GameBounds,
  type GemRunnerSnapshot,
  type GemRunnerUpdate,
  type Vector2,
} from '../domain/gem-runner-model.js';

interface GemRunnerSave {
  readonly highScore: number;
}

export interface GemRunnerApplicationOptions {
  readonly seed: number;
  readonly saveStore?: SaveStorePort;
  readonly onPersistenceError?: (error: unknown) => void;
}

const SAVE_KEY = 'web-game-starter.demo.save';
const SAVE_VERSION = 1;

/** Coordinates the pure game model with persistence; contains no rendering or engine code. */
export class GemRunnerApplication {
  private model?: GemRunnerModel;

  constructor(private readonly options: GemRunnerApplicationOptions) {}

  start(): GemRunnerSnapshot {
    const highScore = this.loadHighScore();
    this.model = new GemRunnerModel(this.options.seed, highScore);
    return this.model.snapshot();
  }

  update(direction: Vector2, deltaSeconds: number, bounds: GameBounds): GemRunnerUpdate {
    const model = this.requireModel();
    const result = model.update(direction, deltaSeconds, bounds);
    if (result.highScoreChanged) this.persistHighScore(result.snapshot.highScore);
    return result;
  }

  snapshot(): GemRunnerSnapshot {
    return this.requireModel().snapshot();
  }

  private loadHighScore(): number {
    try {
      const saved = this.options.saveStore?.load<GemRunnerSave>(SAVE_KEY, SAVE_VERSION);
      return typeof saved?.highScore === 'number' && Number.isFinite(saved.highScore)
        ? Math.max(0, Math.floor(saved.highScore))
        : 0;
    } catch (error) {
      this.options.onPersistenceError?.(error);
      return 0;
    }
  }

  private persistHighScore(highScore: number): void {
    try {
      this.options.saveStore?.save<GemRunnerSave>(SAVE_KEY, { highScore }, SAVE_VERSION);
    } catch (error) {
      this.options.onPersistenceError?.(error);
    }
  }

  private requireModel(): GemRunnerModel {
    if (!this.model)
      throw new Error('GemRunnerApplication.start() must be called before gameplay updates.');
    return this.model;
  }
}
