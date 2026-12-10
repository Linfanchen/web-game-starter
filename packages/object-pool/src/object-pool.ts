export interface ObjectPoolOptions<TObject> {
  readonly create: () => TObject;
  /** Reset an object before it is returned to the idle pool. */
  readonly reset?: (object: TObject) => void;
  /** Permanently release an object when it cannot be retained. */
  readonly dispose?: (object: TObject) => void;
  readonly initialSize?: number;
  /** Maximum number of idle objects retained; active objects are not counted. */
  readonly maxRetained?: number;
}

export interface ObjectPoolStats {
  readonly createdTotal: number;
  readonly disposedTotal: number;
  readonly active: number;
  readonly available: number;
  readonly isDisposed: boolean;
}

/** Generic object pool. It owns pooled objects after creation until disposal. */
export class ObjectPool<TObject extends object> {
  private readonly free: TObject[] = [];
  private readonly active = new Set<TObject>();
  private createdTotal = 0;
  private disposedTotal = 0;
  private disposed = false;
  private readonly maxRetained: number;

  constructor(private readonly options: ObjectPoolOptions<TObject>) {
    this.maxRetained = options.maxRetained ?? 256;
    const initialSize = options.initialSize ?? 0;
    if (!Number.isInteger(initialSize) || initialSize < 0)
      throw new Error('initialSize must be a non-negative integer.');
    if (!Number.isInteger(this.maxRetained) || this.maxRetained < 0)
      throw new Error('maxRetained must be a non-negative integer.');
    if (initialSize > this.maxRetained) throw new Error('initialSize cannot exceed maxRetained.');
    try {
      for (let index = 0; index < initialSize; index += 1) this.free.push(this.createObject());
    } catch (error) {
      // A failed constructor has no caller that can dispose the objects it already owns.
      try {
        this.clearIdle();
      } catch (cleanup) {
        throw new AggregateError(
          [error, ...(cleanup instanceof AggregateError ? cleanup.errors : [cleanup])],
          'ObjectPool prewarm and rollback failed.',
        );
      }
      throw error;
    }
  }

  acquire(): TObject {
    this.assertOpen();
    const object = this.free.pop() ?? this.createObject();
    if (this.active.has(object))
      throw new Error('Object pool invariant violated: object is already active.');
    this.active.add(object);
    return object;
  }

  /** Returns false for foreign objects and duplicate releases. */
  release(object: TObject): boolean {
    if (!this.active.delete(object)) return false;
    try {
      this.options.reset?.(object);
    } catch (resetError) {
      try {
        this.disposeObject(object);
      } catch (disposeError) {
        throw new AggregateError(
          [resetError, disposeError],
          'Pool reset and disposal both failed.',
        );
      }
      throw resetError;
    }
    if (this.disposed || this.free.length >= this.maxRetained) {
      this.disposeObject(object);
    } else {
      this.free.push(object);
    }
    return true;
  }

  /** Releases all idle objects but leaves active objects checked out. */
  clearIdle(): void {
    const errors: unknown[] = [];
    while (this.free.length > 0) {
      try {
        this.disposeObject(this.free.pop()!);
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.length > 0)
      throw new AggregateError(errors, 'One or more pooled objects failed to dispose.');
  }

  /** Terminal disposal; active leases become invalid and must no longer be used. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    const errors: unknown[] = [];
    try {
      this.clearIdle();
    } catch (error) {
      if (error instanceof AggregateError) errors.push(...error.errors);
      else errors.push(error);
    }
    for (const object of this.active) {
      try {
        this.disposeObject(object);
      } catch (error) {
        errors.push(error);
      }
    }
    this.active.clear();
    if (errors.length > 0)
      throw new AggregateError(errors, 'ObjectPool disposal completed with errors.');
  }

  get stats(): ObjectPoolStats {
    return Object.freeze({
      createdTotal: this.createdTotal,
      disposedTotal: this.disposedTotal,
      active: this.active.size,
      available: this.free.length,
      isDisposed: this.disposed,
    });
  }

  private createObject(): TObject {
    const object = this.options.create();
    if ((typeof object !== 'object' || object === null) && typeof object !== 'function') {
      throw new Error('ObjectPool factory must return a non-null object.');
    }
    this.createdTotal += 1;
    return object;
  }

  private disposeObject(object: TObject): void {
    this.disposedTotal += 1;
    this.options.dispose?.(object);
  }

  private assertOpen(): void {
    if (this.disposed) throw new Error('ObjectPool has been disposed.');
  }
}
