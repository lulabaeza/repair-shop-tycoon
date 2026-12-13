/**
 * Service worker (made by vite-plugin-pwa): caches the whole game so it plays offline and can
 * be installed to the home screen. A new version is never forced: a toast offers it, and
 * otherwise it starts the next time the game is opened.
 * Only in production builds; the dev server runs without a service worker.
 */
import { Capacitor } from '@capacitor/core';
import { registerSW } from 'virtual:pwa-register';
import { showToast } from '../ui/toast';

export function setUpOfflinePlay(app: HTMLElement, beforeReload: () => void): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  // The Android app ships the game inside the APK: it is offline already and updates via a new APK.
  if (Capacitor.isNativePlatform()) return;
  const update = registerSW({
    onNeedRefresh() {
      showToast(app, 'A new version of the shop is ready. Tap to update.', 12_000, () => {
        beforeReload();
        void update(true);
      });
    },
    onOfflineReady() {
      showToast(app, 'Ready to play offline, even without internet.', 4000);
    },
  });
}
