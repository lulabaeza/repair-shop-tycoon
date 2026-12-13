/**
 * Draws the app icon (SVG, palette from docs/art-style.md) and renders the PNG sizes the PWA
 * manifest and iPhone need, using Playwright's Chromium. Run after changing the icon:
 *   npm run icons
 * Output goes to public/ and is committed.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const C = {
  wall: '#f6e9dc',
  floor: '#e8cdb5',
  deviceDark: '#4f5b73',
  screenMint: '#a7e0d0',
  terracotta: '#e59a7a',
  coin: '#f2c14e',
  coinText: '#8a6414',
  text: '#4a3b30',
  steel: '#c9c1b8',
};

/** The drawing, inside a 512 box; everything stays in the maskable safe circle (r = 205). */
const ART = `
  <ellipse cx="256" cy="410" rx="120" ry="16" fill="${C.text}" opacity="0.10"/>
  <g transform="rotate(-10 256 256)">
    <rect x="176" y="112" width="160" height="280" rx="30" fill="${C.deviceDark}"/>
    <rect x="192" y="142" width="128" height="208" rx="12" fill="${C.screenMint}"/>
    <rect x="236" y="124" width="40" height="8" rx="4" fill="${C.text}" opacity="0.5"/>
    <circle cx="232" cy="222" r="10" fill="${C.text}"/>
    <circle cx="280" cy="222" r="10" fill="${C.text}"/>
    <path d="M222 260 Q256 292 290 260" stroke="${C.text}" stroke-width="10" fill="none" stroke-linecap="round"/>
    <circle cx="256" cy="372" r="9" fill="${C.screenMint}" opacity="0.6"/>
  </g>
  <g transform="rotate(42 300 330)">
    <rect x="292" y="196" width="16" height="120" rx="6" fill="${C.steel}"/>
    <rect x="296" y="186" width="8" height="18" rx="3" fill="${C.steel}"/>
    <rect x="278" y="306" width="44" height="98" rx="18" fill="${C.terracotta}"/>
    <rect x="290" y="322" width="6" height="66" rx="3" fill="#fff" opacity="0.35"/>
  </g>
  <circle cx="358" cy="148" r="38" fill="${C.coin}"/>
  <circle cx="358" cy="148" r="26" fill="none" stroke="${C.coinText}" stroke-width="5" opacity="0.35"/>
  <path d="M150 128 l8 -22 l8 22 l22 8 l-22 8 l-8 22 l-8 -22 l-22 -8 z" fill="${C.coin}"/>
`;

/** For browsers and Android "any": a rounded tile with transparent corners. */
const ROUNDED = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="112" fill="${C.wall}"/>${ART}</svg>`;

/** Maskable (Android crops it to its own shape) and iPhone (rounds it itself): full bleed. */
const FULL = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="${C.wall}"/>${ART}</svg>`;

/** Android adaptive icon (Capacitor): the launcher crops to its own shape, so the art is shrunk into the safe zone. */
const ADAPTIVE_FG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <g transform="translate(256 256) scale(0.72) translate(-256 -256)">${ART}</g></svg>`;
const ADAPTIVE_BG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="${C.wall}"/></svg>`;
/** Launch splash: the icon art small in the middle of a cream screen. */
const SPLASH = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="${C.wall}"/>
  <g transform="translate(256 256) scale(0.3) translate(-256 -256)">${ART}</g></svg>`;

const outputs: { file: string; svg: string; size: number }[] = [
  { file: 'pwa-192x192.png', svg: ROUNDED, size: 192 },
  { file: 'pwa-512x512.png', svg: ROUNDED, size: 512 },
  { file: 'maskable-512x512.png', svg: FULL, size: 512 },
  { file: 'apple-touch-icon.png', svg: FULL, size: 180 },
  { file: 'favicon-48x48.png', svg: ROUNDED, size: 48 },
  // Sources for `npx capacitor-assets generate --android` (output is under ../assets/, not public/).
  { file: '../assets/icon-only.png', svg: FULL, size: 1024 },
  { file: '../assets/icon-foreground.png', svg: ADAPTIVE_FG, size: 1024 },
  { file: '../assets/icon-background.png', svg: ADAPTIVE_BG, size: 1024 },
  { file: '../assets/splash.png', svg: SPLASH, size: 2732 },
  { file: '../assets/splash-dark.png', svg: SPLASH, size: 2732 },
];

async function main(): Promise<void> {
  mkdirSync('assets', { recursive: true });
  writeFileSync('public/favicon.svg', ROUNDED.trim() + '\n');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ deviceScaleFactor: 1 });
    for (const { file, svg, size } of outputs) {
      await page.setViewportSize({ width: size, height: size });
      await page.setContent(
        `<html><body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`,
      );
      await page.screenshot({ path: `public/${file}`, omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
      console.log(`public/${file}`);
    }
  } finally {
    await browser.close();
  }
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
