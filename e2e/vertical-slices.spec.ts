import { expect, test } from '@playwright/test';
test.use({ hasTouch: true });

test('Mosaic places, undoes, saves and finishes a run on touch-sized screens', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('http://127.0.0.1:4174');
  await page.getByRole('button', { name: 'Start playing' }).click();
  await page.getByRole('button', { name: 'Piece 1', exact: true }).click();
  await page.getByRole('button', { name: 'Row 1, column 1, empty', exact: true }).tap();
  await expect(page.locator('[data-score]')).not.toHaveText('0');
  await page.reload();
  await page.getByRole('button', { name: 'Continue run' }).click();
  await page.getByRole('button', { name: 'Undo last move' }).click();
  await expect(page.locator('[data-score]')).toHaveText('0');
  await page.getByRole('button', { name: 'Piece 1', exact: true }).click();
  await page.getByRole('button', { name: 'Row 1, column 1, empty', exact: true }).press('Enter');
  await page.getByRole('button', { name: /^Pause/ }).click();
  await expect(page.getByText('Take your time.')).toBeVisible();
  await page.getByRole('button', { name: 'Keep playing' }).click();
  await page.screenshot({ path: testInfo.outputPath('mosaic-mobile.png'), fullPage: true });
  await page.getByRole('button', { name: 'Finish run' }).click();
  await expect(page.getByText('Beautifully placed.')).toBeVisible();
  expect(errors).toEqual([]);
});

test('Waypoint builds, upgrades, pauses and restarts', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('http://127.0.0.1:4175');
  await expect(page.locator('canvas')).toBeVisible();
  await page.getByRole('button', { name: 'West bend' }).click();
  await expect(page.locator('[data-towers]')).toHaveText('1');
  await page.getByRole('button', { name: 'West bend' }).click();
  await expect(page.locator('[data-gold]')).toHaveText('40');
  await page.getByRole('button', { name: 'Send next wave' }).click();
  await expect(page.locator('#app')).toHaveAttribute('data-phase', 'running');
  await page.getByRole('button', { name: 'Pause watch', exact: true }).click();
  const tick = await page.locator('#app').getAttribute('data-tick');
  await page.waitForTimeout(150);
  await expect(page.locator('#app')).toHaveAttribute('data-tick', tick!);
  await page.getByRole('button', { name: 'Resume watch' }).click();
  await page.screenshot({ path: testInfo.outputPath('waypoint-desktop.png'), fullPage: true });
  await page.getByRole('button', { name: 'Start a new watch' }).click();
  await expect(page.locator('[data-towers]')).toHaveText('0');
  await expect(page.locator('[data-gold]')).toHaveText('120');
  expect(errors).toEqual([]);
});

test('Waypoint completes and verifies a wave replay', async ({ page }) => {
  test.setTimeout(45000);
  await page.goto('http://127.0.0.1:4175');
  await expect(page.locator('canvas')).toBeVisible();
  for (const name of ['West bend', 'North bend', 'East bend'])
    await page.getByRole('button', { name }).click();
  await expect(page.locator('[data-towers]')).toHaveText('3');
  await page.getByRole('button', { name: 'Speed 1×' }).click();
  await page.getByRole('button', { name: 'Speed 2×' }).click();
  await page.getByRole('button', { name: 'Send next wave' }).click();
  await expect(page.locator('#app')).toHaveAttribute('data-phase', 'running');
  await expect(page.locator('#app')).toHaveAttribute('data-phase', 'planning', { timeout: 20000 });
  await page.getByRole('button', { name: 'Replay last wave' }).click();
  await expect(page.getByRole('status')).toContainText('Replay verified', { timeout: 20000 });
});

test('Mosaic preserves a newer save while allowing an explicitly unsaved session', async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      'wgs.mosaic.save',
      JSON.stringify({
        schemaVersion: 3,
        revision: 5,
        savedAt: 100,
        data: { future: 'preserve me' },
      }),
    ),
  );
  await page.goto('http://127.0.0.1:4174');
  const original = await page.evaluate(() => localStorage.getItem('wgs.mosaic.save'));
  await expect(page.locator('.save-note')).toContainText('newer version');
  await page.getByRole('button', { name: 'Start playing' }).click();
  await page.getByRole('button', { name: 'Piece 1', exact: true }).tap();
  await page.getByRole('button', { name: 'Row 1, column 1, empty', exact: true }).tap();
  await expect(page.locator('[data-score]')).not.toHaveText('0');
  await expect(page.locator('.save-note')).toContainText('will not be saved');
  await page.getByRole('button', { name: 'New board' }).click();
  expect(await page.evaluate(() => localStorage.getItem('wgs.mosaic.save'))).toBe(original);
  expect(await page.evaluate(() => localStorage.getItem('wgs.mosaic.save.__pending'))).toBeNull();
});
