import { SeededRandom } from '@wgs/simulation';

export const BOARD_SIZE = 8;
export const SHAPES = [
  [[0, 0]],
  [
    [0, 0],
    [0, 1],
  ],
  [
    [0, 0],
    [1, 0],
  ],
  [
    [0, 0],
    [0, 1],
    [0, 2],
  ],
  [
    [0, 0],
    [1, 0],
    [2, 0],
  ],
  [
    [0, 0],
    [1, 0],
    [1, 1],
  ],
  [
    [0, 1],
    [1, 0],
    [1, 1],
  ],
  [
    [0, 0],
    [0, 1],
    [1, 0],
    [1, 1],
  ],
  [
    [0, 0],
    [0, 1],
    [0, 2],
    [1, 1],
  ],
  [
    [0, 0],
    [1, 0],
    [2, 0],
    [2, 1],
  ],
] as const;
export interface Piece {
  shape: number;
  color: number;
}
export interface PuzzleState {
  seed: number;
  draws: number;
  board: number[];
  tray: (Piece | null)[];
  score: number;
  combo: number;
  lines: number;
  moves: number;
  status: 'playing' | 'over';
}
export type PuzzleAction =
  { type: 'place'; slot: number; row: number; col: number } | { type: 'undo' } | { type: 'end' };
export interface PlacementResult {
  accepted: boolean;
  cleared: number[];
  lines: number;
  points: number;
}
const copy = <T>(value: T): T => structuredClone(value);

/** Discrete, command-stepped puzzle. No renderer, clock, or storage dependency. */
export class PuzzleModel {
  private state: PuzzleState;
  private history: PuzzleState[] = [];
  private random: SeededRandom;
  constructor(seed: number) {
    this.random = new SeededRandom(seed);
    this.state = {
      seed,
      draws: 0,
      board: Array<number>(64).fill(0),
      tray: [],
      score: 0,
      combo: 0,
      lines: 0,
      moves: 0,
      status: 'playing',
    };
    this.refill();
  }
  snapshot(): PuzzleState {
    return copy(this.state);
  }
  get canUndo(): boolean {
    return this.history.length > 0;
  }
  canPlace(slot: number, row: number, col: number): boolean {
    const piece = this.state.tray[slot];
    if (
      this.state.status !== 'playing' ||
      !Number.isInteger(slot) ||
      !Number.isInteger(row) ||
      !Number.isInteger(col) ||
      !piece
    )
      return false;
    return SHAPES[piece.shape]!.every(
      ([dr, dc]) =>
        row + dr >= 0 &&
        row + dr < 8 &&
        col + dc >= 0 &&
        col + dc < 8 &&
        this.state.board[(row + dr) * 8 + col + dc] === 0,
    );
  }
  place(slot: number, row: number, col: number): PlacementResult {
    if (!this.canPlace(slot, row, col))
      return { accepted: false, cleared: [], lines: 0, points: 0 };
    this.history.push(this.snapshot());
    if (this.history.length > 20) this.history.shift();
    const piece = this.state.tray[slot]!;
    const cells = SHAPES[piece.shape]!;
    for (const [dr, dc] of cells) this.state.board[(row + dr) * 8 + col + dc] = piece.color;
    this.state.tray[slot] = null;
    const cleared = new Set<number>();
    let lines = 0;
    for (let n = 0; n < 8; n += 1) {
      const rows = Array.from({ length: 8 }, (_, i) => n * 8 + i);
      const cols = Array.from({ length: 8 }, (_, i) => i * 8 + n);
      for (const line of [rows, cols])
        if (line.every((index) => this.state.board[index]! > 0)) {
          lines += 1;
          for (const index of line) cleared.add(index);
        }
    }
    for (const index of cleared) this.state.board[index] = 0;
    this.state.combo = lines ? this.state.combo + 1 : 0;
    const points = cells.length * 10 + lines * 100 * this.state.combo;
    this.state.score += points;
    this.state.lines += lines;
    this.state.moves += 1;
    if (this.state.tray.every((item) => item === null)) this.refill();
    if (!this.hasLegalMove()) this.state.status = 'over';
    return { accepted: true, cleared: [...cleared], lines, points };
  }
  undo(): boolean {
    const previous = this.history.pop();
    if (!previous) return false;
    this.state = previous;
    this.random = new SeededRandom(previous.seed);
    for (let i = 0; i < previous.draws; i += 1) this.random.next();
    return true;
  }
  end(): boolean {
    if (this.state.status === 'over') return false;
    this.state.status = 'over';
    return true;
  }
  apply(action: PuzzleAction): boolean {
    if (action.type === 'place') return this.place(action.slot, action.row, action.col).accepted;
    return action.type === 'undo' ? this.undo() : this.end();
  }
  hasLegalMove(): boolean {
    for (let slot = 0; slot < 3; slot += 1)
      for (let row = 0; row < 8; row += 1)
        for (let col = 0; col < 8; col += 1) if (this.canPlace(slot, row, col)) return true;
    return false;
  }
  private refill(): void {
    this.state.tray = Array.from({ length: 3 }, () => {
      const shape = this.random.nextInt(0, SHAPES.length - 1);
      this.state.draws += 1;
      return { shape, color: (shape % 5) + 1 };
    });
  }
}

export function isPuzzleAction(value: unknown): value is PuzzleAction {
  if (!value || typeof value !== 'object') return false;
  const action = value as Record<string, unknown>;
  return (
    action.type === 'undo' ||
    action.type === 'end' ||
    (action.type === 'place' &&
      Number.isInteger(action.slot) &&
      Number(action.slot) >= 0 &&
      Number(action.slot) < 3 &&
      Number.isInteger(action.row) &&
      Number(action.row) >= 0 &&
      Number(action.row) < 8 &&
      Number.isInteger(action.col) &&
      Number(action.col) >= 0 &&
      Number(action.col) < 8)
  );
}
