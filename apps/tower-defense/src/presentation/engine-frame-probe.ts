import type { ResourceScope } from '@wgs/kernel';

interface EngineEvents {
  on(name: string, listener: () => void): unknown;
  off(name: string, listener: () => void): unknown;
}

/** Phaser Core's prestep/prerender/postrender bracket SDK update and render submission, not GPU completion. */
export function instrumentEngineFrames(
  events: EngineEvents,
  scope: Pick<ResourceScope, 'defer'>,
  state: () => { phase: string; replaying: boolean },
): void {
  let start: number | undefined;
  let render: number | undefined;
  const listen = (name: string, listener: () => void) => {
    events.on(name, listener);
    scope.defer(() => {
      events.off(name, listener);
    });
  };
  listen('prestep', () => {
    start = performance.now();
    render = undefined;
  });
  listen('prerender', () => {
    if (start !== undefined) render = performance.now();
  });
  listen('postrender', () => {
    const end = performance.now();
    if (start !== undefined && render !== undefined)
      performance.measure('waypoint.engine-frame', {
        start,
        end,
        detail: { beforeRenderMs: render - start, renderMs: end - render, ...state() },
      });
    start = undefined;
    render = undefined;
  });
}
