import { describe, expect, it } from 'vitest';
import { budgetWarnings, distribution, summarize, type BrowserSamples } from './metrics.js';

const fixture = (): BrowserSamples => ({
  durationMs: 2000,
  frameIntervalsMs: Array<number>(120).fill(16.67),
  clickToTwoRafMs: [25, 30],
  longTasks: [],
  towerFrames: [],
  truncated: false,
  visibilityChanges: 0,
  longTasksSupported: true,
});
describe('performance reports', () => {
  it('reports browser long-animation-frame attribution separately from scene CPU measurements', () => {
    const samples = fixture();
    samples.longAnimationFramesSupported = true;
    samples.longAnimationFrames = [
      {
        startTime: 10,
        duration: 120,
        blockingDuration: 70,
        renderStart: 15,
        styleAndLayoutStart: 115,
        scripts: [
          {
            duration: 100,
            forcedStyleAndLayoutDuration: 10,
            invoker: 'raf',
            invokerType: 'user-callback',
            sourceURL: 'game.js',
            sourceFunctionName: 'step',
            sourceCharPosition: 0,
          },
        ],
      },
    ];
    expect(summarize(samples).longAnimationFrames).toMatchObject({
      supported: true,
      durations: { samples: 1, p95: 120 },
      blockingTotalMs: 70,
      scriptTotalMs: 100,
      forcedStyleAndLayoutMs: 10,
    });
  });
  it('uses nearest-rank percentiles without mutating raw observations or inventing empty values', () => {
    const data = [4, 1, 3, 2];
    expect(distribution(data)).toMatchObject({
      samples: 4,
      mean: 2.5,
      p50: 2,
      p95: 4,
      p99: 4,
      max: 4,
    });
    expect(data).toEqual([4, 1, 3, 2]);
    expect(distribution([])).toMatchObject({ samples: 0, p95: null, mean: null });
    expect(() => distribution([NaN])).toThrow();
  });
  it('rejects background, truncated and insufficient samples instead of publishing misleading passes', () => {
    for (const change of [
      { truncated: true },
      { visibilityChanges: 1 },
      { frameIntervalsMs: [] },
      { clickToTwoRafMs: [] },
    ])
      expect(() => summarize({ ...fixture(), ...change })).toThrow();
  });
  it('keeps non-advancing frames out of simulation costs and accounts for actual dropped time', () => {
    const samples = fixture();
    const frame = {
      durationMs: 2,
      simulationMs: 1,
      steps: 1,
      droppedSimulationMs: 0,
      enemies: 5,
      towers: 3,
      projectiles: 2,
      effects: 1,
      shots: 10,
      tick: 1,
      phase: 'running',
      replaying: false,
    };
    samples.towerFrames = [
      frame,
      { ...frame, steps: 0, simulationMs: 0.1 },
      { ...frame, phase: 'planning', simulationMs: 100, droppedSimulationMs: 15 },
    ];
    const summary = summarize(samples);
    expect(summary.tower).toMatchObject({
      activeFrames: 2,
      advancingSimulationMs: { samples: 1, p95: 1 },
      droppedSimulationMs: 15,
      peakEnemies: 5,
    });
    expect(budgetWarnings(summary)).toEqual(['dropped simulation ms: 15 > 0']);
  });
  it('reports performance violations and unsupported APIs separately from functional success', () => {
    expect(budgetWarnings(summarize(fixture()))).toEqual([]);
    const samples = fixture();
    samples.frameIntervalsMs = Array<number>(120).fill(50);
    samples.longTasksSupported = false;
    const warnings = budgetWarnings(summarize(samples));
    expect(warnings).toContain('frame p95 ms: 50 > 35');
    expect(warnings).toContain('Long Tasks API unavailable; coverage incomplete.');
  });
});
