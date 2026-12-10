import { describe, expect, it, vi } from 'vitest';
import { InputManager, TickInputQueue } from '@wgs/input';
import { BrowserInputController } from './browser-input-controller.js';
import { GamepadInputAdapter } from './gamepad-input-adapter.js';
import { KeyboardInputAdapter } from './keyboard-input-adapter.js';
import { TouchInputAdapter } from './pointer-action-adapter.js';

describe('pointer cancellation input boundary', () => {
  it.each(['pointercancel', 'lostpointercapture'])(
    'retains a fast touch and its %s release without generating duplicate edges',
    (end) => {
      class Surface extends EventTarget {
        dataset = { wgsAction: 'confirm' };
        closest() {
          return this;
        }
        contains(value: unknown) {
          return value === this;
        }
        setPointerCapture() {}
      }
      vi.stubGlobal('Element', Surface);
      const target = new Surface();
      const input = new InputManager();
      const adapter = new TouchInputAdapter(input, { target: target as unknown as HTMLElement });
      try {
        const send = (type: string) => {
          const event = new Event(type, { cancelable: true });
          Object.defineProperties(event, {
            pointerId: { value: 1 },
            pointerType: { value: 'touch' },
          });
          target.dispatchEvent(event);
        };
        send('pointerdown');
        send(end);
        send('pointerup');
        input.advanceFrame();
        const queue = new TickInputQueue();
        queue.enqueue(1, input.poll().transitions);
        const frame = queue.consume(1);
        expect(frame.down).toEqual([]);
        expect(frame.transitions.map((event) => event.isDown)).toEqual([true, false]);
        expect(queue.consume(2).transitions).toEqual([]);
        queue.dispose();
      } finally {
        adapter.dispose();
        input.dispose();
        vi.unstubAllGlobals();
      }
    },
  );
});

describe('GamepadInputAdapter', () => {
  it('merges axes, d-pad and aliased buttons before emitting effective edges', () => {
    const input = new InputManager();
    const buttons = Array.from({ length: 16 }, (_, index) => ({
      pressed: index === 0,
      touched: false,
      value: index === 0 ? 1 : 0,
    }));
    let pads: Gamepad[] = [
      { index: 0, connected: true, axes: [-0.8, 0], buttons } as unknown as Gamepad,
    ];
    const adapter = new GamepadInputAdapter(input, {
      getGamepads: () => pads,
      buttonActions: { 0: 'confirm', 1: 'confirm', 14: 'move.left' },
    });
    adapter.poll();
    input.advanceFrame();
    expect(input.poll().down).toEqual(['confirm', 'move.left']);
    adapter.poll();
    input.advanceFrame();
    expect(input.poll().transitions).toEqual([]);
    buttons[0]!.pressed = false;
    buttons[1]!.pressed = true;
    adapter.poll();
    input.advanceFrame();
    expect(input.poll().transitions).toEqual([]);
    pads = [];
    adapter.poll();
    input.advanceFrame();
    expect(input.poll().down).toEqual([]);
    expect(input.poll().transitions.map((event) => event.isDown)).toEqual([false, false]);
    adapter.dispose();
    input.dispose();
  });

  it('maps axes and buttons to logical actions and releases disconnected pads', () => {
    const input = new InputManager();
    let pads: Array<Gamepad | null> = [
      {
        id: 'test-pad',
        index: 0,
        connected: true,
        mapping: 'standard',
        timestamp: 1,
        axes: [-0.8, 0.1],
        buttons: Array.from({ length: 16 }, (_, index) => ({
          pressed: index === 0,
          touched: false,
          value: index === 0 ? 1 : 0,
        })),
        vibrationActuator: null,
      } as unknown as Gamepad,
    ];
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
  it('cleans up a controller with more held actions than its transition buffer can contain', () => {
    const target = new EventTarget();
    const removed = vi.spyOn(target, 'removeEventListener');
    const controller = new BrowserInputController({
      input: { maxPendingTransitions: 1 },
      keyboard: { target: target as Window },
      gamepad: false,
    });
    for (const code of ['KeyW', 'KeyD']) {
      const event = new Event('keydown') as KeyboardEvent;
      Object.defineProperty(event, 'code', { value: code });
      target.dispatchEvent(event);
      controller.advanceFrame();
    }
    expect(controller.manager.poll().down).toHaveLength(2);
    controller.dispose();
    controller.dispose();
    expect(removed.mock.calls.map(([event]) => event)).toEqual(['keydown', 'keyup', 'blur']);
    expect(() => controller.manager.poll()).toThrow('disposed');
    expect(controller.manager.removeSource('keyboard')).toBe(false);
  });

  it('delivers between-frame taps and focus-loss releases to the next tick without repeated keydown edges', () => {
    const target = new EventTarget();
    const controller = new BrowserInputController({
      keyboard: { target: target as Window, preventDefault: [] },
      gamepad: false,
    });
    const queue = new TickInputQueue();
    const key = (type: 'keydown' | 'keyup', code: string, repeat = false) => {
      const event = new Event(type) as KeyboardEvent;
      Object.defineProperties(event, { code: { value: code }, repeat: { value: repeat } });
      target.dispatchEvent(event);
    };
    key('keydown', 'Space');
    key('keyup', 'Space');
    key('keydown', 'KeyW');
    key('keydown', 'KeyW', true);
    queue.enqueue(1, controller.advanceFrame().transitions);
    target.dispatchEvent(new Event('blur'));
    queue.enqueue(1, controller.advanceFrame().transitions);
    const tick = queue.consume(1);
    expect(tick.transitions.map((event) => [event.action, event.isDown])).toEqual([
      ['confirm', true],
      ['confirm', false],
      ['move.up', true],
      ['move.up', false],
    ]);
    expect(tick.down).toEqual([]);
    expect(queue.consume(2).transitions).toEqual([]);
    controller.dispose();
    queue.dispose();
  });

  it('keeps an action held until every physical key mapped to it is released', () => {
    const input = new InputManager();
    const target = new EventTarget();
    const adapter = new KeyboardInputAdapter(input, {
      target: target as Window,
      preventDefault: [],
    });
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
