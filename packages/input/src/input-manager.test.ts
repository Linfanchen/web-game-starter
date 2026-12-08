import { describe, expect, it } from 'vitest';
import { InputManager } from './input-manager.js';

describe('InputManager', () => {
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
