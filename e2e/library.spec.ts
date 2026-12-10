import { expect, test } from '@playwright/test';

test('game library filters, searches, resets and stays independent of game runtimes', async ({
  page,
}, testInfo) => {
  const requests: string[] = [];
  const errors: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 1080 });
  await page.goto('/');
  await expect(page).toHaveTitle('Playroom · 游戏大厅');
  await expect(page.locator('.game-card:visible')).toHaveCount(3);
  await expect(page.locator('canvas')).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('library-desktop.png'), fullPage: true });

  await page.getByRole('button', { name: '益智拼图', exact: true }).click();
  await expect(page.locator('.game-card:visible')).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'Mosaic', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '益智拼图', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('searchbox', { name: '搜索游戏' }).fill('不存在的游戏');
  await expect(page.getByRole('heading', { name: '还没找到这款游戏' })).toBeVisible();
  await expect(page.locator('.game-card:visible')).toHaveCount(0);
  await page.getByRole('button', { name: '查看全部游戏' }).click();
  await expect(page.locator('.game-card:visible')).toHaveCount(3);
  await expect(page.getByRole('searchbox')).toHaveValue('');
  await page.getByRole('searchbox').fill('  GEM  ');
  await expect(page.locator('.game-card:visible')).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'Gem Runner' })).toBeVisible();
  expect(requests.some((url) => url.includes('/src/game/') || url.includes('phaser.js'))).toBe(
    false,
  );
  expect(errors).toEqual([]);
});

test('mobile library fits the viewport and supports keyboard navigation', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.locator('.game-card:visible')).toHaveCount(3);
  await page.setViewportSize({ width: 320, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.screenshot({ path: testInfo.outputPath('library-mobile.png'), fullPage: true });
  await page.getByRole('button', { name: '策略塔防', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.game-card:visible')).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'Waypoint', exact: true })).toBeVisible();
});

for (const game of [
  { name: 'Gem Runner', url: /\/gem-runner\.html$/, ready: '#game-container canvas' },
  { name: 'Mosaic', url: /:4174\/$/, ready: 'main' },
  { name: 'Waypoint', url: /:4175\/$/, ready: 'canvas' },
]) {
  test(`library opens playable ${game.name}`, async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: `游玩 ${game.name}`, exact: true }).click();
    await expect(page).toHaveURL(game.url);
    if (game.name === 'Mosaic') {
      await expect(page.getByRole('button', { name: 'Start playing' })).toBeVisible();
    } else {
      await expect(page.locator(game.ready)).toBeVisible();
    }
  });
}
