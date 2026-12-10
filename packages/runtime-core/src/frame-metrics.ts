export interface FrameMetricsSnapshot {
  readonly samples: number;
  readonly fps: number;
  readonly p95FrameMs: number;
  readonly p95SimulationMs: number;
  readonly droppedSimulationMs: number;
}

/** Bounded rolling samples; query snapshots outside the hot path. */
export class FrameMetrics {
  private readonly frames: number[] = [];
  private readonly costs: number[] = [];
  private readonly dropped: number[] = [];
  private cursor = 0;
  constructor(private readonly capacity = 240) {
    if (!Number.isSafeInteger(capacity) || capacity < 1)
      throw new Error('Invalid sample capacity.');
  }
  record(frameMs: number, simulationMs: number, droppedMs = 0): void {
    if (![frameMs, simulationMs, droppedMs].every((n) => Number.isFinite(n) && n >= 0)) return;
    this.frames[this.cursor] = frameMs;
    this.costs[this.cursor] = simulationMs;
    this.dropped[this.cursor] = droppedMs;
    this.cursor = (this.cursor + 1) % this.capacity;
  }
  snapshot(): FrameMetricsSnapshot {
    const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
    const p95 = (values: number[]) =>
      [...values].sort((a, b) => a - b)[Math.ceil(values.length * 0.95) - 1] ?? 0;
    const elapsed = sum(this.frames);
    return {
      samples: this.frames.length,
      fps: elapsed ? (this.frames.length * 1000) / elapsed : 0,
      p95FrameMs: p95(this.frames),
      p95SimulationMs: p95(this.costs),
      droppedSimulationMs: sum(this.dropped),
    };
  }
}
