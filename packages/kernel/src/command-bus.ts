export type CommandHandler<TInput, TOutput> = (input: TInput) => TOutput | Promise<TOutput>;
type UnknownHandler = (input: unknown) => unknown | Promise<unknown>;

export interface CommandDefinition<TInput = unknown, TOutput = unknown> {
  readonly input: TInput;
  readonly output: TOutput;
}

/** Routes application commands to one registered handler per command type. */
export class CommandBus<TCommands extends { [TKey in keyof TCommands]: CommandDefinition }> {
  private readonly handlers = new Map<string, UnknownHandler>();

  register<TKey extends keyof TCommands & string>(
    commandType: TKey,
    handler: CommandHandler<NoInfer<TCommands[TKey]['input']>, NoInfer<TCommands[TKey]['output']>>,
  ): () => void {
    if (!commandType.trim()) throw new Error('Command type cannot be empty.');
    if (this.handlers.has(commandType)) {
      throw new Error(`Command handler already registered: ${commandType}`);
    }

    const registered = handler as UnknownHandler;
    this.handlers.set(commandType, registered);
    let active = true;
    return () => {
      if (!active) return;
      active = false;
      // A stale disposer must not remove a newer registration for the same key.
      if (this.handlers.get(commandType) === registered) this.handlers.delete(commandType);
    };
  }

  async execute<TKey extends keyof TCommands & string>(
    commandType: TKey,
    input: NoInfer<TCommands[TKey]['input']>,
  ): Promise<TCommands[TKey]['output']> {
    const handler = this.handlers.get(commandType);
    if (!handler) throw new Error(`No handler registered for command: ${commandType}`);
    return (await handler(input)) as TCommands[TKey]['output'];
  }

  has(commandType: keyof TCommands & string): boolean {
    return this.handlers.has(commandType);
  }

  clear(): void {
    this.handlers.clear();
  }
}
