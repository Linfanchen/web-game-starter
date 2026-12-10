import type { Dispose } from '@wgs/contracts';

/** Owns explicitly registered cleanup callbacks, released once in reverse order. */
export class ResourceScope {
  private readonly cleanups: Dispose[] = [];
  private disposeOperation?: Promise<void>;
  private closed = false;

  get isDisposed(): boolean {
    return this.closed;
  }

  /** Register immediately after acquiring a resource; registration transfers cleanup ownership. */
  defer(cleanup: Dispose): void {
    if (this.closed) throw new Error('Cannot register cleanup on a disposed ResourceScope.');
    this.cleanups.push(cleanup);
  }

  /** Concurrent and subsequent callers share the same result, including cleanup failures. */
  dispose(): Promise<void> {
    if (this.disposeOperation) return this.disposeOperation;
    this.closed = true;
    this.disposeOperation = Promise.resolve().then(() => this.releaseAll());
    return this.disposeOperation;
  }

  private async releaseAll(): Promise<void> {
    const errors: unknown[] = [];
    while (this.cleanups.length > 0) {
      const cleanup = this.cleanups.pop()!;
      try {
        await cleanup();
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.length > 0) throw new AggregateError(errors, 'ResourceScope cleanup failed.');
  }
}
