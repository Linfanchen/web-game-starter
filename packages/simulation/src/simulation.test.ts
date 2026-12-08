import { describe, expect, it } from 'vitest';
import { FixedStepLoop, SeededRandom } from './index.js';

describe('FixedStepLoop', () => {
  it('executes deterministic fixed-size updates', () => {
    const loop = new FixedStepLoop({ stepMs: 10, maxStepsPerFrame: 10 });
    const deltas: number[] = [];
    const result = loop.advance(25, (delta) => deltas.push(delta));

    expect(deltas).toEqual([0.01, 0.01]);
    expect(result.steps).toBe(2);
    expect(result.alpha).toBeCloseTo(0.5);
  });

  it('caps catch-up work and reports discarded time', () => {
    const loop = new FixedStepLoop({
      stepMs: 10,
      maxFrameMs: 100,
      maxStepsPerFrame: 2,
    });
    const result = loop.advance(500, () => undefined);

    expect(result.steps).toBe(2);
    expect(result.droppedMs).toBeGreaterThan(0);
  });
});

describe('SeededRandom', () => {
  it('produces the same sequence for the same seed', () => {
    const a = new SeededRandom(1234);
    const b = new SeededRandom(1234);
    expect(Array.from({ length: 8 }, () => a.next())).toEqual(
      Array.from({ length: 8 }, () => b.next()),
    );
  });
});

describe('simulation input validation', () => {
  it('rejects invalid fixed-step configuration and random bounds', () => {
    expect(() => new FixedStepLoop({ stepMs: Number.NaN })).toThrow('stepMs');
    expect(() => new FixedStepLoop({ maxStepsPerFrame: 1.5 })).toThrow('maxStepsPerFrame');
    expect(() => new SeededRandom(Number.NaN)).toThrow('Seed');
    expect(() => new SeededRandom(1).nextInt(0.5, 2)).toThrow('safe integers');
  });
});

it('tracks total simulation ticks and resets the tick counter', () => {
  const loop = new FixedStepLoop({ stepMs: 10, maxStepsPerFrame: 10 });
  expect(loop.advance(25, () => undefined).totalTicks).toBe(2);
  expect(loop.advance(10, () => undefined).totalTicks).toBe(3);
  expect(loop.totalTicks).toBe(3);
  loop.reset();
  expect(loop.totalTicks).toBe(0);
});
