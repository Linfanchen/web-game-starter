import { describe, expect, it } from 'vitest';
import { FrameMetrics } from './frame-metrics.js';
describe('FrameMetrics', () => {
  it('bounds samples and reports recent dropped time', () => {
    const metrics = new FrameMetrics(2);
    metrics.record(100, 90, 10);
    metrics.record(10, 2, 0);
    metrics.record(20, 4, 5);
    expect(metrics.snapshot()).toEqual({
      samples: 2,
      fps: 2000 / 30,
      p95FrameMs: 20,
      p95SimulationMs: 4,
      droppedSimulationMs: 5,
    });
  });
});
