import type { MaybePromise } from '@wgs/contracts';
import { ResourceScope } from './resource-scope.js';

export interface ResourceComposition<T> {
  readonly value: T;
  dispose(): Promise<void>;
}

/** Explicit composition with one owner for failed initialization and normal shutdown. */
export async function composeResources<T>(
  setup: (scope: ResourceScope) => MaybePromise<T>,
): Promise<ResourceComposition<T>> {
  const scope = new ResourceScope();
  try {
    const value = await setup(scope);
    return { value, dispose: () => scope.dispose() };
  } catch (error) {
    try {
      await scope.dispose();
    } catch (cleanupError) {
      throw new AggregateError(
        [error, cleanupError],
        'Resource composition initialization and rollback failed.',
      );
    }
    throw error;
  }
}
