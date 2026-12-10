import { describe, expect, it, vi } from 'vitest';
import { ResourceScope } from './resource-scope.js';

describe('ResourceScope', () => {
  it('awaits cleanup in reverse acquisition order', async () => {
    const scope = new ResourceScope();
    const calls: string[] = [];
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    scope.defer(() => {
      calls.push('first');
    });
    scope.defer(async () => {
      calls.push('second:start');
      await gate;
      calls.push('second:end');
    });
    const disposing = scope.dispose();
    await Promise.resolve();
    expect(calls).toEqual(['second:start']);
    release();
    await disposing;
    expect(calls).toEqual(['second:start', 'second:end', 'first']);
  });

  it('shares concurrent and repeated disposal and rejects late registrations', async () => {
    const scope = new ResourceScope();
    const cleanup = vi.fn();
    scope.defer(cleanup);
    const first = scope.dispose();
    expect(scope.isDisposed).toBe(true);
    expect(scope.dispose()).toBe(first);
    expect(() => scope.defer(cleanup)).toThrow('disposed');
    await first;
    expect(scope.dispose()).toBe(first);
    expect(cleanup).toHaveBeenCalledTimes(1);
  });

  it('continues after sync and async failures and retains the same rejection', async () => {
    const scope = new ResourceScope();
    const syncFailure = new Error('sync');
    const asyncFailure = new Error('async');
    const finalCleanup = vi.fn();
    scope.defer(finalCleanup);
    scope.defer(() => {
      throw syncFailure;
    });
    scope.defer(async () => {
      throw asyncFailure;
    });
    const operation = scope.dispose();
    await expect(operation).rejects.toMatchObject({ errors: [asyncFailure, syncFailure] });
    expect(finalCleanup).toHaveBeenCalledTimes(1);
    expect(scope.dispose()).toBe(operation);
  });

  it('unwinds a partially initialized child before its parent resources', async () => {
    const root = new ResourceScope();
    const child = new ResourceScope();
    const calls: string[] = [];
    root.defer(() => {
      calls.push('parent');
    });
    root.defer(() => child.dispose());
    child.defer(() => {
      calls.push('child');
    });
    await root.dispose();
    expect(calls).toEqual(['child', 'parent']);
    expect(child.isDisposed).toBe(true);
  });

  it('can dispose an empty scope', async () => {
    await expect(new ResourceScope().dispose()).resolves.toBeUndefined();
  });
});
