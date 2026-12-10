// Installed before navigation by the runner. No game state or simulation driver is exposed.
(() => {
  const limit = 20000;
  let active = false;
  let generation = 0;
  let start = 0;
  let previous: number | undefined;
  type BrowserSamples = ReturnType<Window['__wgsPerformance']['stop']>;
  let samples: BrowserSamples;
  const push = <T>(array: T[], value: T) => {
    if (array.length >= limit) samples.truncated = true;
    else array.push(value);
  };
  const accept = (entries: PerformanceEntry[]) => {
    for (const entry of entries) {
      if (!active || entry.startTime < start) continue;
      if (entry.entryType === 'longtask')
        push(samples.longTasks, { startTime: entry.startTime - start, duration: entry.duration });
      if (entry.entryType === 'long-animation-frame') {
        const frame = entry as PerformanceEntry & {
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
        };
        push(samples.longAnimationFrames!, {
          startTime: entry.startTime - start,
          duration: entry.duration,
          blockingDuration: frame.blockingDuration,
          renderStart: frame.renderStart ? frame.renderStart - start : 0,
          styleAndLayoutStart: frame.styleAndLayoutStart ? frame.styleAndLayoutStart - start : 0,
          scripts: frame.scripts.map((script) => ({
            duration: script.duration,
            forcedStyleAndLayoutDuration: script.forcedStyleAndLayoutDuration,
            invoker: script.invoker,
            invokerType: script.invokerType,
            sourceURL: script.sourceURL,
            sourceFunctionName: script.sourceFunctionName,
            sourceCharPosition: script.sourceCharPosition,
          })),
        });
      }
      if (entry.entryType === 'measure' && entry.name === 'waypoint.frame') {
        const detail: unknown = (entry as PerformanceMeasure).detail;
        if (!detail || typeof detail !== 'object') throw new Error('Missing tower frame detail.');
        const data = detail as Record<string, unknown>;
        for (const key of [
          'simulationMs',
          'steps',
          'droppedSimulationMs',
          'tick',
          'enemies',
          'towers',
          'projectiles',
          'effects',
          'shots',
        ])
          if (typeof data[key] !== 'number' || !Number.isFinite(data[key]) || data[key] < 0)
            throw new Error(`Invalid tower measurement: ${key}`);
        if (typeof data.phase !== 'string' || typeof data.replaying !== 'boolean')
          throw new Error('Invalid tower measurement state.');
        push(samples.towerFrames, {
          durationMs: entry.duration,
          ...data,
        } as BrowserSamples['towerFrames'][number]);
      }
      if (entry.entryType === 'measure' && entry.name === 'waypoint.engine-frame') {
        const detail: unknown = (entry as PerformanceMeasure).detail;
        if (!detail || typeof detail !== 'object') throw new Error('Missing engine frame detail.');
        const data = detail as Record<string, unknown>;
        if (
          typeof data.beforeRenderMs !== 'number' ||
          typeof data.renderMs !== 'number' ||
          !Number.isFinite(data.beforeRenderMs) ||
          !Number.isFinite(data.renderMs) ||
          data.beforeRenderMs < 0 ||
          data.renderMs < 0 ||
          typeof data.phase !== 'string' ||
          typeof data.replaying !== 'boolean'
        )
          throw new Error('Invalid engine phase timing.');
        push(samples.engineFrames!, {
          durationMs: entry.duration,
          beforeRenderMs: data.beforeRenderMs,
          renderMs: data.renderMs,
          phase: data.phase,
          replaying: data.replaying,
        });
      }
    }
    performance.clearMeasures('waypoint.frame');
    performance.clearMeasures('waypoint.engine-frame');
  };
  const longTasksSupported = PerformanceObserver.supportedEntryTypes.includes('longtask');
  const longAnimationFramesSupported =
    PerformanceObserver.supportedEntryTypes.includes('long-animation-frame');
  const observer = new PerformanceObserver((list) => accept(list.getEntries()));
  observer.observe({
    entryTypes: [
      'measure',
      ...(longTasksSupported ? ['longtask'] : []),
      ...(longAnimationFramesSupported ? ['long-animation-frame'] : []),
    ],
  });
  const frame = (timestamp: number) => {
    if (active) {
      if (previous !== undefined) push(samples.frameIntervalsMs, timestamp - previous);
      previous = timestamp;
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  document.addEventListener('visibilitychange', () => {
    if (active) samples.visibilityChanges++;
  });
  document.addEventListener(
    'click',
    () => {
      if (!active) return;
      const timestamp = performance.now();
      const token = generation;
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (active && token === generation)
            push(samples.clickToTwoRafMs, performance.now() - timestamp);
        }),
      );
    },
    true,
  );
  window.__wgsPerformance = {
    start() {
      observer.takeRecords();
      performance.clearMeasures('waypoint.frame');
      performance.clearMeasures('waypoint.engine-frame');
      generation++;
      start = performance.now();
      performance.clearMarks('wgs.profile.start');
      performance.clearMarks('wgs.profile.end');
      performance.mark('wgs.profile.start');
      previous = undefined;
      samples = {
        durationMs: 0,
        frameIntervalsMs: [],
        clickToTwoRafMs: [],
        longTasks: [],
        towerFrames: [],
        engineFrames: [],
        visibilityChanges: document.hidden ? 1 : 0,
        truncated: false,
        longTasksSupported,
        longAnimationFramesSupported,
        longAnimationFrames: [],
      };
      active = true;
    },
    stop() {
      accept(observer.takeRecords());
      samples.durationMs = performance.now() - start;
      performance.mark('wgs.profile.end');
      active = false;
      return samples;
    },
  };
})();
