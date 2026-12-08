import type { ServiceRegistry, ServiceToken } from '@wgs/contracts';

/** Minimal explicit service registry. It does not instantiate or own service lifetimes. */
export class ServiceContainer implements ServiceRegistry {
  private readonly values = new Map<symbol, unknown>();

  provide<T>(token: ServiceToken<T>, value: T): void {
    if (this.values.has(token.key)) {
      throw new Error(`Service already registered: ${token.description}`);
    }
    this.values.set(token.key, value);
  }

  get<T>(token: ServiceToken<T>): T {
    if (!this.values.has(token.key)) {
      throw new Error(`Service not registered: ${token.description}`);
    }
    return this.values.get(token.key) as T;
  }

  has<T>(token: ServiceToken<T>): boolean {
    return this.values.has(token.key);
  }

  remove<T>(token: ServiceToken<T>): boolean {
    return this.values.delete(token.key);
  }

  clear(): void {
    this.values.clear();
  }

  get size(): number {
    return this.values.size;
  }
}
