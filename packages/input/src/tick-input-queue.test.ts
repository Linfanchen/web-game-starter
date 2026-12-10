import type { InputTransition } from '@wgs/contracts';
import { describe, expect, it } from 'vitest';
import { TickInputQueue, parseTickInputRecord, toTickInputRecord } from './index.js';

const edge = (sequence: number, action = 'confirm', isDown = true): InputTransition => ({
  sequence,
  action,
  isDown,
});

describe('TickInputQueue', () => {
  it('retains zero-step batches, emits edges once and carries held actions across later ticks', () => {
    const queue = new TickInputQueue();
    queue.enqueue(1, [edge(1)]);
    queue.enqueue(1, [edge(2, 'confirm', false), edge(3, 'move.right')]);
    expect(queue.currentTick).toBe(0);
    expect(queue.pendingTransitionCount).toBe(3);
    const first = queue.consume(1);
    expect(first.wasPressed('confirm')).toBe(true);
    expect(first.wasReleased('confirm')).toBe(true);
    expect(first.isDown('confirm')).toBe(false);
    expect(first.isDown('move.right')).toBe(true);
    const second = queue.consume(2);
    expect(second.transitions).toEqual([]);
    expect(second.wasPressed('confirm')).toBe(false);
    expect(second.wasPressed('move.right')).toBe(false);
    expect(second.isDown('move.right')).toBe(true);
    queue.enqueue(3, [edge(4, 'move.right', false)]);
    expect(queue.consume(3).wasReleased('move.right')).toBe(true);
    expect(first.down).toEqual(['move.right']);
    expect(first.transitions).toHaveLength(3);
    expect(queue.pendingTransitionCount).toBe(0);
  });

  it('preserves multiple taps in one tick instead of collapsing their sequence into booleans', () => {
    const queue = new TickInputQueue();
    queue.enqueue(1, [edge(1), edge(2, 'confirm', false), edge(3), edge(4, 'confirm', false)]);
    const frame = queue.consume(1);
    expect(frame.transitions.map((event) => event.isDown)).toEqual([true, false, true, false]);
    expect(frame.transitions.filter((event) => event.isDown)).toHaveLength(2);
    expect(frame.wasPressed('confirm')).toBe(true);
    expect(frame.wasReleased('confirm')).toBe(true);
    expect(frame.down).toEqual([]);
  });

  it('leaves explicitly future events pending and rejects skipping or repeating a consumed tick', () => {
    const queue = new TickInputQueue();
    queue.enqueue(3, [edge(1)]);
    expect(() => queue.consume(3)).toThrow('consecutive');
    expect(queue.consume(1).down).toEqual([]);
    expect(() => queue.consume(1)).toThrow('consecutive');
    expect(queue.consume(2).transitions).toEqual([]);
    expect(queue.pendingTransitionCount).toBe(1);
    expect(queue.consume(3).wasPressed('confirm')).toBe(true);
    expect(() => queue.enqueue(3, [edge(2, 'confirm', false)])).toThrow('future');
    expect(() => queue.enqueue(4, [edge(1, 'confirm', false)])).toThrow('sequence');
  });

  it('rejects out-of-order targets and invalid batches without changing state or sequence watermarks', () => {
    const queue = new TickInputQueue();
    queue.enqueue(1, [edge(1, 'a')]);
    expect(() => queue.enqueue(2, [edge(2, 'b'), edge(3, 'a')])).toThrow('aggregate held state');
    expect(queue.pendingTransitionCount).toBe(1);
    queue.enqueue(3, [edge(2, 'b')]);
    expect(() => queue.enqueue(2, [edge(3, 'a', false)])).toThrow('non-decreasing');
    queue.consume(1);
    queue.consume(2);
    expect(queue.consume(3).down).toEqual(['a', 'b']);
  });

  it('bounds pending events, recovers capacity after consumption and keeps accepted input intact on overflow', () => {
    const queue = new TickInputQueue({ maxPendingTransitions: 2 });
    queue.enqueue(1, [edge(1), edge(2, 'confirm', false)]);
    expect(() => queue.enqueue(2, [edge(3)])).toThrow('capacity');
    expect(queue.consume(1).transitions).toHaveLength(2);
    queue.enqueue(2, [edge(3)]);
    expect(queue.consume(2).isDown('confirm')).toBe(true);
  });

  it('captures consumed input state, restores it independently and discards pending future input on reset', () => {
    const queue = new TickInputQueue();
    queue.enqueue(1, [edge(1)]);
    queue.enqueue(4, [edge(2, 'confirm', false)]);
    queue.consume(1);
    const state = queue.captureState();
    expect(state).toEqual({ tick: 1, down: ['confirm'], lastSequence: 1 });
    queue.reset(JSON.parse(JSON.stringify(state)) as typeof state);
    expect(queue.pendingTransitionCount).toBe(0);
    expect(() => queue.enqueue(2, [edge(1, 'confirm', false)])).toThrow('sequence');
    queue.enqueue(2, [edge(2, 'confirm', false)]);
    expect(queue.consume(2).wasReleased('confirm')).toBe(true);
    expect(state.down).toEqual(['confirm']);
    queue.reset();
    queue.enqueue(1, [edge(10)]);
    expect(queue.consume(1).wasPressed('confirm')).toBe(true);
  });

  it('detaches and freezes incoming transitions, initial state and emitted frames', () => {
    const down = ['move.left'];
    const queue = new TickInputQueue({ initialState: { tick: 4, down, lastSequence: 20 } });
    down.length = 0;
    const event = { sequence: 21, action: 'move.left', isDown: false };
    queue.enqueue(5, [event]);
    event.action = 'tampered';
    const frame = queue.consume(5);
    expect(frame.wasReleased('move.left')).toBe(true);
    expect(frame.down).toEqual([]);
    expect(Object.isFrozen(frame)).toBe(true);
    expect(Object.isFrozen(frame.down)).toBe(true);
    expect(Object.isFrozen(frame.transitions[0])).toBe(true);
  });

  it('serializes canonical plain data and parses detached input without carrying query functions into replay', () => {
    const queue = new TickInputQueue();
    queue.enqueue(1, [edge(1, 'z'), edge(2, 'a')]);
    const frame = queue.consume(1);
    const record = toTickInputRecord(frame);
    expect(record).toEqual({
      tick: 1,
      down: ['a', 'z'],
      transitions: [edge(1, 'z'), edge(2, 'a')],
    });
    expect(Object.keys(record)).toEqual(['tick', 'down', 'transitions']);
    expect(record.transitions).not.toBe(frame.transitions);
    const json = JSON.stringify(record);
    const parsed: unknown = JSON.parse(json);
    expect(JSON.stringify(parseTickInputRecord(parsed))).toBe(json);
  });

  it.each([
    { tick: 0, down: [], transitions: [] },
    { tick: 1.5, down: [], transitions: [] },
    { tick: 1, down: [''], transitions: [] },
    { tick: 1, down: ['x', 'x'], transitions: [] },
    { tick: 1, down: [], transitions: [edge(0)] },
    { tick: 1, down: [], transitions: [edge(2), edge(1, 'confirm', false)] },
    { tick: 1, down: ['confirm'], transitions: [edge(1), edge(2)] },
    { tick: 1, down: [], transitions: [edge(1)] },
  ])('rejects invalid or contradictory replay input %j', (value) => {
    expect(() => parseTickInputRecord(value)).toThrow();
  });

  it('validates capacity and tick/state bounds without dropping previously accepted work', () => {
    expect(() => new TickInputQueue({ maxPendingTransitions: 0 })).toThrow('capacity');
    const queue = new TickInputQueue();
    queue.enqueue(1, [edge(1)]);
    expect(() => queue.enqueue(Number.MAX_SAFE_INTEGER + 1, [])).toThrow('safe integer');
    expect(() => queue.reset({ tick: -1, down: [], lastSequence: 0 })).toThrow('safe integer');
    expect(() => queue.reset({ tick: 0, down: [], lastSequence: -1 })).toThrow('sequence');
    expect(queue.consume(1).wasPressed('confirm')).toBe(true);
    queue.dispose();
    queue.dispose();
    expect(() => queue.consume(2)).toThrow('disposed');
    expect(() => queue.enqueue(2, [])).toThrow('disposed');
    expect(() => queue.reset()).toThrow('disposed');
  });
});
