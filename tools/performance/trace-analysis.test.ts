import { describe, expect, it } from 'vitest';
import {
  analyzeCpuProfile,
  analyzeTrace,
  type CpuProfile,
  type TraceEvent,
} from './trace-analysis.js';

const event = (name: string, ts: number, dur?: number): TraceEvent => ({
  name,
  ts: ts * 1000,
  dur: dur === undefined ? undefined : dur * 1000,
  ph: dur === undefined ? 'I' : 'X',
  pid: 1,
  tid: 2,
});
const envelope = (events: TraceEvent[]) => ({
  traceEvents: [event('wgs.profile.start', 0), ...events, event('wgs.profile.end', 100)],
});
describe('full-frame trace attribution', () => {
  it('normalizes out-of-order sample timestamps without inventing time or hiding the correction', () => {
    const frame = { functionName: 'work', url: '', lineNumber: -1, columnNumber: -1 };
    const summary = analyzeCpuProfile(
      {
        startTime: 0,
        endTime: 10000,
        nodes: [{ id: 1, callFrame: frame }],
        samples: [1, 1, 1],
        timeDeltas: [5000, -2000, 7000],
      },
      { startUs: 0, endUs: 10000 },
    );
    expect(summary.sampleWeightMs).toBe(10);
    expect(summary.timestampReorders).toBe(1);
  });
  it('partitions nested durations without summing inclusive parent and child costs', () => {
    const summary = analyzeTrace(
      envelope([
        event('RunTask', 0, 100),
        event('FunctionCall', 5, 45),
        event('Layout', 10, 20),
        event('Paint', 60, 10),
      ]),
    );
    expect(summary.mainThreadBusyMs).toBe(100);
    expect(summary.categoryExclusiveMs).toEqual({
      other: 45,
      script: 25,
      'style-layout': 20,
      'paint-composite': 10,
    });
    expect(summary.events.find((row) => row.name === 'FunctionCall')).toMatchObject({
      inclusiveMs: 45,
      exclusiveMs: 25,
    });
  });
  it('clips to user markers and ignores other renderer/worker threads', () => {
    const summary = analyzeTrace(
      envelope([
        event('RunTask', -20, 140),
        { ...event('Layout', 0, 100), tid: 3 },
        event('MinorGC', 40, 5),
      ]),
    );
    expect(summary.mainThreadBusyMs).toBe(100);
    expect(summary.categoryExclusiveMs).toEqual({ other: 95, gc: 5 });
  });
  it('accounts for overlapping spans once and preserves uninstrumented gaps', () => {
    const summary = analyzeTrace(envelope([event('FunctionCall', 0, 40), event('Layout', 20, 40)]));
    expect(summary.mainThreadBusyMs).toBe(60);
    expect(summary.idleOrUninstrumentedMs).toBe(40);
    expect(summary.categoryExclusiveMs).toEqual({ script: 20, 'style-layout': 40 });
  });
  it('supports synchronous begin/end events and rejects missing or duplicate markers', () => {
    const summary = analyzeTrace(
      envelope([
        { ...event('FunctionCall', 10), ph: 'B' },
        { ...event('FunctionCall', 20), ph: 'E' },
      ]),
    );
    expect(summary.categoryExclusiveMs).toEqual({ script: 10 });
    expect(() => analyzeTrace({ traceEvents: [] })).toThrow('marker');
    expect(() => analyzeTrace(envelope([event('wgs.profile.start', 10)]))).toThrow('marker');
    expect(() => analyzeTrace(envelope([]))).toThrow('duration');
  });
  it('weights sampled CPU leaf stacks within the same measurement window rather than treating inclusive stacks as separate costs', () => {
    const frame = (functionName: string) => ({
      functionName,
      url: 'http://127.0.0.1:4275/assets/game.js',
      lineNumber: 0,
      columnNumber: 0,
    });
    const profile: CpuProfile = {
      startTime: 0,
      endTime: 10000,
      nodes: [
        { id: 1, callFrame: frame('(root)'), children: [2] },
        { id: 2, callFrame: frame('render'), children: [3] },
        { id: 3, callFrame: frame('layoutRead') },
      ],
      samples: [2, 3, 3, 2],
      timeDeltas: [2000, 2000, 2000, 4000],
    };
    const summary = analyzeCpuProfile(profile, { startUs: 1000, endUs: 9000 });
    expect(summary.sampleWeightMs).toBe(8);
    expect(summary.hotspots[0]).toMatchObject({ weightMs: 4, sharePercent: 50 });
    const leaf = summary.hotspots.find((row) => row.frame.functionName === 'layoutRead')!;
    expect(leaf.stack.map((entry) => entry.functionName)).toEqual([
      'layoutRead',
      'render',
      '(root)',
    ]);
    expect(() =>
      analyzeCpuProfile(
        { ...profile, samples: [999], timeDeltas: [2000] },
        { startUs: 0, endUs: 9000 },
      ),
    ).toThrow('unknown');
  });
});
