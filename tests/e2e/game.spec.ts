/**
 * Smoke tests in a real (headless) browser at phone size. Run: npm run e2e
 * Balance numbers come from economy.json, never hard-coded here.
 */
import { economy } from '../../src/core/config';
import { earningsForReputation } from '../../src/core/prestige';
import { importCode, SAVE_KEY } from '../../src/core/save';
import {
  expect,
  finishHandRepair,
  freshState,
  openGame,
  parseShown,
  seedSave,
  startHandRepair,
  test,
} from './helpers';

/** Mid-game at the kitchen table: technicians on all three benches and a manager. */
function kitchenShop() {
  const s = freshState();
  for (const [id, n] of [['smartphone', 30], ['tablet', 20], ['flip-phone', 10]] as const) {
    s.devices[id] = { unlocked: true, technicians: n };
  }
  s.locations['storefront'] = { unlocked: true };
  s.tools['electric-screwdriver'] = true;
  s.managers['kitchen-table'] = true;
  s.coins = 5e6;
  return s;
}

test('a new shop opens: coins, goal card, a customer at the table, and it saves', async ({ page }) => {
  await openGame(page);
  await expect(page.locator('.coins-value')).toHaveText('0');
  await expect(page.locator('.goal-text')).toContainText('Unlock the tablet');
  // No parts yet, so no workshop button.
  await expect(page.locator('.workshop-btn')).toBeHidden();
  await page.waitForFunction(() => (window as any).__shop.customerArrived);
  // Hiding the page saves.
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  expect(await page.evaluate((k) => localStorage.getItem(k), SAVE_KEY)).toContain('"saveVersion"');
});

test('an old v3 save loads, and managed benches salvaged parts while away', async ({ page }) => {
  const { parts: _p, gadgets: _g, salvageProgress: _s, ...v3 } = kitchenShop();
  void [_p, _g, _s];
  const away = 30 * 60;
  await seedSave(page, v3, away * 1000, 3);
  await openGame(page);

  const perBench = Math.floor(away / economy.salvage.benchSalvageSeconds);
  await expect(page.locator('.welcome')).toContainText(`set aside ${perBench * 3} parts`);
  await page.getByRole('button', { name: 'Collect' }).click();
  await expect(page.locator('.welcome')).toBeHidden();
  await expect(page.locator('.workshop-btn')).toBeVisible();
  await expect(page.locator('.workshop-btn .badge')).not.toHaveText('0');
});

test('building a gadget raises income by what its card shows', async ({ page }) => {
  const s = kitchenShop();
  const charger = economy.gadgets.find((g) => g.id === 'custom-charger')!;
  s.parts = { ...s.parts, ...charger.recipe };
  await seedSave(page, s);
  await openGame(page);

  await page.locator('.workshop-btn').click();
  const card = page.locator('.gadget-card', { hasText: charger.name });
  const promised = parseShown((await card.locator('.gadget-gain').textContent())!);
  expect(promised).toBeGreaterThan(0);
  const before = parseShown((await page.locator('.rate-value').textContent())!);

  await card.getByRole('button', { name: 'Build' }).click();
  await expect(card.getByRole('button')).toHaveText('Built ✓');
  // The HUD redraws on the next frame and rounds down to 3 digits: allow that much slack.
  const shownRate = async () => parseShown((await page.locator('.rate-value').textContent())!);
  await expect.poll(shownRate).toBeGreaterThan(before + promised * 0.9);
  const after = await shownRate();
  expect(Math.abs(after - before - promised)).toBeLessThan(after * 0.01 + 1);
  expect(await page.evaluate(() => (window as any).__game.state.gadgets['custom-charger'])).toBe(true);
});

test('a hand repair pays and, when the rolls win, finds parts', async ({ page }) => {
  await openGame(page);
  // Win every salvage roll for this repair.
  await page.evaluate(() => ((window as any).__game.random = () => 0));
  const device = await startHandRepair(page);
  await finishHandRepair(page);

  const d = economy.devices.find((x) => x.id === device)!;
  const state = await page.evaluate(() => (window as any).__game.state);
  expect(state.coins).toBeGreaterThanOrEqual(d.payout);
  expect(state.parts[d.salvage[0]!]).toBe(1);
  expect(state.parts['vintage-chip']).toBe(1);
  // Back in the shop, the workshop button has appeared with a tip.
  await page.waitForFunction(() => !(window as any).__closeup.isOpen, undefined, { timeout: 10_000 });
  await expect(page.locator('.workshop-btn')).toBeVisible();
  await expect(page.locator('.toast')).toContainText('salvaged a part');
});

test('selling to a chain: goal card → offer → confirm → a fresh run that keeps reputation and gadgets', async ({ page }) => {
  // Everything bought, and enough earned for a sale the game suggests.
  const s = freshState();
  for (const d of economy.devices) s.devices[d.id] = { unlocked: true, technicians: 10 };
  for (const l of economy.locations) {
    s.locations[l.id] = { unlocked: true };
    s.managers[l.id] = true;
  }
  for (const t of economy.tools) s.tools[t.id] = true;
  s.gadgets['custom-charger'] = true;
  const points = economy.prestige.firstSuggestedReputation + 3;
  s.totalEarnings = s.lifetimeEarnings = earningsForReputation(points);
  s.coins = 1e9;
  await seedSave(page, s);
  await openGame(page);

  const goal = page.locator('.goal');
  await expect(goal).toContainText(`Sell to a chain for +${points} reputation`);
  await expect(goal).toContainText('Ready!');
  await goal.click();

  const sheet = page.locator('.modal-card.sell');
  await expect(sheet).toContainText(`★ ${points}`);
  await expect(sheet).toContainText('This is a great time to sell.');
  await sheet.getByRole('button', { name: `Sell for +${points} reputation` }).click();
  // Asks once more inside the sheet; "Keep playing" backs out without selling.
  await sheet.getByRole('button', { name: 'Keep playing' }).click();
  expect(await page.evaluate(() => (window as any).__game.state.timesSold)).toBe(0);
  await sheet.getByRole('button', { name: `Sell for +${points} reputation` }).click();
  await sheet.getByRole('button', { name: 'Sell', exact: true }).click();

  await expect(sheet).toBeHidden();
  await expect(page.locator('.toast')).toContainText(`Sold! +${points} reputation`);
  const after = await page.evaluate(() => (window as any).__game.state);
  expect(after).toMatchObject({ reputation: points, timesSold: 1, coins: 0, currentLocation: 'kitchen-table' });
  expect(after.gadgets['custom-charger']).toBe(true);
  expect(after.devices['tablet'].unlocked).toBe(false);
  await expect(page.locator('.coins-value')).toHaveText('0');
  await expect(page.locator('.goal-text')).toContainText('Unlock the tablet');
  // The map shows the reputation you now have.
  await page.locator('.map-btn').click();
  await expect(page.locator('.sell-card')).toContainText(`★ ${points} reputation`);
});

test('settings: big-number style, music, and the achievements list', async ({ page }) => {
  const s = kitchenShop();
  s.coins = 1_500_000;
  await seedSave(page, s);
  await openGame(page);
  // The shop already deserved some achievements: awarded quietly on load, no toast storm.
  await expect(page.locator('.toast')).toHaveCount(0);
  await expect(page.locator('.coins-value')).toHaveText(/^1\.5\dM$/);

  await page.locator('.settings-btn').click();
  const settings = page.locator('.modal-card.settings');
  await settings.getByRole('radio', { name: '1.23e6' }).click();
  await expect(page.locator('.coins-value')).toHaveText(/^1\.5\de6$/);
  expect(await page.evaluate(() => localStorage.getItem('repair-shop-tycoon.numbers'))).toBe('scientific');

  const music = settings.locator('.settings-row', { hasText: 'Music' }).getByRole('button');
  await expect(music).toHaveText('On');
  await music.click();
  await expect(music).toHaveText('Off');
  expect(await page.evaluate(() => localStorage.getItem('repair-shop-tycoon.music'))).toBe('0');

  const earned = await page.evaluate(() => Object.values((window as any).__game.state.achievements).filter(Boolean).length);
  expect(earned).toBeGreaterThan(0);
  await settings.getByRole('button', { name: `★ Achievements (${earned}/${economy.achievements.length})` }).click();
  const sheet = page.locator('.modal-card.achievements');
  await expect(sheet).toContainText(`${earned} of ${economy.achievements.length} earned`);
  await expect(sheet.locator('.achievement.done')).toHaveCount(earned);
  await expect(sheet.locator('.achievement', { hasText: 'Open for business' })).toHaveClass(/done/);
  await expect(sheet.locator('.achievement', { hasText: 'Steady hands' })).toContainText('0 / 100');
});

test('the first hand repair earns "First fix", announced after the close-up', async ({ page }) => {
  await openGame(page);
  await page.evaluate(() => ((window as any).__game.random = () => 0.99)); // no parts: only the achievement
  await startHandRepair(page);
  await finishHandRepair(page);
  await page.waitForFunction(() => !(window as any).__closeup.isOpen, undefined, { timeout: 10_000 });
  await expect(page.locator('.toast')).toContainText('First fix!');
  expect(await page.evaluate(() => (window as any).__game.state.achievements['first-fix'])).toBe(true);
});

test('report a bug: the player’s words, errors and save code go to the share sheet', async ({ page }) => {
  // Stand in for the phone's share sheet: remember what would be shared.
  await page.addInitScript(() => {
    (window as any).__shared = null;
    (navigator as any).share = (data: unknown) => {
      (window as any).__shared = data;
      return Promise.resolve();
    };
  });
  await seedSave(page, kitchenShop());
  await openGame(page);
  await page.locator('.settings-btn').click();
  await page.getByRole('button', { name: 'Report a bug' }).click();
  const sheet = page.locator('.modal-card.bug-report');
  await expect(sheet).toContainText('No errors were logged this session.');
  await sheet.getByRole('textbox', { name: 'What happened' }).fill('The flip phone customer looks sad.');
  await sheet.getByRole('button', { name: 'Send…' }).click();
  await expect(sheet).toContainText('Sent. Thank you!');

  const shared = await page.evaluate(() => (window as any).__shared);
  expect(shared.title).toBe('Repair Shop Tycoon bug report');
  expect(shared.text).toContain('The flip phone customer looks sad.');
  expect(shared.text).toContain('Recent errors: none');
  const code = shared.text.split('Save code:\n')[1];
  expect(code).toMatch(/^RST1:/);
  // The code really is this shop.
  expect(importCode(code).state.devices['smartphone']!.technicians).toBe(30);

  // Without the save code.
  await sheet.getByRole('checkbox').uncheck();
  await sheet.getByRole('button', { name: 'Send…' }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__shared.text.includes('Save code'))).toBe(false);
});
