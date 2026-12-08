export interface ReplayCommand<TPayload = unknown> {
  readonly tick: number;
  readonly sequence: number;
  readonly type: string;
  readonly payload: TPayload;
}

export interface ReplayLog<TPayload = unknown> {
  readonly formatVersion: number;
  readonly gameVersion: string;
  readonly seed: number;
  readonly commands: readonly ReplayCommand<TPayload>[];
}

export interface ReplaySnapshot<TState> {
  /** Snapshot is captured after this tick has completed. */
  readonly tick: number;
  readonly state: TState;
}

export interface ReplayDriver<TState, TPayload = unknown> {
  /** Optional deterministic initialization hook; called once by ReplayPlayer with the log seed. */
  initialize?(seed: number): void;
  getTick(): number;
  applyCommand(command: ReplayCommand<TPayload>): void;
  step(): void;
  capture(): TState;
  restore(state: TState): void;
}

export interface ReplayRecorderOptions {
  readonly gameVersion: string;
  readonly seed: number;
  readonly formatVersion?: number;
}

/** Records semantic commands at simulation tick boundaries, not raw browser events. */
export class ReplayRecorder<TPayload = unknown> {
  private readonly commands: ReplayCommand<TPayload>[] = [];
  private lastTick = 0;
  private sequence = 0;
  private sealed = false;
  private readonly formatVersion: number;

  constructor(private readonly options: ReplayRecorderOptions) {
    if (!options.gameVersion.trim()) throw new Error('gameVersion cannot be empty.');
    if (!Number.isSafeInteger(options.seed)) throw new Error('seed must be a safe integer.');
    this.formatVersion = options.formatVersion ?? 1;
    if (!Number.isInteger(this.formatVersion) || this.formatVersion < 1) throw new Error('formatVersion must be a positive integer.');
  }

  record(tick: number, type: string, payload: TPayload): ReplayCommand<TPayload> {
    this.assertOpen();
    if (!Number.isSafeInteger(tick) || tick < 1) throw new Error('Replay command tick must be a positive safe integer.');
    if (tick < this.lastTick) throw new Error('Replay commands must be recorded in non-decreasing tick order.');
    if (!type.trim()) throw new Error('Replay command type cannot be empty.');
    const copiedPayload = cloneJsonValue(payload);
    const command = Object.freeze({ tick, sequence: this.sequence, type, payload: copiedPayload });
    this.commands.push(command);
    this.sequence += 1;
    this.lastTick = tick;
    return command;
  }

  captureSnapshot<TState>(driver: Pick<ReplayDriver<TState, TPayload>, 'getTick' | 'capture'>): ReplaySnapshot<TState> {
    this.assertOpen();
    const tick = driver.getTick();
    if (!Number.isSafeInteger(tick) || tick < 0) throw new Error('Driver tick must be a non-negative safe integer.');
    return Object.freeze({ tick, state: cloneJsonValue(driver.capture()) });
  }

  toLog(): ReplayLog<TPayload> {
    return Object.freeze({
      formatVersion: this.formatVersion,
      gameVersion: this.options.gameVersion,
      seed: this.options.seed,
      commands: Object.freeze([...this.commands]),
    });
  }

  seal(): ReplayLog<TPayload> {
    this.sealed = true;
    return this.toLog();
  }

  private assertOpen(): void {
    if (this.sealed) throw new Error('ReplayRecorder has been sealed.');
  }
}

/** Replays commands before advancing their target tick. Snapshot state is end-of-tick. */
export class ReplayPlayer<TState, TPayload = unknown> {
  private commandCursor = 0;

  constructor(
    private readonly log: ReplayLog<TPayload>,
    private readonly driver: ReplayDriver<TState, TPayload>,
  ) {
    validateReplayLog(log);
    driver.initialize?.(log.seed);
  }

  advanceTo(targetTick: number, snapshot?: ReplaySnapshot<TState>): void {
    if (!Number.isSafeInteger(targetTick) || targetTick < 0) throw new Error('targetTick must be a non-negative safe integer.');
    if (snapshot) {
      if (!Number.isSafeInteger(snapshot.tick) || snapshot.tick < 0 || snapshot.tick > targetTick) {
        throw new Error('Snapshot tick must be a valid tick no later than targetTick.');
      }
      assertJsonCompatible(snapshot.state);
      this.driver.restore(snapshot.state);
      if (this.driver.getTick() !== snapshot.tick) throw new Error('Replay driver tick does not match restored snapshot tick.');
      this.commandCursor = firstCommandAfterTick(this.log.commands, snapshot.tick);
    }

    let currentTick = this.driver.getTick();
    if (targetTick < currentTick) throw new Error('Cannot replay backwards without restoring a snapshot.');
    if (this.commandCursor === 0 && currentTick > 0) {
      this.commandCursor = firstCommandAfterTick(this.log.commands, currentTick);
    }

    while (currentTick < targetTick) {
      const nextTick = currentTick + 1;
      while (this.commandCursor < this.log.commands.length) {
        const command = this.log.commands[this.commandCursor]!;
        if (command.tick > nextTick) break;
        if (command.tick < nextTick) {
          throw new Error(`Replay command ${command.sequence} at tick ${command.tick} was skipped by the driver.`);
        }
        this.driver.applyCommand(command);
        this.commandCursor += 1;
      }
      this.driver.step();
      const steppedTick = this.driver.getTick();
      if (steppedTick !== nextTick) {
        throw new Error(`Replay driver must advance exactly one tick (expected ${nextTick}, received ${steppedTick}).`);
      }
      currentTick = steppedTick;
    }
  }
}

export function validateReplayLog<TPayload>(log: ReplayLog<TPayload>): void {
  if (!log || typeof log !== 'object') throw new Error('Replay log must be an object.');
  if (!Number.isInteger(log.formatVersion) || log.formatVersion < 1) throw new Error('Invalid replay formatVersion.');
  if (typeof log.gameVersion !== 'string' || !log.gameVersion.trim()) throw new Error('Invalid replay gameVersion.');
  if (!Number.isSafeInteger(log.seed)) throw new Error('Invalid replay seed.');
  if (!Array.isArray(log.commands)) throw new Error('Replay commands must be an array.');
  let previousTick = 0;
  let previousSequence = -1;
  for (const command of log.commands) {
    if (!command || typeof command !== 'object') throw new Error('Replay command must be an object.');
    if (!Number.isSafeInteger(command.tick) || command.tick < 1) throw new Error('Invalid replay command tick.');
    if (!Number.isSafeInteger(command.sequence) || command.sequence < 0) throw new Error('Invalid replay command sequence.');
    if (typeof command.type !== 'string' || !command.type.trim()) throw new Error('Invalid replay command type.');
    if (command.tick < previousTick || command.sequence <= previousSequence) {
      throw new Error('Replay commands must be ordered by tick and strictly increasing global sequence.');
    }
    assertJsonCompatible(command.payload);
    previousTick = command.tick;
    previousSequence = command.sequence;
  }
}

function firstCommandAfterTick<TPayload>(commands: readonly ReplayCommand<TPayload>[], tick: number): number {
  let low = 0;
  let high = commands.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (commands[middle]!.tick <= tick) low = middle + 1;
    else high = middle;
  }
  return low;
}


function cloneJsonValue<TValue>(value: TValue): TValue {
  assertJsonCompatible(value);
  const serialized = JSON.stringify(value);
  if (serialized === undefined) throw new Error('Replay data must be a JSON value.');
  return JSON.parse(serialized) as TValue;
}

function assertJsonCompatible(value: unknown, seen = new WeakSet<object>()): void {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('Replay numbers must be finite.');
    return;
  }
  if (typeof value !== 'object') throw new Error(`Replay data contains unsupported ${typeof value} value.`);
  if (seen.has(value)) throw new Error('Replay data cannot contain cyclic references.');
  seen.add(value);
  if (Array.isArray(value)) {
    for (const item of value) assertJsonCompatible(item, seen);
  } else {
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new Error('Replay objects must be plain JSON objects.');
    }
    for (const [key, item] of Object.entries(value)) {
      if (item === undefined) throw new Error(`Replay object property "${key}" cannot be undefined.`);
      assertJsonCompatible(item, seen);
    }
  }
  seen.delete(value);
}
