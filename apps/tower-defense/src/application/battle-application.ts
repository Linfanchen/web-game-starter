import { CommandBus, type CommandDefinition } from '@wgs/kernel';
import { FixedStepLoop, type FixedStepResult } from '@wgs/simulation';
import {
  ReplayPlayer,
  ReplayRecorder,
  type ReplayDriver,
  type ReplaySnapshot,
  type ReplayLog,
} from '@wgs/replay';
import {
  BattleModel,
  isBattleAction,
  type BattleAction,
  type BattleSnapshot,
} from '../domain/battle-model.js';

interface BattleCommands {
  'tower.build': CommandDefinition<{ x: number; y: number }, boolean>;
  'tower.upgrade': CommandDefinition<{ x: number; y: number }, boolean>;
  'wave.start': CommandDefinition<undefined, boolean>;
}
export function battleHash(snapshot: BattleSnapshot): string {
  const text = JSON.stringify(snapshot);
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}
export class BattleDriver implements ReplayDriver<BattleSnapshot, BattleAction> {
  model: BattleModel;
  constructor(seed: number) {
    this.model = new BattleModel(seed);
  }
  initialize(seed: number): void {
    this.model.dispose();
    this.model = new BattleModel(seed);
  }
  getTick(): number {
    return this.model.tick;
  }
  applyCommand(command: { payload: BattleAction }): void {
    if (!isBattleAction(command.payload) || !this.model.apply(command.payload))
      throw new Error('Invalid tower defense replay command.');
  }
  step(): void {
    this.model.step();
  }
  capture(): BattleSnapshot {
    return this.model.snapshot();
  }
  restore(snapshot: BattleSnapshot): void {
    this.model.restore(snapshot);
  }
}

/** Discrete UI commands are assigned once to the next unprocessed simulation tick. */
export class BattleApplication {
  readonly commands = new CommandBus<BattleCommands>();
  private driver: BattleDriver;
  private recorder: ReplayRecorder<BattleAction>;
  private loop = new FixedStepLoop({ stepMs: 1000 / 30, maxFrameMs: 250, maxStepsPerFrame: 12 });
  private pending: { tick: number; action: BattleAction }[] = [];
  private waveSnapshot?: ReplaySnapshot<BattleSnapshot>;
  private playback?: {
    player: ReplayPlayer<BattleSnapshot, BattleAction>;
    driver: BattleDriver;
    endTick: number;
    expected: string;
  };
  private disposed = false;
  paused = false;
  speed = 1;
  notice = 'Build a few towers, then send the first wave.';
  replayVerified = false;
  constructor(private seed: number) {
    this.driver = new BattleDriver(seed);
    this.recorder = new ReplayRecorder({ seed, gameVersion: 'waypoint-1' });
    this.commands.register('tower.build', (input) => this.enqueue({ type: 'build', ...input }));
    this.commands.register('tower.upgrade', (input) => this.enqueue({ type: 'upgrade', ...input }));
    this.commands.register('wave.start', () => this.enqueue({ type: 'wave' }));
  }
  get model(): BattleModel {
    return this.playback?.driver.model ?? this.driver.model;
  }
  get replaying(): boolean {
    return this.playback !== undefined;
  }
  get canReplay(): boolean {
    return Boolean(this.waveSnapshot) && !this.playback && this.driver.model.phase !== 'running';
  }
  get log(): ReplayLog<BattleAction> {
    return this.recorder.toLog();
  }
  snapshot(): BattleSnapshot {
    return this.model.snapshot();
  }
  advance(frameMs: number): FixedStepResult | undefined {
    if (this.disposed || this.paused) return;
    if (!this.playback && ['won', 'lost'].includes(this.driver.model.phase)) return;
    return this.loop.advance(frameMs * this.speed, () => {
      if (this.playback) {
        const playback = this.playback;
        const tick = Math.min(playback.driver.getTick() + 1, playback.endTick);
        playback.player.advanceTo(tick);
        if (tick === playback.endTick) {
          this.replayVerified = battleHash(playback.driver.capture()) === playback.expected;
          this.notice = this.replayVerified
            ? 'Replay verified. Every state matches.'
            : 'Replay diverged. Start a new run.';
          playback.driver.model.dispose();
          this.playback = undefined;
        }
        return;
      }
      if (this.driver.getTick() >= 18000) {
        this.paused = true;
        this.notice = 'Session limit reached. Start a new run.';
        return;
      }
      const nextTick = this.driver.getTick() + 1;
      const due = this.pending.filter((item) => item.tick <= nextTick);
      this.pending = this.pending.filter((item) => item.tick > nextTick);
      // A checkpoint is end-of-tick state: no commands for nextTick may be included.
      const checkpoint = due.some((item) => item.action.type === 'wave')
        ? { tick: this.driver.getTick(), state: this.driver.capture() }
        : undefined;
      for (const item of due) {
        if (this.driver.model.apply(item.action)) {
          this.recorder.record(nextTick, item.action.type, item.action);
          if (item.action.type === 'wave' && checkpoint) {
            this.waveSnapshot = checkpoint;
            this.replayVerified = false;
          }
          this.notice =
            item.action.type === 'wave'
              ? 'Incoming. Hold the line.'
              : item.action.type === 'build'
                ? 'Tower built. A little more peace of mind.'
                : 'Tower upgraded. Ready for more.';
        } else this.notice = 'Cannot do that here. Check your credits, the path, or tower level.';
      }
      this.driver.step();
    });
  }
  setPaused(paused: boolean): void {
    this.paused = paused;
    this.loop.reset();
  }
  restart(seed = this.seed): void {
    this.playback?.driver.model.dispose();
    this.playback = undefined;
    this.driver.model.dispose();
    this.seed = seed;
    this.driver = new BattleDriver(seed);
    this.recorder = new ReplayRecorder({ seed, gameVersion: 'waypoint-1' });
    this.pending = [];
    this.waveSnapshot = undefined;
    this.loop.reset();
    this.paused = false;
    this.replayVerified = false;
    this.notice = 'A new watch begins. Build your defenses.';
  }
  replayWave(): boolean {
    if (!this.canReplay || !this.waveSnapshot) return false;
    const driver = new BattleDriver(this.seed);
    const player = new ReplayPlayer(this.log, driver);
    player.advanceTo(this.waveSnapshot.tick, this.waveSnapshot);
    this.playback = {
      driver,
      player,
      endTick: this.driver.getTick(),
      expected: battleHash(this.driver.capture()),
    };
    this.pending = [];
    this.paused = false;
    this.loop.reset();
    this.notice = 'Replaying the last wave from its snapshot.';
    return true;
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.pending = [];
    this.commands.clear();
    this.driver.model.dispose();
    this.playback?.driver.model.dispose();
    this.playback = undefined;
  }
  private enqueue(action: BattleAction): boolean {
    if (
      this.disposed ||
      this.paused ||
      this.playback ||
      this.pending.length >= 64 ||
      this.log.commands.length + this.pending.length >= 2000 ||
      !isBattleAction(action)
    )
      return false;
    this.pending.push({ tick: this.driver.getTick() + 1, action: structuredClone(action) });
    return true;
  }
}
