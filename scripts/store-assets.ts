/**
 * Google Play store graphics, made from the real game:
 *   npm run store-assets
 * - icon-512.png: the full-bleed app icon (Play rounds the corners itself)
 * - feature-graphic.png: 1024x500 banner
 * - screenshot-*.png: 1080x2160 phone screenshots of a mid-game shop, staged with the simulation
 * Output goes to store/ and is committed. Starts its own Vite dev server (the dev hooks on
 * window are only there in dev).
 */
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { chromium, type Page } from '@playwright/test';
import { createServer } from 'vite';
import { SAVE_KEY } from '../src/core/save';
import { SAVE_VERSION } from '../src/core/state';
import { defaultSimOptions, simulate } from './simulation';

const OUT = 'store';
const PORT = 5199;
const C = { wall: '#F6E9DC', floor: '#E8CDB5', wood: '#B98F6E', text: '#4A3B30', coin: '#F2C14E', mint: '#A7E0D0' };

/** A shop about an hour and a half in: a few devices staffed, a second location open, orders on the board. */
function stagedState() {
  const { final } = simulate(defaultSimOptions({ player: 'goal', maxSeconds: 90 * 60 }));
  return { ...final, goldenScrews: Math.max(final.goldenScrews, 24) };
}

async function seed(page: Page, state: object): Promise<void> {
  await page.addInitScript(
    ({ key, json }) => {
      if (sessionStorage.getItem('store-seeded')) return;
      sessionStorage.setItem('store-seeded', '1');
      const save = JSON.parse(json);
      save.lastSavedAt = Date.now(); // no "welcome back" sheet
      localStorage.setItem(key, JSON.stringify(save));
    },
    { key: SAVE_KEY, json: JSON.stringify({ saveVersion: SAVE_VERSION, lastSavedAt: 0, state: { ...state, saveVersion: SAVE_VERSION } }) },
  );
}

async function openGame(page: Page): Promise<void> {
  await page.goto(`http://localhost:${PORT}/`);
  await page.waitForFunction(() => (window as any).__game && (window as any).__shop);
  // Let technicians start working and a customer walk in.
  await page.waitForFunction(() => (window as any).__shop.customerArrived, undefined, { timeout: 30_000 });
  await page.waitForTimeout(1500);
}

async function tapCanvas(page: Page, x: number, y: number): Promise<void> {
  const box = (await page.locator('canvas').boundingBox())!;
  await page.touchscreen.tap(box.x + x, box.y + y);
}

async function screenshots(page: Page): Promise<void> {
  // 1. The shop.
  await page.screenshot({ path: `${OUT}/screenshot-1-shop.png` });

  // 2. A hand repair, one step in.
  const area = await page.evaluate(() => {
    const a = (window as any).__shop.bench.hitArea;
    return { x: a.x + a.width / 2, y: a.y + a.height / 2 };
  });
  await tapCanvas(page, area.x, area.y);
  await page.waitForFunction(() => (window as any).__game.session !== null);
  await page.waitForFunction(() => (window as any).__closeup.busy.size === 0);
  const target = await page.evaluate(() => {
    const w = window as any;
    const s = w.__game.session;
    const id: string = s.steps[s.stepIndex].targets[0];
    const p = w.__closeup.def.targets[id].display.getGlobalPosition();
    return { x: p.x, y: p.y };
  });
  await tapCanvas(page, target.x, target.y);
  await page.waitForTimeout(350); // mid-pop: particles in the air
  await page.screenshot({ path: `${OUT}/screenshot-2-repair.png` });
  await page.evaluate(() => (window as any).__closeup.goBack());
  await page.waitForFunction(() => (window as any).__game.session === null);
  await page.waitForTimeout(800);

  // 3. Orders, golden screws and boosts.
  await page.locator('.orders-card').click();
  await page.locator('.modal-card.orders').waitFor();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/screenshot-3-orders.png` });
  await page.getByRole('button', { name: 'Close orders' }).click();
  await page.waitForTimeout(400);

  // 4. The map of locations.
  await page.locator('.map-btn').click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/screenshot-4-map.png` });
}

function fontFace(weight: number): string {
  const b64 = readFileSync(`node_modules/@fontsource/nunito/files/nunito-latin-${weight}-normal.woff2`).toString('base64');
  return `@font-face{font-family:Nunito;font-weight:${weight};src:url(data:font/woff2;base64,${b64}) format('woff2');}`;
}

async function featureGraphic(page: Page): Promise<void> {
  // The icon art without its tile background, so it stands on the banner's counter.
  const icon = readFileSync('public/favicon.svg', 'utf8').replace(/<rect width="512" height="512"[^>]*\/>/, '');
  await page.setViewportSize({ width: 1024, height: 500 });
  await page.setContent(`<!doctype html><html><head><style>
    ${fontFace(700)}${fontFace(800)}
    body{margin:0;width:1024px;height:500px;overflow:hidden;font-family:Nunito,sans-serif;background:${C.wall};}
    .floor{position:absolute;left:0;right:0;bottom:0;height:120px;background:${C.floor};}
    .counter{position:absolute;left:0;right:0;bottom:120px;height:22px;background:${C.wood};}
    .icon{position:absolute;left:60px;top:66px;width:360px;height:360px;}
    .icon svg{width:100%;height:100%;}
    .text{position:absolute;left:440px;top:100px;right:30px;color:${C.text};}
    h1{margin:0;font-size:76px;line-height:.95;font-weight:800;letter-spacing:-1px;}
    p{margin:22px 0 0;font-size:27px;white-space:nowrap;font-weight:700;opacity:.75;}
    .dot{position:absolute;border-radius:50%;background:${C.coin};}
  </style></head><body>
    <div class="counter"></div><div class="floor"></div>
    <div class="dot" style="left:420px;top:60px;width:26px;height:26px"></div>
    <div class="dot" style="left:960px;top:40px;width:18px;height:18px;background:${C.mint}"></div>
    <div class="dot" style="left:385px;top:250px;width:22px;height:22px"></div>
    <div class="icon">${icon}</div>
    <div class="text"><h1>Repair Shop<br>Tycoon</h1><p>Fix gadgets, grow a cozy repair empire.</p></div>
  </body></html>`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${OUT}/feature-graphic.png`, clip: { x: 0, y: 0, width: 1024, height: 500 } });
}

async function main(): Promise<void> {
  mkdirSync(OUT, { recursive: true });
  copyFileSync('public/maskable-512x512.png', `${OUT}/icon-512.png`);
  console.log(`${OUT}/icon-512.png`);

  const server = await createServer({ server: { port: PORT, strictPort: true }, logLevel: 'warn' });
  await server.listen();
  // Software WebGL: headless GPU rendering can leave a large canvas blank at 3x.
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    // 405x810 CSS pixels at 8/3x = 1080x2160: a tall phone, at the 2:1 limit Play allows.
    const phone = await browser.newContext({ viewport: { width: 405, height: 810 }, deviceScaleFactor: 8 / 3, isMobile: true, hasTouch: true });
    const page = await phone.newPage();
    page.on('pageerror', (e) => console.error('page error:', e.message));
    await seed(page, stagedState());
    await openGame(page);
    await screenshots(page);
    console.log(`${OUT}/screenshot-1..4 (1080x2160)`);

    const flat = await browser.newPage({ deviceScaleFactor: 1 });
    await featureGraphic(flat);
    console.log(`${OUT}/feature-graphic.png`);
  } finally {
    await browser.close();
    await server.close();
  }
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
