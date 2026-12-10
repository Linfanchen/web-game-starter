import { expect, test } from '@playwright/test';

for (const kind of ['pixi', 'three'] as const) {
  test(`${kind} renders, resizes, pauses, and remounts with its installed SDK`, async ({
    page,
  }) => {
    await page.goto('http://127.0.0.1:4181/');
    const outcome = await page.evaluate(async (kind) => {
      const moduleUrl = '/src/browser-fixture.ts';
      const { mountTestRuntime } = await import(moduleUrl);
      const host = document.querySelector<HTMLElement>('#surface')!;
      const nextFrame = () => new Promise(requestAnimationFrame);
      const waitForFrames = async (getFrames: () => number, minimum: number) => {
        for (let frame = 0; frame < 120 && getFrames() < minimum; frame += 1) await nextFrame();
        return getFrames();
      };
      const first = await mountTestRuntime(kind, host);
      try {
        const initial = await waitForFrames(first.getFrames, 2);
        first.lifecycle.pause();
        const paused = first.getFrames();
        await nextFrame();
        await nextFrame();
        const afterPause = first.getFrames();
        host.style.width = '400px';
        await nextFrame();
        await nextFrame();
        const canvasWidth = first.runtime.canvas.getBoundingClientRect().width;
        first.lifecycle.resume();
        const resumed = await waitForFrames(first.getFrames, paused + 2);
        first.lifecycle.pause();
        const cleanup = first.lifecycle.destroy();
        const sharedDestroy = cleanup === first.lifecycle.destroy();
        await cleanup;
        const stopped = first.getFrames();
        await nextFrame();
        const afterDestroy = first.getFrames();
        const afterFirst = host.querySelectorAll('canvas').length;
        const second = await mountTestRuntime(kind, host);
        try {
          const afterRemount = host.querySelectorAll('canvas').length;
          const remountedFrames = await waitForFrames(second.getFrames, 2);
          return {
            initial,
            paused,
            afterPause,
            canvasWidth,
            resumed,
            sharedDestroy,
            stopped,
            afterDestroy,
            afterFirst,
            afterRemount,
            remountedFrames,
          };
        } finally {
          await second.lifecycle.destroy();
        }
      } finally {
        await first.lifecycle.destroy();
      }
    }, kind);
    expect(outcome.initial).toBeGreaterThanOrEqual(2);
    expect(outcome.afterPause).toBe(outcome.paused);
    expect(outcome.canvasWidth).toBe(400);
    expect(outcome.resumed).toBeGreaterThan(outcome.paused);
    expect(outcome.sharedDestroy).toBe(true);
    expect(outcome.afterDestroy).toBe(outcome.stopped);
    expect(outcome.afterFirst).toBe(0);
    expect(outcome.afterRemount).toBe(1);
    expect(outcome.remountedFrames).toBeGreaterThanOrEqual(2);
    await expect(page.locator('#surface canvas')).toHaveCount(0);
  });
}

test('Three pauses and resumes through real WebGL context loss and restoration', async ({
  page,
}) => {
  await page.goto('http://127.0.0.1:4181/');
  const states = await page.evaluate(async () => {
    const moduleUrl = '/src/browser-fixture.ts';
    const { mountTestRuntime } = await import(moduleUrl);
    const host = document.querySelector<HTMLElement>('#surface')!;
    const { runtime, lifecycle } = await mountTestRuntime('three', host);
    try {
      const canvas: HTMLCanvasElement = runtime.canvas;
      const context = canvas.getContext('webgl2');
      const extension = context?.getExtension('WEBGL_lose_context');
      if (!extension) throw new Error('WEBGL_lose_context is unavailable.');
      const lost = new Promise<Event>((resolve) =>
        canvas.addEventListener('webglcontextlost', resolve, { once: true }),
      );
      extension.loseContext();
      const event = await lost;
      const lostState = runtime.state;
      // Give Chromium a turn to apply preventDefault to the dispatched loss event.
      await new Promise(requestAnimationFrame);
      const restored = new Promise<void>((resolve) =>
        canvas.addEventListener('webglcontextrestored', () => resolve(), { once: true }),
      );
      extension.restoreContext();
      await restored;
      return { lostState, restoredState: runtime.state, willRestore: event.defaultPrevented };
    } finally {
      await lifecycle.destroy();
    }
  });
  expect(states).toEqual({ lostState: 'paused', restoredState: 'running', willRestore: true });
});
