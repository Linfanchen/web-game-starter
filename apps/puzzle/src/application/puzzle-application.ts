import { SaveSchemaVersionError, type SaveStorePort } from '@wgs/contracts';
import { CommandBus, type CommandDefinition } from '@wgs/kernel';
import { ReplayPlayer, ReplayRecorder, type ReplayDriver, type ReplayLog } from '@wgs/replay';
import {
  PuzzleModel,
  isPuzzleAction,
  type PuzzleAction,
  type PuzzleState,
} from '../domain/puzzle-model.js';

export const PUZZLE_SAVE_KEY = 'wgs.mosaic.save';
export const MAX_ACTIONS = 5000;
interface SavedRun {
  seed: number;
  actions: PuzzleAction[];
  best: number;
}
interface Commands {
  'piece.place': CommandDefinition<{ slot: number; row: number; col: number }, boolean>;
  'move.undo': CommandDefinition<undefined, boolean>;
  'run.end': CommandDefinition<undefined, boolean>;
}
export interface PuzzleReplayState {
  tick: number;
  seed: number;
  actions: PuzzleAction[];
}
export class PuzzleDriver implements ReplayDriver<PuzzleReplayState, PuzzleAction> {
  model: PuzzleModel;
  private seed: number;
  private tick = 0;
  private actions: PuzzleAction[] = [];
  constructor(seed: number) {
    this.seed = seed;
    this.model = new PuzzleModel(seed);
  }
  initialize(seed: number): void {
    this.seed = seed;
    this.model = new PuzzleModel(seed);
    this.tick = 0;
    this.actions = [];
  }
  getTick(): number {
    return this.tick;
  }
  applyCommand(command: { payload: PuzzleAction }): void {
    if (!isPuzzleAction(command.payload) || !this.model.apply(command.payload))
      throw new Error('Invalid puzzle replay command.');
    this.actions.push(structuredClone(command.payload));
  }
  step(): void {
    this.tick += 1;
  }
  capture(): PuzzleReplayState {
    return { tick: this.tick, seed: this.seed, actions: structuredClone(this.actions) };
  }
  restore(state: PuzzleReplayState): void {
    this.initialize(state.seed);
    for (const action of state.actions) this.applyCommand({ payload: action });
    this.tick = state.tick;
  }
}
export class PuzzleApplication {
  readonly commands = new CommandBus<Commands>();
  private model: PuzzleModel;
  private actions: PuzzleAction[] = [];
  private seed: number;
  private persistenceBlocked = false;
  best = 0;
  paused = false;
  restored = false;
  notice = '';
  constructor(
    seed: number,
    private readonly store?: SaveStorePort,
  ) {
    this.seed = seed;
    this.model = new PuzzleModel(seed);
    try {
      const data = store?.load<unknown>(PUZZLE_SAVE_KEY, 2, (previous, version) =>
        migrate(previous, version),
      );
      if (data) {
        const saved = validateSavedRun(data);
        const candidate = new PuzzleModel(saved.seed);
        for (const action of saved.actions)
          if (!candidate.apply(action)) throw new Error('Saved move is invalid.');
        this.model = candidate;
        this.seed = saved.seed;
        this.actions = saved.actions;
        this.best = Math.max(saved.best, candidate.snapshot().score);
        this.restored = true;
      }
    } catch (error) {
      if (error instanceof SaveSchemaVersionError) this.preserveNewerSave();
      else this.notice = 'Your saved run could not be loaded. A fresh board is ready.';
    }
    this.commands.register('piece.place', (input) => this.commit({ type: 'place', ...input }));
    this.commands.register('move.undo', () => this.commit({ type: 'undo' }));
    this.commands.register('run.end', () => this.commit({ type: 'end' }));
  }
  snapshot(): PuzzleState {
    return this.model.snapshot();
  }
  get canUndo(): boolean {
    return this.model.canUndo;
  }
  canPlace(slot: number, row: number, col: number): boolean {
    return !this.paused && this.model.canPlace(slot, row, col);
  }
  restart(seed: number): void {
    this.seed = seed;
    this.model = new PuzzleModel(seed);
    this.actions = [];
    this.paused = false;
    this.restored = false;
    this.persist();
  }
  replayLog(): ReplayLog<PuzzleAction> {
    const recorder = new ReplayRecorder<PuzzleAction>({ seed: this.seed, gameVersion: 'mosaic-1' });
    this.actions.forEach((action, index) => recorder.record(index + 1, action.type, action));
    return recorder.seal();
  }
  replay(): PuzzleState {
    const log = this.replayLog();
    const driver = new PuzzleDriver(log.seed);
    new ReplayPlayer(log, driver).advanceTo(log.commands.length);
    return driver.model.snapshot();
  }
  private commit(action: PuzzleAction): boolean {
    if (this.paused) return false;
    if (this.actions.length >= MAX_ACTIONS) {
      this.notice = 'This run has reached its move limit. Start a fresh board.';
      return false;
    }
    if (!this.model.apply(action)) return false;
    this.actions.push(structuredClone(action));
    this.best = Math.max(this.best, this.snapshot().score);
    this.persist();
    return true;
  }
  private persist(): void {
    if (this.persistenceBlocked) return;
    try {
      this.store?.save(
        PUZZLE_SAVE_KEY,
        { seed: this.seed, actions: this.actions, best: this.best },
        2,
      );
    } catch (error) {
      if (error instanceof SaveSchemaVersionError) this.preserveNewerSave();
      else
        this.notice =
          'Storage is unavailable. You can keep playing, but this run will not be saved.';
    }
  }
  private preserveNewerSave(): void {
    this.persistenceBlocked = true;
    this.notice =
      'Your save was created by a newer version and has been preserved. This session will not be saved.';
  }
}
function validateSavedRun(value: unknown): SavedRun {
  const data = value as Partial<SavedRun> | null;
  if (
    !data ||
    !Number.isSafeInteger(data.seed) ||
    !Number.isSafeInteger(data.best) ||
    Number(data.best) < 0 ||
    !Array.isArray(data.actions) ||
    data.actions.length > MAX_ACTIONS ||
    !data.actions.every(isPuzzleAction)
  )
    throw new Error('Invalid puzzle save.');
  return structuredClone(data as SavedRun);
}
function migrate(previous: unknown, version: number): SavedRun | null {
  if (version !== 1 || !previous || typeof previous !== 'object') return null;
  const data = previous as { seed?: number; placements?: unknown[]; best?: number };
  if (!Array.isArray(data.placements)) return null;
  return validateSavedRun({
    seed: data.seed,
    best: data.best ?? 0,
    actions: data.placements.map((item) => ({ ...(item as object), type: 'place' })),
  });
}
