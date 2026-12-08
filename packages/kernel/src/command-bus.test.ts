import { describe, expect, it } from 'vitest';
import { CommandBus } from './command-bus.js';

describe('CommandBus', () => {
  it('registers, executes and unregisters a command handler', async () => {
    const bus = new CommandBus();
    const unregister = bus.register<{ value: number }, number>('double', ({ value }) => value * 2);
    await expect(bus.execute('double', { value: 21 })).resolves.toBe(42);
    unregister();
    expect(bus.has('double')).toBe(false);
  });

  it('does not let an old disposer remove a newer handler', async () => {
    const bus = new CommandBus();
    const staleDisposer = bus.register('ping', () => 'old');
    bus.clear();
    bus.register('ping', () => 'new');
    staleDisposer();
    await expect(bus.execute('ping', undefined)).resolves.toBe('new');
  });
});
