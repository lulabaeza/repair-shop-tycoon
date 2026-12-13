/**
 * M11 in the browser: spending golden screws on boosts (tap twice to buy), the HUD chip.
 * Balance numbers come from economy.json, never hard-coded here.
 */
import { economy } from '../../src/core/config';
import { expect, freshState, openGame, parseShown, seedSave, test } from './helpers';

const SHOTS = process.env['E2E_SHOTS'];
const warp = economy.boosts.items.find((b) => b.kind === 'warp')!;
const income = economy.boosts.items.find((b) => b.kind === 'income')!;

function shop(screws: number) {
  const s = freshState();
  s.devices['smartphone'] = { unlocked: true, technicians: 25 };
  s.devices['tablet'] = { unlocked: true, technicians: 10 };
  s.goldenScrews = screws;
  return s;
}

async function openBoosts(page: import('@playwright/test').Page) {
  await page.locator('.orders-card').click();
  const sheet = page.locator('.modal-card.orders');
  await sheet.locator('.boost-grid').scrollIntoViewIfNeeded();
  return sheet;
}

test('a time warp asks once more, then pays hours of income for golden screws', async ({ page }) => {
  const screws = warp.cost + income.cost + 5;
  await seedSave(page, shop(screws));
  await openGame(page);
  const sheet = await openBoosts(page);
  const tile = sheet.locator('.boost-tile.warp').first();
  const promised = parseShown((await tile.locator('.boost-note').textContent())!);
  expect(promised).toBeGreaterThan(0);

  await tile.getByRole('button').click();
  await expect(tile.locator('.buy-top')).toHaveText('Sure?');
  await expect(sheet.locator('.screw-count')).toHaveText(`${screws} golden screws`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/boost-confirm.png` });

  const before = await page.evaluate(() => (window as any).__game.state.coins as number);
  await tile.getByRole('button').click();
  // The warp's coins can also pass a run milestone, which pays screws of its own.
  const paidByMilestones = await page.evaluate(
    (ms) => ms.filter((m: { id: string }) => (window as any).__game.state.runMilestones[m.id]).reduce((a: number, m: { reward: number }) => a + m.reward, 0),
    economy.runMilestones,
  );
  await expect(sheet.locator('.screw-count')).toHaveText(`${screws - warp.cost + paidByMilestones} golden screws`);
  const after = await page.evaluate(() => (window as any).__game.state.coins as number);
  expect(after - before).toBeGreaterThanOrEqual(promised * 0.99);
  await expect(page.locator('.toast', { hasText: 'Time warp' })).toBeVisible();
});

test('an income boost shows a chip with time left and multiplies income', async ({ page }) => {
  await seedSave(page, shop(income.cost));
  await openGame(page);
  const rate = async () => parseShown((await page.locator('.rate-value').textContent())!);
  const base = await rate();
  const sheet = await openBoosts(page);
  const tile = sheet.locator('.boost-tile.income').first();
  await tile.getByRole('button').click();
  await tile.getByRole('button').click();
  await expect(sheet.locator('.boost-running')).toContainText('left');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/boost-sheet.png` });
  await sheet.getByRole('button', { name: 'Close orders' }).click();

  const chip = page.locator('.boost-chip');
  await expect(chip).toBeVisible();
  await expect(chip).toContainText(`×${economy.boosts.incomeMultiplier}`);
  await expect.poll(rate).toBeGreaterThan(base * (economy.boosts.incomeMultiplier - 0.5));
  if (SHOTS) {
    await expect(page.locator('.modal-backdrop')).toHaveCount(0);
    await page.screenshot({ path: `${SHOTS}/boost-chip.png` });
  }
  // The chip leads back to the boosts.
  await chip.click();
  await expect(page.locator('.modal-card.orders')).toBeVisible();
});

test('without enough screws, buying does nothing but say how many are missing', async ({ page }) => {
  await seedSave(page, shop(1));
  await openGame(page);
  const sheet = await openBoosts(page);
  await sheet.locator('.boost-tile.income').first().getByRole('button').click({ force: true });
  await expect(page.locator('.toast', { hasText: 'more golden screws needed' })).toBeVisible();
  await expect(sheet.locator('.screw-count')).toHaveText('1 golden screw');
  await expect(page.locator('.boost-chip')).toBeHidden();
});
