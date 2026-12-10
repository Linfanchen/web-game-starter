import type { TickInputRecord, TickInputSnapshot, TickInputState } from '@wgs/contracts';
import { ReplayPlayer, ReplayRecorder, type ReplayCommand, type ReplayDriver } from '@wgs/replay';
import { FixedStepLoop } from '@wgs/simulation';
import { describe, expect, it } from 'vitest';
import { InputManager, TickInputQueue, parseTickInputRecord, toTickInputRecord } from './index.js';

interface State {
  x: number;
  shots: number;
  input: TickInputState;
}
class Driver implements ReplayDriver<State, TickInputRecord> {
  readonly queue = new TickInputQueue();
  x = 0;
  shots = 0;
  private expected?: TickInputRecord;
  initialize(seed: number): void {
    this.queue.reset();
    this.x = seed % 3;
    this.shots = 0;
    this.expected = undefined;
  }
  getTick(): number {
    return this.queue.currentTick;
  }
  applyCommand(command: ReplayCommand<TickInputRecord>): void {
    const record = parseTickInputRecord(command.payload);
    if (record.tick !== command.tick) throw new Error('Replay input tick mismatch.');
    this.queue.enqueue(record.tick, record.transitions);
    this.expected = record;
  }
  step(): void {
    const frame = this.queue.consume(this.getTick() + 1);
    if (this.expected && JSON.stringify(frame.down) !== JSON.stringify(this.expected.down))
      throw new Error('Replay held-state mismatch.');
    this.apply(frame);
    this.expected = undefined;
  }
  apply(frame: TickInputSnapshot): void {
    if (frame.isDown('move.right')) this.x++;
    this.shots += frame.transitions.filter(
      (event) => event.action === 'confirm' && event.isDown,
    ).length;
  }
  capture(): State {
    return { x: this.x, shots: this.shots, input: this.queue.captureState() };
  }
  restore(state: State): void {
    this.x = state.x;
    this.shots = state.shots;
    this.queue.reset(state.input);
    this.expected = undefined;
  }
}

function runStampedInput(deltas: number[]) {
  const driver = new Driver();
  driver.initialize(42);
  const queue = driver.queue;
  queue.enqueue(1, [{ sequence: 1, action: 'move.right', isDown: true }]);
  queue.enqueue(2, [
    { sequence: 2, action: 'confirm', isDown: true },
    { sequence: 3, action: 'confirm', isDown: false },
  ]);
  queue.enqueue(4, [{ sequence: 4, action: 'move.right', isDown: false }]);
  queue.enqueue(6, [{ sequence: 5, action: 'confirm', isDown: true }]);
  queue.enqueue(7, [{ sequence: 6, action: 'confirm', isDown: false }]);
  const recorder = new ReplayRecorder<TickInputRecord>({
    seed: 42,
    gameVersion: 'tick-input-fixture-1',
  });
  const loop = new FixedStepLoop({ stepMs: 10, maxFrameMs: 100, maxStepsPerFrame: 5 });
  for (const delta of deltas)
    loop.advance(delta, () => {
      const frame = queue.consume(loop.totalTicks + 1);
      driver.apply(frame);
      recorder.record(frame.tick, 'input', toTickInputRecord(frame));
    });
  return { state: driver.capture(), log: recorder.seal() };
}

describe('tick input with fixed simulation and replay', () => {
  it('preserves a tap across zero-step frames and does not fire it again in a five-step render frame', () => {
    const input = new InputManager();
    const queue = new TickInputQueue();
    const loop = new FixedStepLoop({ stepMs: 10, maxStepsPerFrame: 5 });
    const frames: TickInputSnapshot[] = [];
    const advance = (delta: number) => {
      input.advanceFrame();
      queue.enqueue(loop.totalTicks + 1, input.poll().transitions);
      loop.advance(delta, () => frames.push(queue.consume(loop.totalTicks + 1)));
    };
    input.setActionState('keyboard', 'confirm', true);
    advance(4);
    expect(frames).toEqual([]);
    input.setActionState('keyboard', 'confirm', false);
    advance(6);
    expect(frames[0]!.wasPressed('confirm')).toBe(true);
    expect(frames[0]!.wasReleased('confirm')).toBe(true);
    advance(50);
    expect(frames).toHaveLength(6);
    expect(frames.filter((frame) => frame.wasPressed('confirm'))).toHaveLength(1);
    expect(frames.slice(1).every((frame) => frame.transitions.length === 0)).toBe(true);
  });

  it('produces identical tick records and final state for the same tick-stamped stream under different render grouping', () => {
    const reference = runStampedInput(Array<number>(8).fill(10));
    expect(reference.state).toEqual({
      x: 3,
      shots: 2,
      input: { tick: 8, down: [], lastSequence: 6 },
    });
    expect(runStampedInput([0, 20, 0, 50, 10])).toEqual(reference);
    expect(runStampedInput([50, 0, 20, 10])).toEqual(reference);
  });

  it('round-trips actual replay payloads and restores held input/sequence at an end-of-tick snapshot', () => {
    const reference = runStampedInput([0, 20, 50, 10]);
    const driver = new Driver();
    const player = new ReplayPlayer(
      JSON.parse(JSON.stringify(reference.log)) as typeof reference.log,
      driver,
    );
    player.advanceTo(3);
    expect(driver.queue.captureState()).toEqual({ tick: 3, down: ['move.right'], lastSequence: 3 });
    const recorder = new ReplayRecorder<TickInputRecord>({
      seed: 42,
      gameVersion: 'tick-input-fixture-1',
    });
    const snapshot = recorder.captureSnapshot(driver);
    player.advanceTo(8);
    expect(driver.capture()).toEqual(reference.state);
    player.advanceTo(8, snapshot);
    expect(driver.capture()).toEqual(reference.state);
  });

  it('keeps tick numbering contiguous when the simulation discards wall time', () => {
    const loop = new FixedStepLoop({ stepMs: 10, maxFrameMs: 100, maxStepsPerFrame: 2 });
    const queue = new TickInputQueue();
    queue.enqueue(1, [{ sequence: 1, action: 'confirm', isDown: true }]);
    const stalled = loop.advance(500, () => queue.consume(loop.totalTicks + 1));
    expect(stalled.droppedMs).toBe(480);
    expect(queue.currentTick).toBe(2);
    queue.enqueue(3, [{ sequence: 2, action: 'confirm', isDown: false }]);
    let released = false;
    loop.advance(10, () => {
      released = queue.consume(loop.totalTicks + 1).wasReleased('confirm');
    });
    expect(released).toBe(true);
    expect(queue.currentTick).toBe(loop.totalTicks);
  });
});
