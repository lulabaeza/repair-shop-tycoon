# Changelog

## M12 — Decorations and themes (2026-12-16)

- Decorate sheet (house button on the HUD): spend golden screws on a plant, poster, pet and coffee machine for each open shop, and on three whole-shop themes (`src/ui/decor.ts`, `src/core/decor.ts`). Each row shows its bonus before you buy; two taps to buy ("Sure?").
- Decorations add +2–5% income at their own shop; the worn theme adds +3–5% to everything and can be switched for free. All kept when selling to a chain. Prices in `economy.json` under `decor`.
- The shop scene draws what you own (fern, poster, cat, coffee machine) and re-colours walls and floor for the theme.
- Save v9 (migration from v8). Unit tests (`tests/decor.test.ts`, config cases) and browser tests (`tests/e2e/decor.spec.ts`).

## Google Play prep (2026-12-15)

- `npm run android:aab` builds a release App Bundle signed with the upload key (android/keystore.properties or ANDROID_KEYSTORE_* env vars).
- Privacy policy page at `privacy.html` for the store listing.
- Store graphics (`npm run store-assets`: icon, feature graphic, screenshots from a simulated mid-game shop) and listing text in `store/`.

## Release 0.2.0 (2026-12-13)

- Android app (versionCode 2) and web version with M10 (orders, golden screws) and M11 (boosts).

## M11 — Boosts (2026-12-13)

- Spend golden screws in the Orders sheet: ×5 income for 30 minutes or 2 hours of play, or a time warp paying 1 or 4 hours of income at once (`src/core/boosts.ts`). Two taps to buy ("Sure?").
- The boost timer only runs while the game is open; buying more adds time (up to 4 hours). A glowing "×5 · 29m 58s" chip under the coin counter opens the boosts.
- Balance: the simulation now hands in orders, collects run milestones and can spend screws (`npm run simulate -- --screws`). Orders lengthened to 20 / 60 / 180 minutes and boosts priced (warps 10 / 35, ×5 boosts 35 / 120 screws) so spending every screw makes a nonstop player's first sale ~25% sooner (was ~5x with M10's numbers).
- Save v8 (migration from v7). Unit tests (`tests/boosts.test.ts`, config cases) and browser tests (`tests/e2e/boosts.spec.ts`).

## M10 — Orders and golden screws (2026-12-13)

- Golden screws: a second currency earned only by playing, kept across sales (`state.goldenScrews`).
- Order board (`src/core/orders.ts`, `src/ui/orders.ts`): up to 3 customer orders with a little story each; fix N of a device, N repairs by hand, or earn N coins. Sized from the shop's speed right now, no deadlines, free swap. A slim Orders card under the goal card shows progress and lights up when one is ready; a chime and toast announce it.
- Run milestones (`src/core/runMilestones.ts`): 1M / 100M / 10B / 1T coins in one run pay screws every run; fastest times kept as personal bests.
- Welcome-back gift: 2 screws after 4+ hours away, in the welcome-back sheet. No streaks.
- Per-device repair counts (hands, technicians, and managed benches while away) for device orders.
- Save v7 (migration from v6). Unit tests (`tests/orders.test.ts`, config cases) and browser tests (`tests/e2e/orders.spec.ts`). Roadmap M11–M13 added from player feedback.

## Android app (2026-12-13)

- Capacitor 9 wrapper (`android/`, app id `com.repairshoptycoon.game`), portrait only, cream splash, adaptive launcher icon drawn from the same SVG art (`npm run icons` → `assets/` → `capacitor-assets`).
- `npm run android:apk` builds a sideloadable debug APK into `apk/`. Checked on an API 37 emulator: shop loads, taps work, repair close-up opens.
- Android back button (`@capacitor/app`, `src/platform/backButton.ts`): closes an open sheet, leaves the repair close-up for the shop, and on the shop sends the app to the background.
- The service worker is not registered inside the app (the game ships in the APK; updates come as a new APK).

## M1 — Project skeleton (2026-12-12)

- Vite + TypeScript (strict, `noUncheckedIndexedAccess`) + PixiJS v8 + Vitest. Scripts: `dev`, `build`, `preview`, `test`, `typecheck`.
- Folder layout from `CLAUDE.md` (`src/core`, `src/data`, `src/render`, `src/ui`, `src/audio`, `tests`, `public`).
- `src/core/config.ts`: typed, validated loader for `economy.json` (clear path-based errors; tested in `tests/config.test.ts`).
- Portrait layout: Pixi shop canvas on top (55%), HTML panel below; phone-width column on desktop; safe-area aware.
- Blank kitchen-table shop scene in the palette, built from a placeholder shape factory (`src/render/shapes.ts`).
- Placeholder HUD: coin counter and "Next goal" card. Nunito font self-hosted via `@fontsource/nunito`.

## M2 — Core economy (2026-12-12)

- `src/core/state.ts`: plain, serialisable `GameState` + `createInitialState()`.
- `src/core/economy.ts`: single/bulk technician cost, closed-form max-affordable, milestone multipliers, per-device and total income (reputation + tap boost), unlock rules.
- `src/core/actions.ts`: `buyTechnicians` (n / x10 / max), `unlockDevice`, `unlockLocation`, `completeManualRepair`, `earn`. Impossible actions return the same state unchanged.
- `src/core/tick.ts`: `tick(state, dt)` (exact for any dt, ready for offline earnings) and `stepFixed` for a 10 ticks/s loop with render interpolation alpha.
- `src/core/format.ts`: `1.23K`, `4.5M`, … `T`, then `aa`, `ab`…; rounds down; `formatDuration`.
- `scripts/simulate.ts` (`npm run simulate [-- --no-boost | --idle] [--hours=N]`): greedy headless playthrough printing unlock times vs targets and income snapshots.
- 69 Vitest tests across config, economy, actions, tick, format and the simulation.

## M3 — The manual repair (2026-12-12)

- Customers walk up to the kitchen table with a cracked smartphone; "Tap to repair" bubble; they wait forever, no timers.
- Full-screen repair close-up: unscrew 2 screws → lift the cracked screen (shards) → snap in the new screen (film tab peels off) → power on (flicker, smiley, chime) → coins fly to the counter → happy customer leaves.
- Golden hint glow on the right spot, stronger after 1.5 s idle or a wrong tap. Wrong taps only ripple and pulse the hint. "Back to shop" leaves mid-repair with no penalty.
- Synthesised Web Audio sounds (click, pop, snap, whoosh, chime, coin, tock), mute button, short vibration on Android. Audio unlocks on iPhone-safe gestures; one-time silent-mode hint on iPhone; `?debug` panel shows audio state on a phone.
- One full-screen Pixi canvas with the HTML HUD on top: coin pill (top), next-goal card with progress bar (bottom).
- Core: `repair.ts` (step state machine), `shopFlow.ts` (customer queue), `game.ts` (runtime); step content and customer lines in `src/data/devices.ts`; new `manualRepair.customerArrivalSeconds` in economy.json. 87 tests.

## M4 — Technicians and upgrades (2026-12-12)

- Upgrade panel (HTML): next-goal card, hire technicians ×1 / ×10 / Max, unlock devices, open the storefront, buy tools. Each device row shows technicians, income per second and a bar to the next ×2 speed milestone. Unaffordable buttons are faded and only give a soft "tock".
- Shop scene redone: a back counter with a station per device. Technicians work with a progress bar and "+coins" pops; tapping a station gives that bench 2x speed for a second per tap. Hand repairs stay at the kitchen table in front, with device-specific icons.
- All 5 devices have close-up repairs (smartphone, tablet, flip phone, laptop, game console), driven by step kinds and per-device art (`src/render/deviceArt.ts`). Resizing mid-repair keeps progress.
- Tools (`tools` in economy.json): four one-time buys that multiply all income. Storefront now 1.5M. Balance logged in `docs/decisions.md`.
- HUD shows income per second under the coin counter. New sounds: buy, unlock, boost.
- Core: `buyTool`, `toolMultiplier`, `technicianCycleSeconds`, `nextGoal` (`src/core/goals.ts`), Game hire/unlock/tool/boost wrappers. Tests for all of them (101 total).
- Debug panel: +1 min / +10 min / +1 h fast-forward. Tween errors can no longer freeze the game loop.

## M5 — Saving and offline earnings (2026-12-12)

- Autosave every 10 s, when the page is hidden, on `pagehide` and after every purchase (`src/platform/persistence.ts`). Versioned save (v2) with migrations from v1; a save that can't be read is kept as a backup and a new shop opens.
- Managers: one per location (kitchen table 1K, storefront 1M). A managed location keeps earning while the game is closed; manager portraits appear on the shop wall. The next-goal card points at missing managers.
- Offline earnings (`src/core/offline.ts`): income of managed locations × time away, capped at 8 h, nothing if the clock went backwards. Time in a hidden tab is credited the same way on return.
- "While you were away" modal: time away, repairs done, coins earned, Collect sends coins to the counter. Without a manager, a friendly tip after longer breaks.
- Settings sheet (gear button): sound on/off (remembered), copy your save code, load a save code with an in-game "Replace this shop?" confirm.
- Debug panel: "Away 10 min / 1 h / 9 h" buttons.
- Tests for save round-trip, v1 migration, broken saves, save codes, offline math and managers (115 total).

## M6 — Locations (2026-12-12)

- Three locations in order: kitchen table, storefront (12M), mall kiosk (200M), each with its own scene, benches, customers and manager.
- Map sheet (new HUD button): a card per location with income/s, manager, and Go / Open. Opening one celebrates and takes you there.
- The workbench and manager row show the current location; tools stay shop-wide. The next-goal card stays global and tapping it goes to the goal.
- Device #6, the Desktop PC, at the mall kiosk, with its own close-up. Manager perk: +10% income at that location.
- Rebalance (goal-follower simulation: storefront 35 min, kiosk 1 h 51). Save v3 (current location).
- A new location gets customers with devices from your other shops until its first device is unlocked.
- Shop scene respects the iPhone notch (wall decor moves below the HUD).

## M7 — Salvage and crafting (2026-12-12)

- Parts: screws, screens, batteries, chips and the rare vintage chip. Each device drops its own two kinds.
- Hand repairs find a part 30% of the time (vintage chip 2%, hand repairs only): parts hop out of the device at power-on with "Found a screen!".
- Every staffed bench sets a part aside every 4 minutes ("+1 screw" pops over the bench), and keeps doing it while you're away at managed locations. The welcome-back modal counts them.
- Workshop (new toolbox button, appears with the first part): parts shelf and 8 gadgets with recipes, what they do and the income they add right now. A badge counts gadgets ready to build.
- Gadgets: one per device (×1.5 that device), shop radio (all income ×1.1), homemade robot (sits on your best bench and keeps it at 2x while you play).
- Core: `src/core/workshop.ts` (drops, bench salvage, crafting, robot), `gadgetMultiplier` in income, hand payout and speed; `tickDetailed`/`stepFixed` report bench finds; `salvaged` game event. Save v4 (parts, gadgets, bench progress) with migration from v3.
- Simulation counts bench salvage, expected hand drops and crafting (goal-follower: storefront 34 min, kiosk 1 h 39).
- 157 tests (new `tests/workshop.test.ts`, config and save cases).
- Browser tests with Playwright (`npm run e2e`): 4 smoke tests at phone size (new shop + save, v3 save migration with offline parts, building a gadget raises income as shown, a hand repair with finds). They fail on any console error.
- Fix: tapping the table while the device and "Tap to repair" bubble were still popping in left their animations running on destroyed sprites (the animation was dropped with a console error).

## M8 — Prestige: sell to a chain (2026-12-12)

- `src/core/prestige.ts`: reputation from all-time earnings (`floor(sqrt(totalEarnings / divisor))`), pending reputation, next point, `canSell`, the suggested sale size, and `sellToChain` (keeps reputation, all-time earnings, gadgets and parts; resets the rest).
- Save v5: `totalEarnings` (all runs) and `timesSold`; v4 saves migrate with `totalEarnings = lifetimeEarnings`.
- `Game.sell()` resets the shop flow, boost and repair session and emits `sold`; the game saves right away and the shop scene rebuilds.
- "Sell to a chain" sheet (`src/ui/sell.ts`): reputation now vs after selling with the income bonus, advice on when a sale is a great one, the next point, what you keep and what starts over, and a second in-sheet confirmation. Opened from a new card at the bottom of the map and from the goal card.
- Goal card: once everything is bought, the next goal is "Sell to a chain for +N reputation" with progress toward the suggested size.
- Balance: prestige divisor 1e6 → 2e9; first sale suggested at 50 reputation (goal-follower: 2 days 2 h), later ones at +50% reputation. A two-day sale gives 48 reputation (+96%), and run 2 reaches run 1's peak in 0.51x the time.
- Simulation: start from any state and stop at an earnings target; `prestigeCheck()` and `npm run simulate -- --prestige` time run 2 against run 1; the goal report shows when a sale is first suggested.
- Tests: `tests/prestige.test.ts` (formula, sale, no farming, bonus applied, migration, pacing in the sim), config checks for the new fields, and an e2e test for the whole sell flow.

## M9 — Installable app, music, settings, achievements (2026-12-12)

- PWA via `vite-plugin-pwa`: manifest (standalone, portrait, cream theme), icons (192, 512, maskable 512, Apple touch 180, favicon), and a service worker that precaches the whole game so it plays offline. New versions are offered with a "Tap to update" toast, never forced. iPhone home-screen meta tags.
- `npm run icons` (`scripts/icons.ts`) draws the icon as SVG and renders every PNG size with Playwright's Chromium.
- Music: `src/audio/lofi.ts` (the loop as data: ii–V–I–vi at 72 BPM with swing, soft drums, sparse bell melody, seeded per bar) and `src/audio/music.ts` (Web Audio synths, warm low-pass, fades, pauses while hidden). On by default; plays only while sound is on.
- Settings: Music on/off, big numbers "1.23M" or "1.23e6" (`formatNumber` styles), and an Achievements button. Kept as device preferences (`src/platform/preferences.ts`).
- Achievements: 13 in `economy.json` (hand repairs, technicians, locations, all devices, gadgets, sales, total earnings), each a small permanent income bonus; `src/core/achievements.ts`; save v6 adds `achievements` and `handRepairs`. Kept when selling. Announced with a chime and a toast; listed with progress in the achievements sheet.
- Toasts now queue instead of overlapping.
- Tests: achievements, the lo-fi loop, scientific numbers, config checks; e2e for settings, the first achievement, and a new "installed-app" project that builds the game and checks the manifest, the service worker and playing offline.
- Settings has "Report a bug": the player's description, recent errors (kept in memory by `src/platform/errorLog.ts`) and optionally the save code, shared via the share sheet or copied.
