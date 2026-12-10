import { describe, expect, it } from 'vitest';
import { SystemScheduler } from './system-scheduler.js';
import { World } from './world.js';

describe('SystemScheduler', () => {
  it('orders systems by phase, constraints and stable priority', () => {
    const scheduler = new SystemScheduler();
    const order: string[] = [];
    scheduler.register({
      id: 'movement',
      phase: 'update',
      after: ['input'],
      update: () => order.push('movement'),
    });
    scheduler.register({
      id: 'render-sync',
      phase: 'post-update',
      update: () => order.push('render-sync'),
    });
    scheduler.register({ id: 'input', phase: 'pre-update', update: () => order.push('input') });
    scheduler.run(new World(), 1 / 60, 1);
    expect(order).toEqual(['input', 'movement', 'render-sync']);
  });

  it('rejects a dependency that contradicts fixed phase order', () => {
    const scheduler = new SystemScheduler();
    scheduler.register({
      id: 'input',
      phase: 'pre-update',
      after: ['movement'],
      update: () => undefined,
    });
    scheduler.register({ id: 'movement', phase: 'update', update: () => undefined });
    expect(() => scheduler.run(new World(), 1 / 60, 1)).toThrow(/contradicts phase order/i);
  });

  it('rejects cycles and unknown dependencies', () => {
    const cycle = new SystemScheduler();
    cycle.register({ id: 'a', before: ['b'], update: () => undefined });
    cycle.register({ id: 'b', before: ['a'], update: () => undefined });
    expect(() => cycle.run(new World(), 1 / 60, 1)).toThrow(/cycle/i);

    const missing = new SystemScheduler();
    missing.register({ id: 'a', after: ['missing'], update: () => undefined });
    expect(() => missing.run(new World(), 1 / 60, 1)).toThrow(/unknown/i);
  });
});
