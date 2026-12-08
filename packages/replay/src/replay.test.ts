import { describe, expect, it } from 'vitest';
import { ReplayPlayer, ReplayRecorder, type ReplayCommand, type ReplayDriver } from './replay.js';

interface State { tick: number; score: number }
class TestDriver implements ReplayDriver<State, { amount: number }> {
  state: State = { tick: 0, score: 0 };
  seed = 0;
  initialize(seed: number): void { this.seed = seed; }
  getTick(): number { return this.state.tick; }
  applyCommand(command: ReplayCommand<{ amount: number }>): void { this.state.score += command.payload.amount; }
  step(): void { this.state.tick += 1; }
  capture(): State { return { ...this.state }; }
  restore(state: State): void { this.state = { ...state }; }
}

describe('Replay', () => {
  it('records semantic commands and replays them at tick boundaries', () => {
    const recorder = new ReplayRecorder<{ amount: number }>({ gameVersion: '1.0.0', seed: 42 });
    recorder.record(2, 'score.add', { amount: 5 });
    recorder.record(4, 'score.add', { amount: 3 });
    const driver = new TestDriver();
    const player = new ReplayPlayer(recorder.toLog(), driver);
    expect(driver.seed).toBe(42);
    player.advanceTo(3);
    expect(driver.state).toEqual({ tick: 3, score: 5 });
    player.advanceTo(5);
    expect(driver.state).toEqual({ tick: 5, score: 8 });
  });

  it('restores an end-of-tick snapshot and continues after its tick', () => {
    const recorder = new ReplayRecorder<{ amount: number }>({ gameVersion: '1.0.0', seed: 42 });
    recorder.record(2, 'score.add', { amount: 5 });
    recorder.record(4, 'score.add', { amount: 3 });
    const driver = new TestDriver();
    const snapshot = { tick: 3, state: { tick: 3, score: 5 } };
    const player = new ReplayPlayer(recorder.toLog(), driver);
    player.advanceTo(5, snapshot);
    expect(driver.state).toEqual({ tick: 5, score: 8 });
  });

  it('rejects non-JSON payloads instead of silently changing them', () => {
    const recorder = new ReplayRecorder<{ amount: number }>({ gameVersion: '1.0.0', seed: 42 });
    expect(() => recorder.record(1, 'score.add', { amount: Number.NaN })).toThrow(/finite/i);
    expect(() => recorder.record(1, 'score.add', { amount: undefined as unknown as number })).toThrow(/undefined/i);
  });

  it('copies JSON command payloads so later caller mutation cannot change the log', () => {
    const recorder = new ReplayRecorder<{ amount: number }>({ gameVersion: '1.0.0', seed: 42 });
    const payload = { amount: 7 };
    recorder.record(1, 'score.add', payload);
    payload.amount = 99;
    expect(recorder.toLog().commands[0]?.payload.amount).toBe(7);
  });

  it('rejects skipped ticks and backwards playback without a snapshot', () => {
    const recorder = new ReplayRecorder({ gameVersion: '1.0.0', seed: 1 });
    const driver = new TestDriver();
    const player = new ReplayPlayer(recorder.toLog(), driver);
    player.advanceTo(3);
    expect(() => player.advanceTo(2)).toThrow(/backwards/i);
  });

  it('rejects a driver that does not advance exactly one tick', () => {
    const recorder = new ReplayRecorder({ gameVersion: '1.0.0', seed: 1 });
    const driver = new TestDriver();
    driver.step = () => { driver.state.tick += 2; };
    const player = new ReplayPlayer(recorder.toLog(), driver);
    expect(() => player.advanceTo(1)).toThrow(/exactly one tick/i);
  });
});
