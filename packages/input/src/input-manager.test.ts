import { describe, expect, it } from 'vitest';
import { InputManager } from './input-manager.js';

describe('InputManager', () => {
  it('preserves a complete tap between frame samples, including both ordered edges', () => {
    const input = new InputManager();
    input.setActionState('keyboard', 'confirm', true);
    input.setActionState('keyboard', 'confirm', false);
    input.advanceFrame();
    const frame = input.poll();
    expect(frame.isDown('confirm')).toBe(false);
    expect(frame.wasPressed('confirm')).toBe(true);
    expect(frame.wasReleased('confirm')).toBe(true);
    expect(frame.transitions).toEqual([
      { sequence: 1, action: 'confirm', isDown: true },
      { sequence: 2, action: 'confirm', isDown: false },
    ]);
    input.advanceFrame();
    expect(input.poll().transitions).toEqual([]);
  });

  it('records effective aggregate changes once, preserving release/repress and source-removal order', () => {
    const input = new InputManager();
    input.setActionState('keyboard', 'move.up', true);
    input.setActionState('keyboard', 'move.up', true);
    input.setActionState('touch', 'move.up', true);
    input.removeSource('keyboard');
    input.advanceFrame();
    const held = input.poll();
    expect(held.transitions).toEqual([{ sequence: 1, action: 'move.up', isDown: true }]);
    input.removeSource('touch');
    input.setActionState('keyboard', 'move.up', true);
    input.advanceFrame();
    expect(input.poll().transitions).toEqual([
      { sequence: 2, action: 'move.up', isDown: false },
      { sequence: 3, action: 'move.up', isDown: true },
    ]);
    expect(input.poll().isDown('move.up')).toBe(true);
    expect(held.isDown('move.up')).toBe(true);
    expect(held.transitions).toHaveLength(1);
    expect(Object.isFrozen(held.transitions)).toBe(true);
    expect(Object.isFrozen(held.transitions[0])).toBe(true);
  });

  it('rejects overflowing updates atomically and accepts releases after the next frame drains the buffer', () => {
    const input = new InputManager({ maxPendingTransitions: 2 });
    input.setActionState('keyboard', 'a', true);
    input.setActionState('keyboard', 'b', true);
    expect(() => input.removeSource('keyboard')).toThrow('capacity');
    input.advanceFrame();
    expect(input.poll().down).toEqual(['a', 'b']);
    expect(input.removeSource('keyboard')).toBe(true);
    input.advanceFrame();
    expect(input.poll().down).toEqual([]);
    expect(input.poll().transitions.map((edge) => edge.sequence)).toEqual([3, 4]);
  });

  it('tracks down, pressed and released edges per frame', () => {
    const input = new InputManager();
    input.setActionState('keyboard', 'move.left', true);
    input.advanceFrame();
    const pressed = input.poll();
    expect(pressed.isDown('move.left')).toBe(true);
    expect(pressed.wasPressed('move.left')).toBe(true);

    input.advanceFrame();
    expect(input.poll().wasPressed('move.left')).toBe(false);

    input.setActionState('keyboard', 'move.left', false);
    input.advanceFrame();
    const released = input.poll();
    expect(released.isDown('move.left')).toBe(false);
    expect(released.wasReleased('move.left')).toBe(true);
  });

  it('keeps an action down while any input source still holds it', () => {
    const input = new InputManager();
    input.setActionState('keyboard', 'confirm', true);
    input.setActionState('gamepad', 'confirm', true);
    input.advanceFrame();
    input.removeSource('keyboard');
    input.advanceFrame();
    expect(input.poll().isDown('confirm')).toBe(true);
    input.removeSource('gamepad');
    input.advanceFrame();
    expect(input.poll().wasReleased('confirm')).toBe(true);
  });

  it('validates actions and rejects use after disposal', () => {
    const input = new InputManager();
    expect(() => input.setActionState('', 'jump', true)).toThrow('sourceId');
    input.dispose();
    expect(() => input.advanceFrame()).toThrow('disposed');
  });
});
