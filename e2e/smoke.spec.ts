import { expect, test } from '@playwright/test';

test('demo page loads the game canvas and framework feature cards', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/gem-runner.html');
  await expect(page.getByRole('heading', { name: /Build the game/i })).toBeVisible();
  await expect(page.locator('#game-container canvas')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Modular Kernel' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Move right' })).toBeVisible();

  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(180);
  await page.keyboard.up('ArrowRight');
  await page.getByRole('button', { name: 'Move right' }).click();

  const pauseButton = page.getByRole('button', { name: 'Pause' });
  await pauseButton.click();
  await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
  await page.getByRole('button', { name: 'Resume' }).click();
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  await expect(page.locator('.loading-state')).toHaveCount(0);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await page.getByRole('button', { name: 'Restart' }).click();
    // Allow the logical transition and Phaser's queued scene restart to run.
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
  }
  await expect(page.locator('#game-container canvas')).toBeVisible();
  expect(errors).toEqual([]);
});
