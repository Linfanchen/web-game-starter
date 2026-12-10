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

const DEFAULT_FORMAT_VERSION = 1;

export interface ReplayPlaybackOptions {
  readonly supportedFormatVersions?: readonly number[];
  readonly maxTick?: number;
}

export interface ReplayImportLimits extends ReplayPlaybackOptions {
  readonly maxBytes: number;
  readonly maxCommands: number;
  readonly maxTick: number;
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
    this.formatVersion = options.formatVersion ?? DEFAULT_FORMAT_VERSION;
    if (!Number.isSafeInteger(this.formatVersion) || this.formatVersion < 1)
      throw new Error('formatVersion must be a positive integer.');
    this.options = Object.freeze({ ...options });
  }

  record(tick: number, type: string, payload: TPayload): ReplayCommand<TPayload> {
    this.assertOpen();
    if (!Number.isSafeInteger(tick) || tick < 1)
      throw new Error('Replay command tick must be a positive safe integer.');
    if (tick < this.lastTick)
      throw new Error('Replay commands must be recorded in non-decreasing tick order.');
    if (!type.trim()) throw new Error('Replay command type cannot be empty.');
    const copiedPayload = cloneJsonValue(payload);
    const command = Object.freeze({ tick, sequence: this.sequence, type, payload: copiedPayload });
    this.commands.push(command);
    this.sequence += 1;
    this.lastTick = tick;
    return copyCommand(command);
  }

  captureSnapshot<TState>(
    driver: Pick<ReplayDriver<TState, TPayload>, 'getTick' | 'capture'>,
  ): ReplaySnapshot<TState> {
    this.assertOpen();
    const tick = driver.getTick();
    if (!Number.isSafeInteger(tick) || tick < 0)
      throw new Error('Driver tick must be a non-negative safe integer.');
    return Object.freeze({ tick, state: cloneJsonValue(driver.capture()) });
  }

  toLog(): ReplayLog<TPayload> {
    return Object.freeze({
      formatVersion: this.formatVersion,
      gameVersion: this.options.gameVersion,
      seed: this.options.seed,
      commands: Object.freeze(this.commands.map(copyCommand)),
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
  private faulted = false;
  private readonly maxTick: number;

  constructor(
    private readonly log: ReplayLog<TPayload>,
    private readonly driver: ReplayDriver<TState, TPayload>,
    options: ReplayPlaybackOptions = {},
  ) {
    this.maxTick = options.maxTick ?? Number.MAX_SAFE_INTEGER;
    assertLimit(this.maxTick, 'maxTick');
    validateLog(log, options.supportedFormatVersions ?? [DEFAULT_FORMAT_VERSION], this.maxTick);
    // Own the validated data before calling any user-supplied driver hooks.
    this.log = Object.freeze({
      formatVersion: log.formatVersion,
      gameVersion: log.gameVersion,
      seed: log.seed,
      commands: Object.freeze(log.commands.map(copyCommand)),
    });
    driver.initialize?.(this.log.seed);
  }

  advanceTo(targetTick: number, snapshot?: ReplaySnapshot<TState>): void {
    if (!Number.isSafeInteger(targetTick) || targetTick < 0)
      throw new Error('targetTick must be a non-negative safe integer.');
    if (targetTick > this.maxTick) throw new Error('Replay target exceeds maxTick.');
    if (this.faulted && !snapshot)
      throw new Error('Replay playback failed. Restore a checkpoint before continuing.');

    if (snapshot) {
      if (!Number.isSafeInteger(snapshot.tick) || snapshot.tick < 0 || snapshot.tick > targetTick) {
        throw new Error('Snapshot tick must be a valid tick no later than targetTick.');
      }
      const state = cloneJsonValue(snapshot.state);
      this.faulted = true;
      this.driver.restore(state);
      if (this.driver.getTick() !== snapshot.tick)
        throw new Error('Replay driver tick does not match restored snapshot tick.');
      this.commandCursor = firstCommandAfterTick(this.log.commands, snapshot.tick);
      this.faulted = false;
    }

    const currentTick = this.driver.getTick();
    if (!Number.isSafeInteger(currentTick) || currentTick < 0)
      throw new Error('Driver tick must be a non-negative safe integer.');
    if (targetTick < currentTick)
      throw new Error('Cannot replay backwards without restoring a snapshot.');
    if (this.commandCursor === 0 && currentTick > 0) {
      this.commandCursor = firstCommandAfterTick(this.log.commands, currentTick);
    }
    // The driver can mutate gameplay before throwing, so a failed advance needs a
    // checkpoint to restore both the driver's state and the command cursor.
    this.faulted = true;
    this.play(currentTick, targetTick);
    this.faulted = false;
  }

  private play(currentTick: number, targetTick: number): void {
    while (currentTick < targetTick) {
      const nextTick = currentTick + 1;
      while (this.commandCursor < this.log.commands.length) {
        const command = this.log.commands[this.commandCursor]!;
        if (command.tick > nextTick) break;
        if (command.tick < nextTick) {
          throw new Error(
            `Replay command ${command.sequence} at tick ${command.tick} was skipped by the driver.`,
          );
        }
        this.driver.applyCommand(copyCommand(command));
        this.commandCursor += 1;
      }
      this.driver.step();
      const steppedTick = this.driver.getTick();
      if (steppedTick !== nextTick) {
        throw new Error(
          `Replay driver must advance exactly one tick (expected ${nextTick}, received ${steppedTick}).`,
        );
      }
      currentTick = steppedTick;
    }
  }
}

export function validateReplayLog<TPayload>(log: ReplayLog<TPayload>): void {
  validateLog(log);
}

/** Parses a bounded external log. Games validate gameVersion and semantic commands before playback. */
export function decodeReplayLog(json: string, limits: ReplayImportLimits): ReplayLog {
  assertLimit(limits.maxBytes, 'maxBytes');
  assertLimit(limits.maxCommands, 'maxCommands');
  assertLimit(limits.maxTick, 'maxTick');
  if (json.length > limits.maxBytes || new TextEncoder().encode(json).length > limits.maxBytes)
    throw new Error('Replay exceeds maxBytes.');
  const log: unknown = JSON.parse(json);
  validateLog(
    log,
    limits.supportedFormatVersions ?? [DEFAULT_FORMAT_VERSION],
    limits.maxTick,
    limits.maxCommands,
    64,
  );
  return log;
}

function assertLimit(value: number, name: string): void {
  if (!Number.isSafeInteger(value) || value < 0)
    throw new Error(`${name} must be a non-negative safe integer.`);
}

function validateLog(
  value: unknown,
  supportedVersions?: readonly number[],
  maxTick = Number.MAX_SAFE_INTEGER,
  maxCommands = Number.MAX_SAFE_INTEGER,
  maxPayloadDepth = Infinity,
): asserts value is ReplayLog {
  const log = value as ReplayLog | null;
  if (!log || typeof log !== 'object') throw new Error('Replay log must be an object.');
  if (!Number.isSafeInteger(log.formatVersion) || log.formatVersion < 1)
    throw new Error('Invalid replay formatVersion.');
  if (supportedVersions && !supportedVersions.includes(log.formatVersion))
    throw new Error(`Unsupported replay format version ${log.formatVersion}.`);
  if (typeof log.gameVersion !== 'string' || !log.gameVersion.trim())
    throw new Error('Invalid replay gameVersion.');
  if (!Number.isSafeInteger(log.seed)) throw new Error('Invalid replay seed.');
  if (!Array.isArray(log.commands)) throw new Error('Replay commands must be an array.');
  if (log.commands.length > maxCommands) throw new Error('Replay exceeds maxCommands.');
  let previousTick = 0;
  let previousSequence = -1;
  for (const command of log.commands) {
    if (!command || typeof command !== 'object')
      throw new Error('Replay command must be an object.');
    if (!Number.isSafeInteger(command.tick) || command.tick < 1)
      throw new Error('Invalid replay command tick.');
    if (command.tick > maxTick) throw new Error('Replay command exceeds maxTick.');
    if (!Number.isSafeInteger(command.sequence) || command.sequence < 0)
      throw new Error('Invalid replay command sequence.');
    if (typeof command.type !== 'string' || !command.type.trim())
      throw new Error('Invalid replay command type.');
    if (command.tick < previousTick || command.sequence <= previousSequence) {
      throw new Error(
        'Replay commands must be ordered by tick and strictly increasing global sequence.',
      );
    }
    assertJsonCompatible(command.payload, undefined, maxPayloadDepth);
    previousTick = command.tick;
    previousSequence = command.sequence;
  }
}

function firstCommandAfterTick<TPayload>(
  commands: readonly ReplayCommand<TPayload>[],
  tick: number,
): number {
  let low = 0;
  let high = commands.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (commands[middle]!.tick <= tick) low = middle + 1;
    else high = middle;
  }
  return low;
}

function copyCommand<TPayload>(command: ReplayCommand<TPayload>): ReplayCommand<TPayload> {
  return Object.freeze({
    tick: command.tick,
    sequence: command.sequence,
    type: command.type,
    payload: cloneJsonValue(command.payload),
  });
}

function cloneJsonValue<TValue>(value: TValue): TValue {
  assertJsonCompatible(value);
  const serialized = JSON.stringify(value);
  if (serialized === undefined) throw new Error('Replay data must be a JSON value.');
  return JSON.parse(serialized) as TValue;
}

function assertJsonCompatible(
  value: unknown,
  seen = new WeakSet<object>(),
  remainingDepth = Infinity,
): void {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('Replay numbers must be finite.');
    return;
  }
  if (typeof value !== 'object')
    throw new Error(`Replay data contains unsupported ${typeof value} value.`);
  if (remainingDepth <= 0) throw new Error('Replay payload exceeds maximum nesting depth.');
  if (seen.has(value)) throw new Error('Replay data cannot contain cyclic references.');
  seen.add(value);
  if (Array.isArray(value)) {
    for (const item of value) assertJsonCompatible(item, seen, remainingDepth - 1);
  } else {
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new Error('Replay objects must be plain JSON objects.');
    }
    for (const [key, item] of Object.entries(value)) {
      if (item === undefined)
        throw new Error(`Replay object property "${key}" cannot be undefined.`);
      assertJsonCompatible(item, seen, remainingDepth - 1);
    }
  }
  seen.delete(value);
}
