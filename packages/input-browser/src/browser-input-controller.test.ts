import { describe, expect, it } from 'vitest';
import { InputManager } from '@wgs/input';
import { GamepadInputAdapter } from './gamepad-input-adapter.js';
import { KeyboardInputAdapter } from './keyboard-input-adapter.js';

describe('GamepadInputAdapter', () => {
  it('maps axes and buttons to logical actions and releases disconnected pads', () => {
    const input = new InputManager();
    let pads: Array<Gamepad | null> = [{
      id: 'test-pad', index: 0, connected: true, mapping: 'standard', timestamp: 1,
      axes: [-0.8, 0.1], buttons: Array.from({ length: 16 }, (_, index) => ({ pressed: index === 0, touched: false, value: index === 0 ? 1 : 0 })),
      vibrationActuator: null,
    } as unknown as Gamepad];
    const adapter = new GamepadInputAdapter(input, { getGamepads: () => pads });
    adapter.poll();
    input.advanceFrame();
    expect(input.poll().isDown('move.left')).toBe(true);
    expect(input.poll().wasPressed('confirm')).toBe(true);
    pads = [];
    adapter.poll();
    input.advanceFrame();
    expect(input.poll().wasReleased('move.left')).toBe(true);
    adapter.dispose();
    input.dispose();
  });
});


describe('KeyboardInputAdapter', () => {
  it('keeps an action held until every physical key mapped to it is released', () => {
    const input = new InputManager();
    const target = new EventTarget();
    const adapter = new KeyboardInputAdapter(input, { target: target as Window, preventDefault: [] });
    const dispatchKey = (type: 'keydown' | 'keyup', code: string): void => {
      const event = new Event(type, { cancelable: true }) as KeyboardEvent;
      Object.defineProperty(event, 'code', { value: code });
      target.dispatchEvent(event);
    };

    dispatchKey('keydown', 'KeyW');
    dispatchKey('keydown', 'ArrowUp');
    input.advanceFrame();
    expect(input.poll().isDown('move.up')).toBe(true);
    dispatchKey('keyup', 'KeyW');
    input.advanceFrame();
    expect(input.poll().isDown('move.up')).toBe(true);
    dispatchKey('keyup', 'ArrowUp');
    input.advanceFrame();
    expect(input.poll().wasReleased('move.up')).toBe(true);

    adapter.dispose();
    input.dispose();
  });
});
