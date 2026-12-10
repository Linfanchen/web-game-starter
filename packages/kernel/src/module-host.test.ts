import { describe, expect, it, vi } from 'vitest';
import { EventBus, ModuleHost, ServiceContainer } from './index.js';

const logger = {
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
};

describe('ModuleHost', () => {
  it('starts dependencies first and stops in reverse order', async () => {
    const calls: string[] = [];
    const host = new ModuleHost(
      [
        {
          id: 'game',
          dependencies: ['render'],
          start: () => {
            calls.push('start:game');
          },
          stop: () => {
            calls.push('stop:game');
          },
        },
        {
          id: 'render',
          start: () => {
            calls.push('start:render');
          },
          stop: () => {
            calls.push('stop:render');
          },
        },
      ],
      { services: new ServiceContainer(), events: new EventBus(), logger },
    );

    expect(host.moduleOrder).toEqual(['render', 'game']);
    await host.start();
    await host.stop();

    expect(calls).toEqual(['start:render', 'start:game', 'stop:game', 'stop:render']);
    expect(host.state).toBe('stopped');
  });

  it('rolls back already-started modules when a later module fails', async () => {
    const calls: string[] = [];
    const host = new ModuleHost(
      [
        {
          id: 'first',
          start: () => {
            calls.push('start:first');
          },
          stop: () => {
            calls.push('stop:first');
          },
        },
        {
          id: 'broken',
          dependencies: ['first'],
          start: () => {
            calls.push('start:broken');
            throw new Error('boot failed');
          },
          stop: () => {
            calls.push('stop:broken');
          },
        },
      ],
      { services: new ServiceContainer(), logger },
    );

    await expect(host.start()).rejects.toThrow('boot failed');
    expect(calls).toEqual(['start:first', 'start:broken', 'stop:broken', 'stop:first']);
    expect(host.state).toBe('failed');
  });

  it('rejects pending startup and cleans up once when shutdown is requested', async () => {
    const calls: string[] = [];
    let releaseStart!: () => void;
    const gate = new Promise<void>((resolve) => {
      releaseStart = resolve;
    });
    const host = new ModuleHost(
      [
        {
          id: 'async-module',
          start: async () => {
            calls.push('start:begin');
            await gate;
            calls.push('start:end');
          },
          stop: () => {
            calls.push('stop');
          },
        },
      ],
      { services: new ServiceContainer(), logger },
    );

    const starting = host.start();
    const rejectedStart = expect(starting).rejects.toThrow('ModuleHost shutdown requested.');
    const stopping = host.stop();
    expect(host.stop()).toBe(stopping);
    releaseStart();
    await Promise.all([rejectedStart, stopping]);
    await host.stop();

    expect(calls).toEqual(['start:begin', 'start:end', 'stop']);
    expect(host.state).toBe('stopped');
  });

  it('shares one in-flight startup operation across concurrent callers', async () => {
    let starts = 0;
    let releaseStart!: () => void;
    const gate = new Promise<void>((resolve) => {
      releaseStart = resolve;
    });
    const host = new ModuleHost(
      [
        {
          id: 'module',
          start: async () => {
            starts += 1;
            await gate;
          },
        },
      ],
      { services: new ServiceContainer(), logger },
    );

    const first = host.start();
    const second = host.start();
    expect(starts).toBe(1);
    releaseStart();
    await Promise.all([first, second]);
    expect(host.state).toBe('running');
  });

  it('passes a typed event bus through ModuleContext', async () => {
    interface GameEvents {
      scoreChanged: { score: number };
    }
    const events = new EventBus<GameEvents>();
    let observedScore = 0;
    events.on('scoreChanged', (payload) => {
      observedScore = payload.score;
    });
    const host = new ModuleHost<GameEvents>(
      [
        {
          id: 'publisher',
          start: (context) => {
            context.events.emit('scoreChanged', { score: 7 });
          },
        },
      ],
      { services: new ServiceContainer(), events, logger },
    );
    await host.start();
    expect(observedScore).toBe(7);
    await host.stop();
  });

  it('rejects missing dependencies and cycles at construction', () => {
    expect(
      () =>
        new ModuleHost([{ id: 'a', dependencies: ['missing'], start: () => undefined }], {
          services: new ServiceContainer(),
          logger,
        }),
    ).toThrow('requires missing module');

    expect(
      () =>
        new ModuleHost(
          [
            { id: 'a', dependencies: ['b'], start: () => undefined },
            { id: 'b', dependencies: ['a'], start: () => undefined },
          ],
          { services: new ServiceContainer(), logger },
        ),
    ).toThrow('cycle');
  });
});

it('exposes an AbortSignal and aborts modules when shutdown begins', async () => {
  const calls: string[] = [];
  const host = new ModuleHost(
    [
      {
        id: 'cooperative-module',
        start: ({ signal }) =>
          new Promise<void>((_resolve, reject) => {
            signal.addEventListener(
              'abort',
              () => {
                calls.push('aborted');
                reject(signal.reason);
              },
              { once: true },
            );
          }),
        stop: () => {
          calls.push('stop');
        },
      },
    ],
    { services: new ServiceContainer(), logger },
  );

  const starting = host.start();
  await Promise.resolve();
  const stopping = host.stop();
  await expect(starting).rejects.toBeDefined();
  await stopping;
  expect(calls).toEqual(['aborted', 'stop']);
  expect(host.state).toBe('stopped');
});

it('times out a hung module start and rolls it back', async () => {
  const stop = vi.fn();
  const host = new ModuleHost(
    [{ id: 'hung-start', start: () => new Promise<void>(() => undefined), stop }],
    { services: new ServiceContainer(), logger, startTimeoutMs: 5 },
  );

  await expect(host.start()).rejects.toThrow('timed out');
  expect(stop).toHaveBeenCalledTimes(1);
  expect(host.state).toBe('failed');
});

it('continues shutdown after a module stop timeout', async () => {
  const calls: string[] = [];
  const host = new ModuleHost(
    [
      { id: 'first', start: () => undefined, stop: () => new Promise<void>(() => undefined) },
      {
        id: 'second',
        start: () => undefined,
        stop: () => {
          calls.push('second-stopped');
        },
      },
    ],
    { services: new ServiceContainer(), logger, stopTimeoutMs: 5 },
  );

  await host.start();
  await expect(host.stop()).rejects.toThrow('failed to stop');
  expect(calls).toEqual(['second-stopped']);
  expect(host.state).toBe('stopped');
});
