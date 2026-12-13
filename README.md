# Repair Shop Tycoon

A cozy idle game: grow a kitchen-table phone repair stall into a chain of repair shops.

**Play:** https://lulabaeza.github.io/repair-shop-tycoon/

Best on a phone held upright. To install it: on Android, open the link in Chrome and choose
"Add to Home screen" / "Install app"; on iPhone, open it in Safari, tap Share, then
"Add to Home Screen". After the first visit it plays offline. Your shop is saved on your
device only; Settings has a save code to move it to another phone.

## Development

Vite + TypeScript + PixiJS, tests with Vitest and Playwright.

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server (add `-- --host` to open it on your phone) |
| `npm test` | Unit tests (game logic in `src/core/`) |
| `npm run e2e` | Browser tests at phone size, including the offline app |
| `npm run build` | Production build in `dist/` |
| `npm run simulate -- --goal` | Balance simulation against the pacing targets (`--prestige` for runs after selling, `--screws` for golden screws and boosts) |
| `npm run icons` | Redraw the app icons in `public/` and the Android icon/splash sources in `assets/` |
| `npm run android:apk` | Build the Android app: `apk/repair-shop-tycoon-<version>.apk` |
| `npm run android:open` | Open the Android project in Android Studio (emulator, debugging) |

Every push to `master` runs the unit tests, builds, and publishes to GitHub Pages
(`.github/workflows/deploy.yml`).

## Android app (APK)

The same game wrapped with Capacitor (`android/`, `capacitor.config.ts`). Needs Android Studio
(for the SDK and its bundled Java). `npm run android:apk` builds the web app, copies it into
`android/` and produces a debug-signed APK in `apk/`. Send that file to a friend: on the phone,
open it and allow "Install unknown apps" when asked. The app's save is separate from the
browser version: use the save code in Settings to carry a shop across.

After changing the icon, run `npm run icons` then `npx capacitor-assets generate --android`.

## Docs

| File | What it is |
| --- | --- |
| `CLAUDE.md` | Pillars, stack and architecture rules |
| `docs/design.md` | Game design |
| `docs/economy.md` | Formulas, prestige, achievements, pacing and how balance is checked |
| `docs/art-style.md` | Palette and visual rules |
| `docs/roadmap.md` | Milestones M1 to M9 |
| `docs/decisions.md` | Design decisions made while building |
| `docs/build-notes.md` | Working notes: checks to run, status |
| `src/data/economy.json` | Every balance number in the game |
