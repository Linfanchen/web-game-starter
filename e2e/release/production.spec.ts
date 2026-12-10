import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

test('Playroom and Gem Runner serve the same immutable asset release', async ({
  page,
  request,
}) => {
  await page.goto('/');
  const icon = await page.locator('link[rel="icon"]').getAttribute('href');
  expect(icon).toMatch(/^\.\/content\/releases\/[a-f0-9]{64}\/assets\/[a-f0-9]{64}\.svg$/);
  const iconUrl = new URL(icon!, page.url());
  const catalogUrl = new URL('../catalog.json', iconUrl);
  const manifestResponse = await request.get(catalogUrl.href);
  expect(manifestResponse.ok()).toBe(true);
  const manifestBytes = await manifestResponse.body();
  const manifestHash = createHash('sha256').update(manifestBytes).digest('hex');
  expect(catalogUrl.pathname).toContain(`/${manifestHash}/catalog.json`);
  const catalog = await manifestResponse.json();
  const asset = catalog.bundles[0].assets[0];
  expect(new URL(asset.source, catalogUrl).href).toBe(iconUrl.href);
  const iconResponse = await request.get(iconUrl.href);
  expect(iconResponse.ok()).toBe(true);
  const iconBytes = await iconResponse.body();
  const hash = createHash('sha256').update(iconBytes).digest('hex');
  expect(iconUrl.pathname).toContain(`/${hash}.svg`);
  expect(asset.metadata).toEqual({ sha256: hash, byteLength: iconBytes.length });

  await page.goto('/gem-runner.html');
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', icon!);
});

for (const game of [
  { name: 'Gem Runner', path: '/gem-runner.html', surface: '#game-container canvas' },
  { name: 'Mosaic', path: '/puzzle/', surface: 'button:has-text("Start playing")' },
  { name: 'Waypoint', path: '/tower-defense/', surface: '#game canvas' },
]) {
  test(`production Hub opens ${game.name} and supports refresh`, async ({ page }) => {
    const failures: string[] = [];
    page.on('pageerror', (error) => failures.push(error.message));
    page.on('response', (response) => {
      const url = new URL(response.url());
      if (url.host === '127.0.0.1:4180' && response.status() >= 400)
        failures.push(`${response.status()} ${url.pathname}`);
    });
    await page.goto('/');
    await page.getByRole('link', { name: `游玩 ${game.name}`, exact: true }).click();
    await expect(page).toHaveURL(`http://127.0.0.1:4180${game.path}`);
    await expect(page.locator(game.surface)).toBeVisible();
    await page.reload();
    await expect(page.locator(game.surface)).toBeVisible();
    expect(failures).toEqual([]);
  });
}

test('production source maps exclude optional SDKs from all default game bundles', async () => {
  for (const app of ['demo', 'puzzle', 'tower-defense']) {
    const dist = join('apps', app, 'dist');
    const maps = (await readdir(dist, { recursive: true })).filter((file) =>
      file.endsWith('.js.map'),
    );
    expect(maps.length, app).toBeGreaterThan(0);
    let sourceCount = 0;
    for (const file of maps) {
      const map = JSON.parse(await readFile(join(dist, file), 'utf8')) as { sources: string[] };
      sourceCount += map.sources.length;
      expect(
        map.sources.filter((source) =>
          /[/\\](?:pixi\.js|@pixi|three|@dimforge|colyseus\.js|@colyseus)[/\\]/.test(source),
        ),
        file,
      ).toEqual([]);
    }
    expect(sourceCount, app).toBeGreaterThan(0);
  }
});
