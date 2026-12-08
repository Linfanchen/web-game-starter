export interface FixedStepOptions {
  readonly stepMs?: number;
  readonly maxFrameMs?: number;
  readonly maxStepsPerFrame?: number;
}

export interface FixedStepResult {
  readonly steps: number;
  readonly alpha: number;
  readonly droppedMs: number;
  readonly totalTicks: number;
}

/** Accumulates render-frame time and advances gameplay with bounded fixed steps. */
export class FixedStepLoop {
  readonly stepMs: number;
  private readonly maxFrameMs: number;
  private readonly maxStepsPerFrame: number;
  private accumulator = 0;
  private tickCount = 0;

  constructor(options: FixedStepOptions = {}) {
    this.stepMs = options.stepMs ?? 1000 / 60;
    this.maxFrameMs = options.maxFrameMs ?? 250;
    this.maxStepsPerFrame = options.maxStepsPerFrame ?? 5;

    if (!Number.isFinite(this.stepMs) || this.stepMs <= 0) {
      throw new Error('stepMs must be a finite number greater than zero.');
    }
    if (!Number.isFinite(this.maxFrameMs) || this.maxFrameMs <= 0) {
      throw new Error('maxFrameMs must be a finite number greater than zero.');
    }
    if (!Number.isInteger(this.maxStepsPerFrame) || this.maxStepsPerFrame < 1) {
      throw new Error('maxStepsPerFrame must be a positive integer.');
    }
  }

  advance(frameDeltaMs: number, update: (fixedDeltaSeconds: number) => void): FixedStepResult {
    if (!Number.isFinite(frameDeltaMs) || frameDeltaMs < 0) {
      throw new Error('frameDeltaMs must be a finite non-negative number.');
    }

    let droppedMs = Math.max(0, frameDeltaMs - this.maxFrameMs);
    this.accumulator += Math.min(frameDeltaMs, this.maxFrameMs);

    let steps = 0;
    while (this.accumulator + Number.EPSILON >= this.stepMs && steps < this.maxStepsPerFrame) {
      this.accumulator -= this.stepMs;
      update(this.stepMs / 1000);
      steps += 1;
      this.tickCount += 1;
    }

    // Avoid the spiral of death after a long stall; retain only the interpolation remainder.
    if (this.accumulator >= this.stepMs) {
      const remainder = this.accumulator % this.stepMs;
      droppedMs += this.accumulator - remainder;
      this.accumulator = remainder;
    }

    return {
      steps,
      alpha: Math.min(1, Math.max(0, this.accumulator / this.stepMs)),
      droppedMs,
      totalTicks: this.tickCount,
    };
  }

  get totalTicks(): number {
    return this.tickCount;
  }

  reset(): void {
    this.accumulator = 0;
    this.tickCount = 0;
  }
}
