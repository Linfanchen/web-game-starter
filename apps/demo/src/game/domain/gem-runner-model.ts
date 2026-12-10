import { SeededRandom } from '@wgs/simulation';

export interface Vector2 {
  readonly x: number;
  readonly y: number;
}

export interface GameBounds {
  readonly width: number;
  readonly height: number;
}

export interface GemRunnerSnapshot {
  readonly player: Vector2;
  readonly gem: Vector2;
  readonly score: number;
  readonly highScore: number;
}

export interface GemRunnerUpdate {
  readonly snapshot: GemRunnerSnapshot;
  readonly scoreChanged: boolean;
  readonly highScoreChanged: boolean;
}

/** Pure gameplay model. It has no Phaser, DOM, browser-storage or rendering dependency. */
export class GemRunnerModel {
  private player: { x: number; y: number };
  private gem: { x: number; y: number };
  private score = 0;
  private highScore: number;
  private readonly random: SeededRandom;

  constructor(seed: number, highScore = 0) {
    this.random = new SeededRandom(seed);
    this.highScore = Math.max(0, Math.floor(highScore));
    this.player = { x: 480, y: 270 };
    this.gem = { x: 0, y: 0 };
    this.spawnGem({ width: 960, height: 540 });
  }

  update(direction: Vector2, deltaSeconds: number, bounds: GameBounds): GemRunnerUpdate {
    if (!Number.isFinite(deltaSeconds) || deltaSeconds < 0) {
      throw new Error('deltaSeconds must be a finite non-negative number.');
    }
    if (bounds.width <= 0 || bounds.height <= 0) {
      throw new Error('Game bounds must have positive width and height.');
    }

    const magnitude = Math.hypot(direction.x, direction.y);
    const normalizedX = magnitude > 0 ? direction.x / magnitude : 0;
    const normalizedY = magnitude > 0 ? direction.y / magnitude : 0;
    const speed = 250;
    const margin = 20;

    this.player.x = this.clamp(
      this.player.x + normalizedX * speed * deltaSeconds,
      margin,
      bounds.width - margin,
    );
    this.player.y = this.clamp(
      this.player.y + normalizedY * speed * deltaSeconds,
      margin + 20,
      bounds.height - margin,
    );

    const collected = Math.hypot(this.player.x - this.gem.x, this.player.y - this.gem.y) < 25;
    let highScoreChanged = false;
    if (collected) {
      this.score += 1;
      if (this.score > this.highScore) {
        this.highScore = this.score;
        highScoreChanged = true;
      }
      this.spawnGem(bounds);
    }

    return {
      snapshot: this.snapshot(),
      scoreChanged: collected,
      highScoreChanged,
    };
  }

  snapshot(): GemRunnerSnapshot {
    return {
      player: { ...this.player },
      gem: { ...this.gem },
      score: this.score,
      highScore: this.highScore,
    };
  }

  private spawnGem(bounds: GameBounds): void {
    const margin = 36;
    const availableWidth = Math.max(1, bounds.width - margin * 2);
    const availableHeight = Math.max(1, bounds.height - margin * 2 - 72);
    this.gem = {
      x: margin + this.random.next() * availableWidth,
      y: margin + 48 + this.random.next() * availableHeight,
    };
  }

  private clamp(value: number, min: number, max: number): number {
    return Math.min(Math.max(value, min), Math.max(min, max));
  }
}
