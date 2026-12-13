/**
 * M10 in the browser: the order board, golden screws and the welcome-back gift.
 * Balance numbers come from economy.json, never hard-coded here.
 */
import { economy } from '../../src/core/config';
import { expect, freshState, openGame, seedSave, test } from './helpers';

const SHOTS = process.env['E2E_SHOTS'];

test('a new shop has one fix-by-hand order; finishing it pays golden screws', async ({ page }) => {
  await openGame(page);
  const card = page.locator('.orders-card');
  await expect(card).toContainText('repairs by hand');
  await expect(card.locator('.orders-screws')).toHaveText('0');

  await card.click();
  const sheet = page.locator('.modal-card.orders');
  await expect(sheet.locator('.order-card:not(.empty)')).toHaveCount(1);
  await expect(sheet.locator('.order-card.empty')).toHaveCount(economy.orders.slots - 1);
  await expect(sheet.locator('.run-milestone')).toHaveCount(economy.runMilestones.length);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/orders-new.png` });

  // Can't claim it yet: nothing happens.
  const claim = sheet.getByRole('button', { name: /when done/ });
  await claim.click({ force: true }); // a player can still tap it
  await expect(card.locator('.orders-screws')).toHaveText('0');

  // Finish it (as if repaired by hand) and claim.
  const reward = await page.evaluate(() => {
    const g = (window as any).__game;
    const o = g.state.orders[0];
    g.state = { ...g.state, handRepairs: g.state.handRepairs + o.target };
    return o.reward as number;
  });
  await expect(sheet.locator('.order-card.done')).toHaveCount(1);
  await expect(sheet.locator('.order-numbers')).toHaveText('Done!');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/orders-done.png` });
  await sheet.getByRole('button', { name: /^Claim/ }).click();
  await expect(sheet.locator('.screw-count')).toHaveText(`${reward} golden ${reward === 1 ? 'screw' : 'screws'}`);
  // A new fix-by-hand order took its place.
  await expect(sheet.locator('.order-card:not(.empty)')).toHaveCount(1);
  await expect(sheet.locator('.order-card.done')).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Close orders' }).click();
  await expect(card.locator('.orders-screws')).toHaveText(String(reward));
});

test('a growing shop fills the board, the card says when an order is ready, and orders can be swapped', async ({ page }) => {
  const s = freshState();
  s.devices['smartphone'] = { unlocked: true, technicians: 25 };
  s.devices['tablet'] = { unlocked: true, technicians: 10 };
  s.coins = 1e5;
  await seedSave(page, s);
  await openGame(page);
  await page.locator('.orders-card').click();
  const sheet = page.locator('.modal-card.orders');
  await expect(sheet.locator('.order-card:not(.empty)')).toHaveCount(economy.orders.slots);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/orders-full.png` });

  const titles = async () => sheet.locator('.order-card .row-name').allTextContents();
  const before = await titles();
  await sheet.getByRole('button', { name: /^Swap/ }).first().click();
  await expect.poll(titles).not.toEqual(before);
  await sheet.getByRole('button', { name: 'Close orders' }).click();

  // Finish the device orders with the sheet closed (repair counts touch no achievement, so no
  // other toast gets in first): the card lights up and a toast says so.
  await page.evaluate(() => {
    const g = (window as any).__game;
    const r = g.state.deviceRepairs;
    g.state = { ...g.state, deviceRepairs: { ...r, smartphone: r.smartphone + 1e6, tablet: r.tablet + 1e6 } };
  });
  await expect(page.locator('.orders-card.ready')).toBeVisible();
  await expect(page.locator('.toast', { hasText: 'Order done' })).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/orders-ready.png` });
});

test('coming back after a long break brings a gift of golden screws', async ({ page }) => {
  const s = freshState();
  s.devices['smartphone'] = { unlocked: true, technicians: 2 };
  await seedSave(page, s, (economy.goldenScrews.welcomeGiftMinAwayHours + 1) * 3600 * 1000);
  await openGame(page);
  const welcome = page.locator('.welcome');
  await expect(welcome).toContainText('thank-you gift');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/gift.png` });
  await welcome.getByRole('button', { name: 'Back to the shop' }).click();
  await expect(page.locator('.orders-screws')).toHaveText(String(economy.goldenScrews.welcomeGiftScrews));
});

test('an old v6 save loads with an order board and pays the run milestones it already passed', async ({ page }) => {
  const { goldenScrews: _a, deviceRepairs: _b, orders: _c, nextOrderId: _d, runMilestones: _e, bestRunTimes: _f, ...v6 } = freshState();
  void [_a, _b, _c, _d, _e, _f];
  v6.devices['smartphone'] = { unlocked: true, technicians: 10 };
  v6.lifetimeEarnings = economy.runMilestones[0]!.earnings;
  v6.totalEarnings = v6.lifetimeEarnings;
  await seedSave(page, v6, 0, 6);
  await openGame(page);
  await expect(page.locator('.orders-screws')).toHaveText(String(economy.runMilestones[0]!.reward));
  await page.locator('.orders-card').click();
  await expect(page.locator('.run-milestone.done')).toHaveCount(1);
  await expect(page.locator('.run-milestone.done')).toContainText('No record yet');
});
