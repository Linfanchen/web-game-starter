import { describe, expect, it, vi } from 'vitest';
import { EventBus } from './event-bus.js';

describe('EventBus', () => {
  it('preserves event-name and payload types when an event map is supplied', () => {
    interface GameEvents {
      scoreChanged: { score: number };
    }
    const bus = new EventBus<GameEvents>();
    let observedScore = 0;
    bus.on('scoreChanged', (payload) => {
      observedScore = payload.score;
    });
    bus.emit('scoreChanged', { score: 42 });
    expect(observedScore).toBe(42);
  });

  it('supports one-time listeners and idempotent unsubscribe', () => {
    const bus = new EventBus();
    const handler = vi.fn();
    const unsubscribe = bus.once('ready', handler);
    bus.emit('ready', { ok: true });
    bus.emit('ready', { ok: false });
    unsubscribe();
    expect(handler).toHaveBeenCalledTimes(1);
    expect(bus.listenerCount('ready')).toBe(0);
  });

  it('continues dispatching listeners and reports errors after dispatch', () => {
    const bus = new EventBus();
    const later = vi.fn();
    bus.on('tick', () => {
      throw new Error('listener failed');
    });
    bus.on('tick', later);
    expect(() => bus.emit('tick', 1)).toThrow('listener failed');
    expect(later).toHaveBeenCalledWith(1);
  });

  it('does not call a listener removed during dispatch', () => {
    const bus = new EventBus();
    const second = vi.fn();
    let removeSecond: () => void = () => undefined;
    bus.on('tick', () => removeSecond());
    removeSecond = bus.on('tick', second);
    bus.emit('tick', null);
    expect(second).not.toHaveBeenCalled();
  });
});
