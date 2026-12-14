import { BACKUP_KEY, exportCode, SAVE_KEY } from '../../src/core/save';
import { expect, freshState, openGame, seedSave, test } from './helpers';

test('a second tab cannot overwrite the active shop and can take over after reload', async ({ context, page }) => {
  await seedSave(page, freshState());
  await openGame(page);
  const second = await context.newPage();
  await openGame(second);
  await expect(second.getByText('Another tab owns this shop.')).toBeVisible();
  await second.evaluate(() => {
    const game = (window as any).__game;
    game.state.coins = 123456;
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new PageTransitionEvent('pagehide'));
  });
  const savedCoins = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).state.coins, SAVE_KEY);
  expect(savedCoins).not.toBe(123456);

  await page.close();
  await second.reload();
  await second.waitForFunction(() => (window as any).__game);
  await expect(second.locator('.save-status')).toBeHidden();
  await second.close();
});

test('an unreadable save stays in place if its backup cannot be written', async ({ page }) => {
  await page.addInitScript(({ saveKey, backupKey }) => {
    localStorage.setItem(saveKey, '{"interrupted');
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === backupKey) throw new DOMException('Storage full', 'QuotaExceededError');
      set.call(this, key, value);
    };
  }, { saveKey: SAVE_KEY, backupKey: BACKUP_KEY });
  await openGame(page);
  await expect(page.getByText('Couldn’t back up the unreadable save.')).toBeVisible();
  expect(await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY)).toBe('{"interrupted');
});

test('storage failure shows a warning that clears when a save succeeds', async ({ page }) => {
  await page.addInitScript((saveKey) => {
    const set = Storage.prototype.setItem;
    let blocked = true;
    window.addEventListener('restore-test-storage', () => { blocked = false; });
    Storage.prototype.setItem = function (key, value) {
      if (blocked && key === saveKey) throw new DOMException('Storage full', 'QuotaExceededError');
      set.call(this, key, value);
    };
  }, SAVE_KEY);
  await openGame(page);
  await expect(page.getByText('Progress could not be saved to this device.')).toBeVisible();
  await page.evaluate(() => {
    window.dispatchEvent(new Event('restore-test-storage'));
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.locator('.save-status')).toBeHidden();
  expect(await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY)).toContain('"saveVersion"');
});

test('a failed import leaves the current shop and its autosaves running', async ({ page }) => {
  await page.addInitScript((saveKey) => {
    const set = Storage.prototype.setItem;
    let blocked = false;
    window.addEventListener('block-test-storage', () => { blocked = true; });
    window.addEventListener('restore-test-storage', () => { blocked = false; });
    Storage.prototype.setItem = function (key, value) {
      if (blocked && key === saveKey) throw new DOMException('Storage full', 'QuotaExceededError');
      set.call(this, key, value);
    };
  }, SAVE_KEY);
  await openGame(page);
  const code = exportCode({ ...freshState(), coins: 123456 }, Date.now());
  await page.locator('.settings-btn').click();
  await page.getByRole('textbox', { name: 'Save code to load' }).fill(code);
  await page.getByRole('button', { name: 'Load save code' }).click();
  await page.evaluate(() => window.dispatchEvent(new Event('block-test-storage')));
  await page.getByRole('button', { name: 'Replace', exact: true }).click();
  await expect(page.getByText('Couldn’t write the save code to this device.')).toBeVisible();
  await page.evaluate(() => {
    window.dispatchEvent(new Event('restore-test-storage'));
    (window as any).__game.state.coins = 42;
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).state.coins, SAVE_KEY)).toBe(42);
});
