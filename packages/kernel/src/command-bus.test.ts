import { describe, expect, expectTypeOf, it } from 'vitest';
import { CommandBus, type CommandDefinition } from './command-bus.js';

interface Commands {
  double: CommandDefinition<{ value: number }, number>;
  ping: CommandDefinition<undefined, string>;
}

// Checked by the package's tsc invocation; never execute invalid calls.
function checkCommandTypes(bus: CommandBus<Commands>): void {
  expectTypeOf(bus.execute('double', { value: 2 })).toEqualTypeOf<Promise<number>>();
  // @ts-expect-error Unknown command names cannot be registered.
  bus.register('missing', () => 1);
  // @ts-expect-error Unknown command names cannot be executed.
  void bus.execute('missing', undefined);
  // @ts-expect-error Payload must match the selected command.
  void bus.execute('double', { value: '2' });
  // @ts-expect-error Payload from another command must not widen the command key.
  void bus.execute('double', undefined);
  // @ts-expect-error Handler output must match the selected command.
  bus.register('double', ({ value }) => String(value));
  // @ts-expect-error Handler input must match the selected command.
  bus.register('double', (input: string) => input.length);
  // @ts-expect-error Async handler output must match the selected command.
  bus.register('double', async () => 'wrong');
}
void checkCommandTypes;

describe('CommandBus', () => {
  it('registers, executes and unregisters a typed handler', async () => {
    const bus = new CommandBus<Commands>();
    const unregister = bus.register('double', ({ value }) => value * 2);
    const result = bus.execute('double', { value: 21 });
    expectTypeOf(result).toEqualTypeOf<Promise<number>>();
    await expect(result).resolves.toBe(42);
    unregister();
    unregister();
    expect(bus.has('double')).toBe(false);
    await expect(bus.execute('double', { value: 1 })).rejects.toThrow('No handler registered');
  });

  it('does not let an old disposer remove a newer handler', async () => {
    const bus = new CommandBus<Commands>();
    const staleDisposer = bus.register('ping', () => 'old');
    bus.clear();
    bus.register('ping', () => 'new');
    staleDisposer();
    await expect(bus.execute('ping', undefined)).resolves.toBe('new');
  });

  it('supports async handlers and propagates failures', async () => {
    const bus = new CommandBus<Commands>();
    const unregister = bus.register('ping', async () => 'pong');
    await expect(bus.execute('ping', undefined)).resolves.toBe('pong');
    expect(() => bus.register('ping', () => 'duplicate')).toThrow('already registered');
    unregister();
    const failure = new Error('command failed');
    bus.register('ping', async () => {
      throw failure;
    });
    await expect(bus.execute('ping', undefined)).rejects.toBe(failure);
    bus.clear();
    bus.register('double', () => {
      throw failure;
    });
    await expect(bus.execute('double', { value: 1 })).rejects.toBe(failure);
  });
});
