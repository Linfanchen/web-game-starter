import { describe, expect, it } from 'vitest';
import { createServiceToken } from '@wgs/contracts';
import { ServiceContainer } from './service-container.js';

describe('ServiceContainer', () => {
  it('registers and resolves a typed service token', () => {
    interface Clock {
      now(): number;
    }
    const clockToken = createServiceToken<Clock>('clock');
    const clock: Clock = { now: () => 123 };
    const services = new ServiceContainer();
    services.provide(clockToken, clock);
    expect(services.get(clockToken).now()).toBe(123);
    expect(services.has(clockToken)).toBe(true);
  });

  it('rejects duplicate registration and missing lookups', () => {
    const token = createServiceToken<number>('score');
    const services = new ServiceContainer();
    services.provide(token, 10);
    expect(() => services.provide(token, 20)).toThrow('already registered');
    expect(() => services.get(createServiceToken<number>('missing'))).toThrow('not registered');
  });
});
