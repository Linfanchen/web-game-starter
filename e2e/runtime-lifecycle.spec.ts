import { expect, test } from '@playwright/test';

test('Gem Runner can shut down while paused and mount again in the same host', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const moduleUrl = '/src/game/create-game.ts';
    const { createDemoGame } = await import(moduleUrl);
    const host = document.createElement('div');
    host.style.cssText = 'width: 640px; height: 360px';
    document.body.append(host);
    const first = await createDemoGame(host);
    first.pause();
    const cleanup = first.destroy();
    const shared = cleanup === first.destroy();
    await cleanup;
    const afterFirst = host.querySelectorAll('canvas').length;
    const second = await createDemoGame(host);
    const afterRemount = host.querySelectorAll('canvas').length;
    await second.destroy();
    const afterSecond = host.querySelectorAll('canvas').length;
    return { shared, afterFirst, afterRemount, afterSecond };
  });
  expect(result).toEqual({ shared: true, afterFirst: 0, afterRemount: 1, afterSecond: 0 });
});

for (const { url, canvas } of [
  { url: '/gem-runner.html', canvas: '#game-container canvas' },
  { url: 'http://127.0.0.1:4175/', canvas: '#game canvas' },
]) {
  test(`${url} preserves the canvas on cached navigation and removes it on terminal exit`, async ({
    page,
  }) => {
    await page.goto(url);
    const surface = page.locator(canvas);
    await expect(surface).toBeVisible();
    expect(
      await surface.evaluate(async (element) => {
        window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
        window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
        await new Promise(requestAnimationFrame);
        return element.isConnected;
      }),
    ).toBe(true);
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')));
    await expect(surface).toHaveCount(0);
  });

  test(`${url} rolls back terminal navigation during Phaser startup`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript((selector) => {
      const observer = new MutationObserver(() => {
        if (!document.querySelector(selector)) return;
        observer.disconnect();
        document.documentElement.dataset.lifecycleExit = 'requested';
        window.dispatchEvent(new PageTransitionEvent('pagehide'));
      });
      observer.observe(document, { childList: true, subtree: true });
    }, canvas);
    await page.goto(url);
    await expect(page.locator('html')).toHaveAttribute('data-lifecycle-exit', 'requested');
    await expect(page.locator(canvas)).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

test('a Phaser scene startup failure rejects composition and removes its canvas', async ({
  page,
}) => {
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const gameUrl = '/src/game/create-game.ts';
    const sceneUrl = '/src/game/scenes/play-scene.ts';
    const { createDemoGame } = await import(gameUrl);
    const { PlayScene } = await import(sceneUrl);
    PlayScene.prototype.create = () => {
      throw new Error('test scene failed');
    };
    const host = document.createElement('div');
    document.body.append(host);
    let message = '';
    try {
      await createDemoGame(host);
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }
    return { message, canvasCount: host.querySelectorAll('canvas').length };
  });
  expect(result).toEqual({ message: 'test scene failed', canvasCount: 0 });
});
