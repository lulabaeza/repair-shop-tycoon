import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Android app wrapper (Capacitor). The app is the same web build (`dist/`), loaded from inside
 * the APK, so it plays fully offline with no service worker. Build steps: README "Android APK".
 */
const config: CapacitorConfig = {
  appId: 'com.repairshoptycoon.game',
  appName: 'Repair Shop Tycoon',
  webDir: 'dist',
  backgroundColor: '#F6E9DC',
  android: {
    // Saves live in the WebView's localStorage; nothing is loaded from the network.
    allowMixedContent: false,
  },
};

export default config;
