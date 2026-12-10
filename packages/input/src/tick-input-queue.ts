import type { InputTransition, TickInputSnapshot, TickInputState } from '@wgs/contracts';
import { assertTick, copyDown, copyTransitions, createInputFrame } from './input-frame.js';

export interface TickInputQueueOptions {
  readonly maxPendingTransitions?: number;
  readonly initialState?: TickInputState;
}

/** Ordered, tick-addressed effective transitions; no clocks, browser events or simulation ownership. */
export class TickInputQueue {
  private readonly pending = new Map<number, InputTransition[]>();
  private down = new Set<string>();
  private projectedDown = new Set<string>();
  private tick = 0;
  private consumedSequence = 0;
  private queuedSequence = 0;
  private queuedTick = 0;
  private count = 0;
  private disposed = false;
  private readonly capacity: number;

  constructor(options: TickInputQueueOptions = {}) {
    this.capacity = options.maxPendingTransitions ?? 4096;
    if (!Number.isSafeInteger(this.capacity) || this.capacity < 1)
      throw new Error('Tick input capacity must be a positive safe integer.');
    this.reset(options.initialState);
  }

  get currentTick(): number {
    return this.tick;
  }
  get pendingTransitionCount(): number {
    return this.count;
  }

  enqueue(tick: number, transitions: readonly InputTransition[]): void {
    this.assertActive();
    assertTick(tick);
    if (tick <= this.tick || tick < this.queuedTick)
      throw new Error('Input target ticks must be future ticks in non-decreasing order.');
    if (!Array.isArray(transitions)) throw new Error('Input transitions must be an array.');
    if (this.count + transitions.length > this.capacity)
      throw new Error('Tick input capacity exceeded.');
    const edges = copyTransitions(transitions, this.queuedSequence);
    if (!edges.length) return;
    const projected = new Set(this.projectedDown);
    for (const edge of edges) {
      if (projected.has(edge.action) === edge.isDown)
        throw new Error('Input transition must change the aggregate held state.');
      if (edge.isDown) projected.add(edge.action);
      else projected.delete(edge.action);
    }
    // Validate the entire batch before changing queue state.
    const batch = this.pending.get(tick) ?? [];
    batch.push(...edges);
    this.pending.set(tick, batch);
    this.projectedDown = projected;
    this.count += edges.length;
    this.queuedTick = tick;
    this.queuedSequence = edges[edges.length - 1]!.sequence;
  }

  consume(tick: number): TickInputSnapshot {
    this.assertActive();
    assertTick(tick);
    if (tick !== this.tick + 1)
      throw new Error('Input ticks must be consumed exactly once in consecutive order.');
    const edges = this.pending.get(tick) ?? [];
    for (const edge of edges) {
      if (edge.isDown) this.down.add(edge.action);
      else this.down.delete(edge.action);
      this.consumedSequence = edge.sequence;
    }
    this.pending.delete(tick);
    this.count -= edges.length;
    this.tick = tick;
    return Object.freeze({ ...createInputFrame(this.down, edges), tick });
  }

  captureState(): TickInputState {
    this.assertActive();
    return Object.freeze({
      tick: this.tick,
      down: Object.freeze([...this.down].sort()),
      lastSequence: this.consumedSequence,
    });
  }

  /** Drop pending work and restore end-of-tick input state. The game resupplies future replay commands. */
  reset(state: TickInputState = { tick: 0, down: [], lastSequence: 0 }): void {
    this.assertActive();
    assertTick(state.tick, 0);
    if (!Number.isSafeInteger(state.lastSequence) || state.lastSequence < 0)
      throw new Error('Input state sequence must be a non-negative safe integer.');
    const held = copyDown(state.down);
    this.pending.clear();
    this.count = 0;
    this.tick = state.tick;
    this.queuedTick = state.tick;
    this.consumedSequence = state.lastSequence;
    this.queuedSequence = state.lastSequence;
    this.down = new Set(held);
    this.projectedDown = new Set(held);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.pending.clear();
    this.down.clear();
    this.projectedDown.clear();
    this.count = 0;
  }

  private assertActive(): void {
    if (this.disposed) throw new Error('TickInputQueue has been disposed.');
  }
}
