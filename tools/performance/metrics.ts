export interface TowerFrame {
  durationMs: number;
  simulationMs: number;
  steps: number;
  droppedSimulationMs: number;
  enemies: number;
  towers: number;
  projectiles: number;
  effects: number;
  shots: number;
  tick: number;
  phase: string;
  replaying: boolean;
}
export interface BrowserSamples {
  durationMs: number;
  frameIntervalsMs: number[];
  clickToTwoRafMs: number[];
  longTasks: { startTime: number; duration: number }[];
  towerFrames: TowerFrame[];
  engineFrames?: {
    durationMs: number;
    beforeRenderMs: number;
    renderMs: number;
    phase: string;
    replaying: boolean;
  }[];
  visibilityChanges: number;
  truncated: boolean;
  longTasksSupported: boolean;
  longAnimationFramesSupported?: boolean;
  longAnimationFrames?: {
    startTime: number;
    duration: number;
    blockingDuration: number;
    renderStart: number;
    styleAndLayoutStart: number;
    scripts: {
      duration: number;
      forcedStyleAndLayoutDuration: number;
      invoker: string;
      invokerType: string;
      sourceURL: string;
      sourceFunctionName: string;
      sourceCharPosition: number;
    }[];
  }[];
}
export interface BrowserProbe {
  start(): void;
  stop(): BrowserSamples;
}
declare global {
  interface Window {
    __wgsPerformance: BrowserProbe;
  }
}

export function distribution(values: readonly number[]) {
  if (values.some((value) => !Number.isFinite(value) || value < 0))
    throw new Error('Performance samples must be finite and non-negative.');
  const sorted = [...values].sort((a, b) => a - b);
  const percentile = (p: number) => sorted[Math.max(0, Math.ceil(sorted.length * p) - 1)] ?? null;
  return {
    samples: sorted.length,
    mean: sorted.length ? sorted.reduce((a, b) => a + b, 0) / sorted.length : null,
    p50: percentile(0.5),
    p95: percentile(0.95),
    p99: percentile(0.99),
    max: sorted.at(-1) ?? null,
  };
}

export function summarize(samples: BrowserSamples) {
  if (samples.truncated || samples.visibilityChanges || samples.durationMs <= 0)
    throw new Error('Invalid measurement window: truncated, hidden or empty.');
  if (samples.frameIntervalsMs.length < 60 || samples.clickToTwoRafMs.length < 1)
    throw new Error('Insufficient frame/input samples; the scenario did not run.');
  const active = samples.towerFrames.filter(
    (frame) => frame.phase === 'running' || frame.replaying,
  );
  const advancing = active.filter((frame) => frame.steps > 0);
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
  const peak = (key: 'enemies' | 'towers' | 'projectiles' | 'effects' | 'shots') =>
    Math.max(0, ...samples.towerFrames.map((frame) => frame[key]));
  return {
    durationMs: samples.durationMs,
    frames: distribution(samples.frameIntervalsMs),
    meanRafHz: (1000 * samples.frameIntervalsMs.length) / sum(samples.frameIntervalsMs),
    over33MsPercent:
      (100 * samples.frameIntervalsMs.filter((ms) => ms > 33.34).length) /
      samples.frameIntervalsMs.length,
    clickToTwoRafMs: distribution(samples.clickToTwoRafMs),
    longTasksSupported: samples.longTasksSupported,
    longTasks: distribution(samples.longTasks.map((entry) => entry.duration)),
    longTaskTotalMs: sum(samples.longTasks.map((entry) => entry.duration)),
    longAnimationFrames: {
      supported: samples.longAnimationFramesSupported ?? false,
      durations: distribution((samples.longAnimationFrames ?? []).map((frame) => frame.duration)),
      blockingTotalMs: sum(
        (samples.longAnimationFrames ?? []).map((frame) => frame.blockingDuration),
      ),
      scriptTotalMs: sum(
        (samples.longAnimationFrames ?? []).flatMap((frame) =>
          frame.scripts.map((script) => script.duration),
        ),
      ),
      forcedStyleAndLayoutMs: sum(
        (samples.longAnimationFrames ?? []).flatMap((frame) =>
          frame.scripts.map((script) => script.forcedStyleAndLayoutDuration),
        ),
      ),
    },
    engine:
      (samples.engineFrames?.length ?? 0) > 0
        ? {
            samples: samples.engineFrames!.length,
            activeFrames: samples.engineFrames!.filter(
              (frame) => frame.phase === 'running' || frame.replaying,
            ).length,
            totalMs: distribution(samples.engineFrames!.map((frame) => frame.durationMs)),
            beforeRenderMs: distribution(
              samples.engineFrames!.map((frame) => frame.beforeRenderMs),
            ),
            renderMs: distribution(samples.engineFrames!.map((frame) => frame.renderMs)),
          }
        : null,
    tower: samples.towerFrames.length
      ? {
          activeFrames: active.length,
          activeUpdateMs: distribution(active.map((frame) => frame.durationMs)),
          advancingSimulationMs: distribution(advancing.map((frame) => frame.simulationMs)),
          simulationSteps: sum(samples.towerFrames.map((frame) => frame.steps)),
          droppedSimulationMs: sum(samples.towerFrames.map((frame) => frame.droppedSimulationMs)),
          peakEnemies: peak('enemies'),
          peakTowers: peak('towers'),
          peakProjectiles: peak('projectiles'),
          peakEffects: peak('effects'),
          shots: peak('shots'),
        }
      : null,
  };
}
export type Summary = ReturnType<typeof summarize>;

// Initial review targets for this reference workload, not CI/device certification.
export const budgets = {
  frameP95Ms: 35,
  over33MsPercent: 5,
  clickToTwoRafP95Ms: 75,
  longTaskMaxMs: 250,
  towerUpdateP95Ms: 8,
  towerSimulationP95Ms: 4,
  droppedSimulationMs: 0,
};
export function budgetWarnings(summary: Summary): string[] {
  const checks: [string, number | null, number][] = [
    ['frame p95 ms', summary.frames.p95, budgets.frameP95Ms],
    ['frames over 33.34 ms %', summary.over33MsPercent, budgets.over33MsPercent],
    ['click-to-two-rAF p95 ms', summary.clickToTwoRafMs.p95, budgets.clickToTwoRafP95Ms],
    ['long-task max ms', summary.longTasks.max ?? 0, budgets.longTaskMaxMs],
  ];
  if (summary.tower)
    checks.push(
      ['active scene update p95 ms', summary.tower.activeUpdateMs.p95, budgets.towerUpdateP95Ms],
      [
        'advancing simulation p95 ms',
        summary.tower.advancingSimulationMs.p95,
        budgets.towerSimulationP95Ms,
      ],
      ['dropped simulation ms', summary.tower.droppedSimulationMs, budgets.droppedSimulationMs],
    );
  const result = checks
    .filter(([, value, limit]) => value === null || value > limit)
    .map(([label, value, limit]) => `${label}: ${value} > ${limit}`);
  if (!summary.longTasksSupported) result.push('Long Tasks API unavailable; coverage incomplete.');
  return result;
}
