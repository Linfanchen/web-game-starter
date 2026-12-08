export type CommandHandler<TInput, TOutput> = (input: TInput) => TOutput | Promise<TOutput>;
type UnknownHandler = (input: unknown) => unknown | Promise<unknown>;

/** Routes application commands to one registered handler per command type. */
export class CommandBus {
  private readonly handlers = new Map<string, UnknownHandler>();

  register<TInput, TOutput>(
    commandType: string,
    handler: CommandHandler<TInput, TOutput>,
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

  async execute<TInput, TOutput>(commandType: string, input: TInput): Promise<TOutput> {
    const handler = this.handlers.get(commandType);
    if (!handler) throw new Error(`No handler registered for command: ${commandType}`);
    return (await handler(input)) as TOutput;
  }

  has(commandType: string): boolean {
    return this.handlers.has(commandType);
  }

  clear(): void {
    this.handlers.clear();
  }
}
