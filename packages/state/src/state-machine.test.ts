import { describe, expect, it, vi } from 'vitest';
import { StateMachine } from './state-machine.js';

type GameState = 'menu' | 'playing' | 'paused';

describe('StateMachine', () => {
  it('runs enter, exit and update hooks for valid transitions', () => {
    const calls: string[] = [];
    const machine = new StateMachine<GameState>({
      initial: 'menu',
      transitions: { menu: ['playing'], playing: ['paused', 'menu'], paused: ['playing', 'menu'] },
      states: {
        menu: { onEnter: () => calls.push('enter:menu'), onExit: () => calls.push('exit:menu') },
        playing: {
          onEnter: () => calls.push('enter:playing'),
          onUpdate: (dt) => calls.push(`update:${dt}`),
        },
        paused: { onEnter: () => calls.push('enter:paused') },
      },
    });
    machine.transition('playing');
    machine.update(0.016);
    expect(machine.state).toBe('playing');
    expect(calls).toEqual(['enter:menu', 'exit:menu', 'enter:playing', 'update:0.016']);
  });

  it('rejects transitions outside the declared transition graph', () => {
    const machine = new StateMachine<GameState>({
      initial: 'menu',
      transitions: { menu: ['playing'] },
      states: { menu: {}, playing: {}, paused: {} },
    });
    expect(() => machine.transition('paused')).toThrow('not allowed');
  });

  it('restores the previous state when an enter hook fails', () => {
    const machine = new StateMachine<GameState>({
      initial: 'menu',
      states: {
        menu: {},
        playing: {
          onEnter: vi.fn(() => {
            throw new Error('enter failed');
          }),
        },
        paused: {},
      },
    });
    expect(() => machine.transition('playing')).toThrow('enter failed');
    expect(machine.state).toBe('menu');
  });
});
