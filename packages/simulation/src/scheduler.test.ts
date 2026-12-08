import { describe, expect, it, vi } from 'vitest';
import { GameScheduler } from './scheduler.js';

describe('GameScheduler', () => {
  it('executes one-shot tasks in due-time order', () => {
    const scheduler = new GameScheduler();
    const calls: string[] = [];
    scheduler.scheduleOnce(2, () => calls.push('later'));
    scheduler.scheduleOnce(1, () => calls.push('first'));
    scheduler.update(1.5);
    expect(calls).toEqual(['first']);
    scheduler.update(0.5);
    expect(calls).toEqual(['first', 'later']);
  });

  it('runs repeating tasks at most once per update and skips excessive catch-up', () => {
    const scheduler = new GameScheduler();
    const callback = vi.fn();
    scheduler.scheduleRepeating(1, callback);
    scheduler.update(5);
    expect(callback).toHaveBeenCalledTimes(1);
    scheduler.update(1);
    expect(callback).toHaveBeenCalledTimes(2);
  });

  it('supports cancellation and clear', () => {
    const scheduler = new GameScheduler();
    const callback = vi.fn();
    const id = scheduler.scheduleOnce(1, callback);
    expect(scheduler.cancel(id)).toBe(true);
    scheduler.scheduleOnce(1, callback);
    scheduler.clear();
    scheduler.update(2);
    expect(callback).not.toHaveBeenCalled();
  });
});
