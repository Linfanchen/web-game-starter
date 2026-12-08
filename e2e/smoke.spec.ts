import { expect, test } from '@playwright/test';

test('demo page loads the game canvas and framework feature cards', async ({ page }) => {
  await page.goto('/');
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
  await page.getByRole('button', { name: 'Restart' }).click();
  await expect(page.locator('#game-container canvas')).toBeVisible();
});
