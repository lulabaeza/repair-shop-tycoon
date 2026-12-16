/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const CREAM = '#F6E9DC';

export default defineConfig({
  // Relative base so the build works from any static-host sub-path (e.g. GitHub Pages).
  base: './',
  plugins: [
    VitePWA({
      // A new version waits until the player taps "Update" (a toast), never reloads mid-repair.
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'favicon-48x48.png', 'apple-touch-icon.png'],
      manifest: {
        name: 'Repair Shop Tycoon',
        short_name: 'Repair Shop',
        description: 'A cozy idle game: grow a kitchen-table phone repair stall into a chain of repair shops.',
        lang: 'en',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        theme_color: CREAM,
        background_color: CREAM,
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Everything the game needs is precached: it plays fully offline after the first visit.
        globPatterns: ['**/*.{js,css,html,svg,png,woff,woff2}'],
        cleanupOutdatedCaches: true,
        // Plain pages next to the game (the privacy policy) must open as themselves, not as the game.
        navigateFallbackDenylist: [/\/privacy\.html$/],
      },
    }),
  ],
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
