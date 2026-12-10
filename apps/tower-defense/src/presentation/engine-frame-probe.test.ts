import { EventEmitter } from 'node:events';
import { ResourceScope } from '@wgs/kernel';
import { expect, it, vi } from 'vitest';
import { instrumentEngineFrames } from './engine-frame-probe.js';

it('brackets engine work beyond scene update, rejects incomplete frames and removes all hooks on cleanup', async () => {
  const events = new EventEmitter();
  const scope = new ResourceScope();
  const clock = vi.spyOn(performance, 'now');
  const measure = vi.spyOn(performance, 'measure');
  try {
    instrumentEngineFrames(events, scope, () => ({ phase: 'running', replaying: false }));
    events.emit('postrender');
    expect(measure).not.toHaveBeenCalled();
    clock.mockReturnValue(100);
    events.emit('prestep');
    clock.mockReturnValue(105);
    events.emit('prerender');
    clock.mockReturnValue(145);
    events.emit('postrender');
    expect(measure).toHaveBeenCalledExactlyOnceWith('waypoint.engine-frame', {
      start: 100,
      end: 145,
      detail: { beforeRenderMs: 5, renderMs: 40, phase: 'running', replaying: false },
    });
    events.emit('postrender');
    expect(measure).toHaveBeenCalledTimes(1);
    await scope.dispose();
    expect(events.eventNames()).toEqual([]);
  } finally {
    await scope.dispose();
    performance.clearMeasures('waypoint.engine-frame');
    vi.restoreAllMocks();
  }
});
