/**
 * The installed app (production build, served by `vite preview`): manifest and icons for
 * installing, a service worker that caches everything, and a game that opens offline.
 * Runs in the "installed-app" project (playwright.config.ts).
 */
import { expect } from '@playwright/test';
import { test } from './helpers';

test('installable, and plays offline after the first visit', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.locator('canvas')).toBeVisible();
  await expect(page.locator('.coins-value')).toHaveText('0');

  // Installable: a manifest with the icons Android and iPhone need.
  const manifest = await page.evaluate(async () => {
    const href = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')!.href;
    return (await fetch(href)).json();
  });
  expect(manifest).toMatchObject({ name: 'Repair Shop Tycoon', display: 'standalone', orientation: 'portrait' });
  const sizes = manifest.icons.map((i: { sizes: string; purpose: string }) => `${i.sizes} ${i.purpose}`);
  expect(sizes).toEqual(expect.arrayContaining(['192x192 any', '512x512 any', '512x512 maskable']));
  for (const href of ['pwa-512x512.png', 'maskable-512x512.png', 'apple-touch-icon.png']) {
    const status = await page.evaluate(async (h) => (await fetch(h)).status, href);
    expect(status, href).toBe(200);
  }

  // The service worker caches the game and says so once.
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await expect(page.locator('.toast')).toContainText('Ready to play offline');

  // From the next load on, the service worker serves the page.
  await page.reload();
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);

  // No internet: the game still opens, from the cache.
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('canvas')).toBeVisible();
  await expect(page.locator('.goal')).toBeVisible();
  await expect(page.locator('.coins-value')).toBeVisible();
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('dialog', { name: 'Settings' }).getByRole('button', { name: 'Privacy policy' }).click();
  const policy = page.getByRole('dialog', { name: 'Privacy policy' });
  await expect(
    policy.frameLocator('iframe').getByRole('heading', { name: 'Repair Shop Tycoon privacy policy' }),
  ).toBeVisible();
  await policy.getByRole('button', { name: 'Close privacy policy' }).click();
  await expect(policy).toHaveCount(0);
  await context.setOffline(false);
});

test('the privacy policy opens as itself, also with the game installed', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload();
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);

  await page.goto('/privacy.html');
  await expect(page.getByRole('heading', { name: 'Repair Shop Tycoon privacy policy' })).toBeVisible();
  await expect(page.locator('canvas')).toHaveCount(0);
});
