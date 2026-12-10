import { expect, type Page } from '@playwright/test';

async function press(page: Page, selector: string, touch: boolean) {
  const target = page.locator(selector);
  if (touch) await target.tap();
  else await target.click();
}

export async function preparePuzzle(page: Page, url: string, touch: boolean) {
  await page.goto(url);
  await press(page, '[data-action="start"]', touch);
  await press(page, '[data-slot="0"]', touch);
  await press(page, '[data-cell="0"]', touch);
  await expect(page.locator('[data-score]')).not.toHaveText('0');
  const score = await page.locator('[data-score]').textContent();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Continue run' })).toBeVisible();
  await press(page, '[data-action="start"]', touch);
  await expect(page.locator('[data-score]')).toHaveText(score!);
  await page.waitForTimeout(1500);
}

export async function puzzleScenario(page: Page, touch: boolean) {
  let moves = 0;
  let undos = 0;
  for (let move = 0; move < 12; move++) {
    // Choose legal moves using the displayed board/shapes, without importing game internals.
    const placement = await page.evaluate(() => {
      const occupied = [...document.querySelectorAll<HTMLElement>('[data-cell]')].map(
        (cell) => Number(cell.dataset.color) !== 0,
      );
      for (const button of document.querySelectorAll<HTMLButtonElement>('[data-slot]')) {
        if (button.disabled) continue;
        const shape = [...button.querySelectorAll('.piece-shape i')].flatMap((cell, index) =>
          cell.classList.contains('block') ? [[Math.floor(index / 4), index % 4]] : [],
        );
        for (let row = 0; row < 8; row++)
          for (let col = 0; col < 8; col++)
            if (
              shape.length &&
              shape.every(
                ([dr, dc]) =>
                  row + dr! < 8 && col + dc! < 8 && !occupied[(row + dr!) * 8 + col + dc!],
              )
            )
              return { slot: button.dataset.slot!, cell: row * 8 + col };
      }
      return null;
    });
    if (!placement) throw new Error(`Puzzle workload ended early after ${moves} moves.`);
    await press(page, `[data-slot="${placement.slot}"]`, touch);
    await press(page, `[data-cell="${placement.cell}"]`, touch);
    await expect(page.getByRole('status')).toContainText('Placed.');
    moves++;
    if (move % 4 === 3) {
      await press(page, '[data-action="undo"]', touch);
      await expect(page.getByRole('status')).toHaveText('Last move undone.');
      undos++;
    }
    await page.waitForTimeout(100);
  }
  await press(page, '[data-action="pause"]', touch);
  await expect(page.getByText('Take your time.')).toBeVisible();
  await press(page, '[data-action="resume"]', touch);
  await press(page, '[data-action="end"]', touch);
  await expect(page.getByText('Beautifully placed.')).toBeVisible();
  const score = await page.locator('[data-score]').textContent();
  await press(page, '.tools [data-action="replay"]', touch);
  await expect(page.getByRole('status')).toHaveText('Replay complete. Your board is restored.', {
    timeout: 15000,
  });
  await expect(page.locator('[data-score]')).toHaveText(score!);
  return { moves, undos, restoredBeforeMeasurement: true, replayCompleted: true, score };
}

export async function prepareTower(page: Page, url: string) {
  await page.goto(url);
  await expect(page.locator('canvas')).toBeVisible();
  await expect(page.locator('#app')).toHaveAttribute('data-tick', /[1-9]/);
  await page.waitForTimeout(1500);
}

export async function towerScenario(page: Page, touch: boolean) {
  for (const plot of ['2,2', '6,2', '8,4']) await press(page, `[data-build="${plot}"]`, touch);
  await expect(page.locator('[data-towers]')).toHaveText('3');
  await press(page, '[data-action="speed"]', touch);
  await press(page, '[data-action="speed"]', touch);
  await expect(page.locator('[data-action="speed"]')).toHaveText('Speed 4×');
  for (let wave = 1; wave <= 3; wave++) {
    await press(page, '[data-action="wave"]', touch);
    await expect(page.locator('#app')).toHaveAttribute('data-phase', 'running');
    await expect(page.locator('#app')).toHaveAttribute(
      'data-phase',
      wave === 3 ? 'won' : 'planning',
      { timeout: 45000 },
    );
  }
  const defeated = Number(await page.locator('[data-kills]').textContent());
  if (defeated < 1) throw new Error('Tower workload produced no combat.');
  await press(page, '[data-action="replay"]', touch);
  await expect(page.getByRole('status')).toContainText('Replay verified', { timeout: 45000 });
  await press(page, '[data-action="restart"]', touch);
  await expect(page.locator('[data-towers]')).toHaveText('0');
  await expect(page.locator('[data-gold]')).toHaveText('120');
  return { waves: 3, towers: 3, speed: 4, defeated, replayVerified: true, restartVerified: true };
}
