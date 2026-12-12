/**
 * Shared helpers for browser tests. The game draws on a Pixi canvas, so tests find things to tap
 * through the dev hooks main.ts puts on window (__game, __closeup, __shop) and tap at those
 * canvas positions with the touchscreen.
 */
import { expect, test as base, type Page } from '@playwright/test';
import { SAVE_KEY } from '../../src/core/save';
import { createInitialState, SAVE_VERSION, type GameState } from '../../src/core/state';

/** Every test fails if the page logs an error or throws. */
export const test = base.extend<{ errors: string[] }>({
  errors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(`console: ${m.text()}`);
      });
      await use(errors);
      expect(errors, 'errors in the browser').toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

/** A save written `savedAgoMs` ago, put in localStorage before the game starts. */
export async function seedSave(page: Page, state: object, savedAgoMs = 0, saveVersion = SAVE_VERSION): Promise<void> {
  await page.addInitScript(
    ({ key, json, ago }) => {
      // Only on the first load: later reloads keep whatever the game saved.
      if (sessionStorage.getItem('e2e-seeded')) return;
      sessionStorage.setItem('e2e-seeded', '1');
      const save = JSON.parse(json);
      save.lastSavedAt = Date.now() - ago;
      localStorage.setItem(key, JSON.stringify(save));
    },
    { key: SAVE_KEY, json: JSON.stringify({ saveVersion, lastSavedAt: 0, state: { ...state, saveVersion } }), ago: savedAgoMs },
  );
}

/** A fresh state to tweak for a test. */
export function freshState(): GameState {
  return createInitialState();
}

/** Open the game and wait until it runs. */
export async function openGame(page: Page, query = ''): Promise<void> {
  await page.goto(`/${query}`);
  await page.waitForFunction(() => (window as any).__game && (window as any).__shop);
  await expect(page.locator('canvas')).toBeVisible();
}

/** Tap the canvas at canvas-relative CSS pixels (Pixi global coordinates). */
export async function tapCanvas(page: Page, x: number, y: number): Promise<void> {
  const box = (await page.locator('canvas').boundingBox())!;
  await page.touchscreen.tap(box.x + x, box.y + y);
}

/** Wait for a customer at the table, tap it, and wait for the close-up. */
export async function startHandRepair(page: Page): Promise<string> {
  await page.waitForFunction(() => {
    const w = window as any;
    return w.__game.flow.phase === 'waiting' && w.__shop.customerArrived;
  });
  const area = await page.evaluate(() => {
    const a = (window as any).__shop.bench.hitArea;
    return { x: a.x + a.width / 2, y: a.y + a.height / 2 };
  });
  await tapCanvas(page, area.x, area.y);
  await page.waitForFunction(() => (window as any).__game.session !== null);
  return page.evaluate(() => (window as any).__game.session.deviceId as string);
}

/** Tap through every step of the open repair, the way a player would. */
export async function finishHandRepair(page: Page): Promise<void> {
  for (let guard = 0; guard < 40; guard++) {
    // A tap on a part that's still moving is ignored, like a player's would be: wait for it.
    await page.waitForFunction(() => (window as any).__closeup.busy.size === 0, undefined, { polling: 50 });
    const next = await page.evaluate(() => {
      const w = window as any;
      const s = w.__game.session;
      if (!s || s.stepIndex >= s.steps.length) return null;
      const id: string = s.steps[s.stepIndex].targets.find((t: string) => !s.tapped.includes(t));
      const p = w.__closeup.def.targets[id].display.getGlobalPosition();
      return { id, x: p.x, y: p.y, key: `${s.stepIndex}:${s.tapped.length}` };
    });
    if (!next) return;
    await tapCanvas(page, next.x, next.y);
    // The close-up ignores taps while a part is still moving: retry until the step moves on.
    await page
      .waitForFunction((key) => {
        const s = (window as any).__game.session;
        return !s || `${s.stepIndex}:${s.tapped.length}` !== key;
      }, next.key, { timeout: 1500, polling: 50 })
      .catch(() => undefined);
  }
  throw new Error('Repair did not finish');
}

/** Parse a HUD number like "+2.52K/s" or "9.74M" (rounded down to 3 digits by the game). */
export function parseShown(text: string): number {
  const m = /([\d.]+)\s*([KMBT]?)/.exec(text);
  if (!m) throw new Error(`No number in "${text}"`);
  const scale: Record<string, number> = { '': 1, K: 1e3, M: 1e6, B: 1e9, T: 1e12 };
  return Number(m[1]) * scale[m[2] ?? '']!;
}
