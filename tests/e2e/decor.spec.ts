/**
 * M12 in the browser: the Decorate sheet (decorations per shop, whole-shop themes), the bonus
 * shown before buying, and what shows in the shop scene. Numbers come from economy.json.
 */
import { economy } from '../../src/core/config';
import { expect, freshState, openGame, parseShown, seedSave, test } from './helpers';

const SHOTS = process.env['E2E_SHOTS'];
const home = economy.decor.items.filter((i) => i.location === 'kitchen-table');
const theme = economy.decor.themes[1]!;

function shop(screws: number) {
  const s = freshState();
  s.devices['smartphone'] = { unlocked: true, technicians: 25 };
  s.goldenScrews = screws;
  return s;
}

async function openDecor(page: import('@playwright/test').Page) {
  await page.getByRole('button', { name: 'Decorate' }).click();
  return page.locator('.modal-card.decor');
}

test('a decoration shows its bonus, asks once more, then raises income and appears in the shop', async ({ page }) => {
  const item = home[0]!;
  await seedSave(page, shop(item.cost + 5));
  await openGame(page);
  const rate = async () => parseShown((await page.locator('.rate-value').textContent())!);
  const base = await rate();
  const sheet = await openDecor(page);
  const row = sheet.locator('.decor-row').filter({ hasText: `+${Math.round(item.incomeBonus * 1000) / 10}% income at Kitchen Table` }).first();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/decor-sheet.png` });

  await row.getByRole('button').click();
  await expect(row.locator('.buy-top')).toHaveText('Sure?');
  await row.getByRole('button').click();
  await expect(row.locator('.buy-top')).toHaveText('Placed ✓');
  await expect(sheet.locator('.screw-count')).toHaveText('5 golden screws');
  await sheet.getByRole('button', { name: 'Close decorate' }).click();
  await expect.poll(rate).toBeGreaterThan(base * (1 + item.incomeBonus * 0.9));
  expect(await page.evaluate(() => (window as any).__game.state.decor)).toMatchObject({ [item.id]: true });
  if (SHOTS) {
    await expect(page.locator('.modal-backdrop')).toHaveCount(0);
    await page.screenshot({ path: `${SHOTS}/decor-one.png` });
  }
});

test('a theme restyles the shop and can be switched back for free', async ({ page }) => {
  await seedSave(page, shop(theme.cost));
  await openGame(page);
  const sheet = await openDecor(page);
  const row = sheet.locator('.decor-row').filter({ hasText: `+${Math.round(theme.incomeBonus * 1000) / 10}% income everywhere` });
  await row.getByRole('button').click();
  await row.getByRole('button').click();
  await expect(row.locator('.buy-top')).toHaveText('Wearing ✓');
  await expect(sheet.locator('.screw-count')).toHaveText('0 golden screws');
  expect(await page.evaluate(() => (window as any).__game.state.theme)).toBe(theme.id);

  const cozy = sheet.locator('.decor-row').first();
  await cozy.getByRole('button', { name: /Wear/ }).click();
  await expect(cozy.locator('.buy-top')).toHaveText('Wearing ✓');
  await expect(sheet.locator('.screw-count')).toHaveText('0 golden screws');
});

test('without enough screws nothing is bought; shops you have not opened wait', async ({ page }) => {
  await seedSave(page, shop(1));
  await openGame(page);
  const sheet = await openDecor(page);
  await sheet.locator('.decor-row').filter({ hasText: 'income at Kitchen Table' }).first().getByRole('button').click({ force: true });
  await expect(page.locator('.toast', { hasText: 'more golden screws needed' })).toBeVisible();
  await expect(sheet.locator('.screw-count')).toHaveText('1 golden screw');
  await expect(sheet.getByText('Open this shop to decorate it.')).toHaveCount(economy.locations.length - 1);
});

test('everything bought is still there after the game starts again', async ({ page }) => {
  const item = home[1]!;
  const s = shop(0);
  s.decor[item.id] = true;
  s.themes[theme.id] = true;
  s.theme = theme.id;
  await seedSave(page, s);
  await openGame(page);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/decor-theme.png` });
  const sheet = await openDecor(page);
  await expect(sheet.locator('.decor-row.owned')).toHaveCount(2);
});

for (const loc of economy.locations) {
  test(`every decoration draws in ${loc.name}`, async ({ page }) => {
    const s = shop(0);
    for (const l of economy.locations) s.locations[l.id] = { unlocked: true };
    for (const d of economy.decor.items) s.decor[d.id] = true;
    s.currentLocation = loc.id;
    await seedSave(page, s);
    await openGame(page);
    expect(await page.evaluate(() => (window as any).__game.state.currentLocation)).toBe(loc.id);
    await page.waitForTimeout(1500);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/decor-all-${loc.id}.png`, clip: { x: 0, y: 0, width: 390, height: 470 } });
  });
}
