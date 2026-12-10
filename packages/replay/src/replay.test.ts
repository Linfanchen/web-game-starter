import { describe, expect, it } from 'vitest';
import {
  decodeReplayLog,
  ReplayPlayer,
  ReplayRecorder,
  type ReplayCommand,
  type ReplayDriver,
} from './replay.js';

interface State {
  tick: number;
  score: number;
}
class TestDriver implements ReplayDriver<State, { amount: number }> {
  state: State = { tick: 0, score: 0 };
  seed = 0;
  initialize(seed: number): void {
    this.seed = seed;
  }
  getTick(): number {
    return this.state.tick;
  }
  applyCommand(command: ReplayCommand<{ amount: number }>): void {
    this.state.score += command.payload.amount;
  }
  step(): void {
    this.state.tick += 1;
  }
  capture(): State {
    return { ...this.state };
  }
  restore(state: State): void {
    this.state = { ...state };
  }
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
    expect(() =>
      recorder.record(1, 'score.add', { amount: undefined as unknown as number }),
    ).toThrow(/undefined/i);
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
    driver.step = () => {
      driver.state.tick += 2;
    };
    const player = new ReplayPlayer(recorder.toLog(), driver);
    expect(() => player.advanceTo(1)).toThrow(/exactly one tick/i);
  });

  it('requires a checkpoint if a command or step failed after the driver mutated', () => {
    const recorder = new ReplayRecorder<{ amount: number }>({ gameVersion: '1', seed: 42 });
    recorder.record(1, 'add', { amount: 5 });
    recorder.record(1, 'add', { amount: 3 });
    for (const failure of ['applyCommand', 'step'] as const) {
      const driver = new TestDriver();
      const active = driver[failure].bind(driver);
      if (failure === 'step') {
        driver.step = () => {
          driver.state.tick += 1;
          throw Error('step failed');
        };
      } else {
        driver.applyCommand = (command) => {
          if (command.sequence === 1) throw Error('command failed');
          TestDriver.prototype.applyCommand.call(driver, command);
        };
      }
      const player = new ReplayPlayer(recorder.toLog(), driver);
      expect(() => player.advanceTo(1)).toThrow('failed');
      expect(() => player.advanceTo(1)).toThrow(/restore a checkpoint/i);
      if (failure === 'step') driver.step = active as TestDriver['step'];
      else driver.applyCommand = active as TestDriver['applyCommand'];
      player.advanceTo(1, { tick: 0, state: { tick: 0, score: 0 } });
      expect(driver.state).toEqual({ tick: 1, score: 8 });
    }
  });

  it('rejects newer formats by default and supports explicitly selected versions', () => {
    const log = new ReplayRecorder({ gameVersion: '1', seed: 42, formatVersion: 2 }).seal();
    const driver = new TestDriver();
    expect(() => new ReplayPlayer(log, driver)).toThrow(/unsupported replay format/i);
    expect(driver.seed).toBe(0);
    const player = new ReplayPlayer(log, driver, { supportedFormatVersions: [2], maxTick: 2 });
    expect(() => player.advanceTo(3)).toThrow(/maxTick/);
    player.advanceTo(2);
    expect(driver.state.tick).toBe(2);
  });

  it('bounds external replay bytes, commands, ticks, and payload depth before playback', () => {
    const recorder = new ReplayRecorder({ gameVersion: '测试', seed: 42 });
    recorder.record(2, 'add', { amount: 5 });
    const log = recorder.seal();
    const json = JSON.stringify(log);
    const limits = { maxBytes: 1000, maxCommands: 1, maxTick: 2 };
    expect(decodeReplayLog(json, limits)).toEqual(log);
    expect(() => decodeReplayLog(json, { ...limits, maxBytes: json.length })).toThrow('maxBytes');
    expect(() => decodeReplayLog(json, { ...limits, maxCommands: 0 })).toThrow('maxCommands');
    expect(() => decodeReplayLog(json, { ...limits, maxTick: 1 })).toThrow('maxTick');
    expect(() =>
      decodeReplayLog(json.replace('"formatVersion":1', '"formatVersion":2'), limits),
    ).toThrow(/unsupported replay format/i);
    const nested = json.replace('{"amount":5}', '['.repeat(65) + '0' + ']'.repeat(65));
    expect(() => decodeReplayLog(nested, limits)).toThrow(/nesting depth/);
  });
  it.each(['record', 'toLog', 'seal'] as const)(
    'isolates nested payloads returned by %s',
    (boundary) => {
      const recorder = new ReplayRecorder<{ nested: { values: number[] } }>({
        seed: 42,
        gameVersion: '1',
      });
      const payload = { nested: { values: [5, 7] } };
      const command = recorder.record(1, 'add', payload);
      const previousLog = recorder.toLog();
      const returned =
        boundary === 'record'
          ? command
          : (boundary === 'seal' ? recorder.seal() : recorder.toLog()).commands[0]!;
      payload.nested.values[0] = 100;
      returned.payload.nested.values[0] = 999;
      returned.payload.nested.values.push(10);
      expect(recorder.toLog().commands[0]!.payload.nested.values).toEqual([5, 7]);
      expect(previousLog.commands[0]!.payload.nested.values).toEqual([5, 7]);
      if (boundary === 'seal') expect(() => recorder.record(2, 'add', payload)).toThrow('sealed');
    },
  );
  it('owns metadata independently from mutable recorder options', () => {
    const options = { seed: 42, gameVersion: 'original' };
    const recorder = new ReplayRecorder(options);
    options.seed = 7;
    options.gameVersion = 'changed';
    expect(recorder.toLog()).toMatchObject({ seed: 42, gameVersion: 'original' });
  });
  it('isolates a player from later mutation of its input log', () => {
    const recorder = new ReplayRecorder<{ amount: number }>({ seed: 42, gameVersion: '1' });
    recorder.record(1, 'add', { amount: 5 });
    const log = recorder.toLog();
    const driver = new TestDriver();
    const player = new ReplayPlayer(log, driver);
    log.commands[0]!.payload.amount = 99;
    player.advanceTo(1);
    expect(driver.state.score).toBe(5);
  });
  it('protects source logs, recorder history and snapshot reuse from a mutating driver', () => {
    const recorder = new ReplayRecorder<{ amount: number }>({ seed: 42, gameVersion: '1' });
    recorder.record(2, 'add', { amount: 5 });
    const log = recorder.seal();
    const driver = new TestDriver();
    driver.applyCommand = (command) => {
      driver.state.score += command.payload.amount;
      command.payload.amount = 999;
    };
    driver.restore = (state) => {
      driver.state = state;
    };
    const player = new ReplayPlayer(log, driver);
    const snapshot = { tick: 1, state: { tick: 1, score: 3 } };
    player.advanceTo(2, snapshot);
    expect(driver.state).toEqual({ tick: 2, score: 8 });
    expect(snapshot.state).toEqual({ tick: 1, score: 3 });
    player.advanceTo(2, snapshot);
    expect(driver.state).toEqual({ tick: 2, score: 8 });
    expect(log.commands[0]!.payload.amount).toBe(5);
    expect(recorder.toLog().commands[0]!.payload.amount).toBe(5);
  });
});
