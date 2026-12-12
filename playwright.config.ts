/**
 * Browser tests (npm run e2e): the real game in headless Chromium, emulating a phone held
 * upright (390Ã—844, touch). Each test gets a fresh browser profile, so it never touches the
 * save in your own browser. Reuses a dev server already running on :5173, else starts one.
 * The "installed-app" project (pwa.spec.ts) builds the game and serves the build on :4173,
 * because the service worker only exists in a production build.
 */
import { defineConfig } from '@playwright/test';

const PORT = 5173;
const PREVIEW_PORT = 4173;

export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? 'github' : 'list',
  timeout: 30_000,
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 390, height: 844 },
    // 2, not a real iPhone's 3: keeps the software renderer (CI) usable; a 3x canvas is 1170Ã—2532.
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    // Leave a screenshot and trace behind when a test fails (in test-results/).
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    // Locally, draw with the real GPU (Windows/D3D11): ~60 fps instead of ~18 in software, so
    // timing behaves like a phone. CI (or E2E_SOFTWARE=1) keeps the software renderer.
    launchOptions: {
      args: process.env['CI'] || process.env['E2E_SOFTWARE'] ? [] : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
    },
  },
  projects: [
    { name: 'phone-chromium', testIgnore: 'pwa.spec.ts' },
    { name: 'installed-app', testMatch: 'pwa.spec.ts', use: { baseURL: `http://localhost:${PREVIEW_PORT}` } },
  ],
  webServer: [
    {
      command: `npx vite --port ${PORT} --strictPort`,
      url: `http://localhost:${PORT}`,
      reuseExistingServer: !process.env['CI'],
      timeout: 60_000,
    },
    {
      // Always a fresh build, so the test never runs an old one.
      command: `npx vite build --logLevel warn && npx vite preview --port ${PREVIEW_PORT} --strictPort`,
      url: `http://localhost:${PREVIEW_PORT}`,
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
