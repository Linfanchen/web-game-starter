import type { InputFrameSnapshot, InputPort, InputTransition } from '@wgs/contracts';
import { createInputFrame } from './input-frame.js';

export interface InputManagerOptions {
  readonly maxPendingTransitions?: number;
}

/**
 * Merges action states from multiple physical/logical input sources.
 * Call advanceFrame() once per frame before polling the snapshot.
 */
export class InputManager implements InputPort {
  private readonly sources = new Map<string, Set<string>>();
  private readonly counts = new Map<string, number>();
  private pending: InputTransition[] = [];
  private frame = createInputFrame([], []);
  private sequence = 0;
  private disposed = false;
  private readonly capacity: number;

  constructor(options: InputManagerOptions = {}) {
    this.capacity = options.maxPendingTransitions ?? 4096;
    if (!Number.isSafeInteger(this.capacity) || this.capacity < 1)
      throw new Error('Input transition capacity must be a positive safe integer.');
  }

  setActionState(sourceId: string, action: string, isDown: boolean): void {
    this.assertActive();
    this.validateId(sourceId, 'sourceId');
    this.validateId(action, 'action');

    if (typeof isDown !== 'boolean') throw new Error('isDown must be a boolean.');
    const source = this.sources.get(sourceId) ?? new Set<string>();
    if (source.has(action) === isDown) return;
    const count = this.counts.get(action) ?? 0;
    const nextCount = count + (isDown ? 1 : -1);
    const changed = count > 0 !== nextCount > 0;
    if (changed) this.assertCapacity(1);
    if (isDown) source.add(action);
    else source.delete(action);

    if (source.size === 0) this.sources.delete(sourceId);
    else this.sources.set(sourceId, source);
    if (nextCount) this.counts.set(action, nextCount);
    else this.counts.delete(action);
    if (changed) this.record(action, nextCount > 0);
  }

  removeSource(sourceId: string): boolean {
    this.validateId(sourceId, 'sourceId');
    // Removing a source is also an adapter cleanup operation after terminal disposal.
    if (this.disposed) return false;
    const source = this.sources.get(sourceId);
    if (!source) return false;
    this.assertCapacity([...source].filter((action) => this.counts.get(action) === 1).length);
    for (const action of source) {
      const count = this.counts.get(action)! - 1;
      if (count) this.counts.set(action, count);
      else {
        this.counts.delete(action);
        this.record(action, false);
      }
    }
    this.sources.delete(sourceId);
    return true;
  }

  advanceFrame(): void {
    this.assertActive();
    this.frame = createInputFrame(this.counts.keys(), this.pending);
    this.pending = [];
  }

  poll(): InputFrameSnapshot {
    this.assertActive();
    return this.frame;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.sources.clear();
    this.counts.clear();
    this.pending = [];
    this.frame = createInputFrame([], []);
  }

  private assertCapacity(count: number): void {
    if (this.pending.length + count > this.capacity)
      throw new Error('Input transition capacity exceeded.');
    if (this.sequence > Number.MAX_SAFE_INTEGER - count)
      throw new Error('Input transition sequence exhausted.');
  }

  private record(action: string, isDown: boolean): void {
    this.pending.push(Object.freeze({ sequence: ++this.sequence, action, isDown }));
  }

  private validateId(value: string, name: string): void {
    if (typeof value !== 'string' || !value.trim()) throw new Error(`${name} cannot be empty.`);
  }

  private assertActive(): void {
    if (this.disposed) throw new Error('InputManager has been disposed.');
  }
}
