import { describe, expect, it, vi } from 'vitest';
import { composeResources } from './compose-resources.js';

describe('composeResources', () => {
  it('returns the mounted value and shares reverse-order shutdown', async () => {
    const calls: string[] = [];
    const mounted = await composeResources((scope) => {
      scope.defer(() => {
        calls.push('first');
      });
      scope.defer(async () => {
        await Promise.resolve();
        calls.push('second');
      });
      return { name: 'game' };
    });
    expect(mounted.value.name).toBe('game');
    const first = mounted.dispose();
    expect(mounted.dispose()).toBe(first);
    await first;
    expect(calls).toEqual(['second', 'first']);
  });
  it('rolls back synchronous and asynchronous initialization failures', async () => {
    for (const asyncSetup of [false, true]) {
      const cleanup = vi.fn();
      const failure = Error('startup');
      await expect(
        composeResources((scope) => {
          scope.defer(cleanup);
          if (asyncSetup) return Promise.reject(failure);
          throw failure;
        }),
      ).rejects.toBe(failure);
      expect(cleanup).toHaveBeenCalledTimes(1);
    }
  });
  it('preserves the original failure and all cleanup failures', async () => {
    const failure = Error('startup'),
      cleanup = Error('cleanup');
    const final = vi.fn();
    await expect(
      composeResources((scope) => {
        scope.defer(final);
        scope.defer(() => {
          throw cleanup;
        });
        throw failure;
      }),
    ).rejects.toMatchObject({ errors: [failure, { errors: [cleanup] }] });
    expect(final).toHaveBeenCalledTimes(1);
  });
});
