# Build roadmap

Build in this order. Each milestone ends with something playable. Don't start the next one until the acceptance criteria pass.

## M1 — Project skeleton
- Vite + TypeScript (strict) + PixiJS v8 + Vitest set up; `npm run dev`, `npm test`, `npm run build` all work.
- Folder layout from `CLAUDE.md`. `economy.json` loaded with a typed loader.
- Portrait layout: Pixi canvas for the shop on top, HTML panel area below.
- **Done when:** a blank shop scene in the palette renders at 390×844 and tests run.

## M2 — Core economy (no visuals needed)
- `src/core/`: state, fixed-tick update, costs (single and bulk), income, milestone multipliers, number formatting.
- `scripts/simulate.ts` headless balance simulation (see `docs/economy.md`).
- **Done when:** unit tests cover cost/income/milestones; the simulation prints unlock times close to the pacing table.

## M3 — The manual repair (the heart of the game)
- Customer arrives with a smartphone → tap the bench → repair close-up → tap 4 steps → power-on chime → coins fly to the counter.
- Hint pulse on the correct spot; wrong taps do nothing bad.
- Placeholder shapes + simple Web Audio sounds (click, snap, chime, coin).
- **Done when:** repairing a phone feels satisfying on a real phone. Get a friend to try it.

## M4 — Technicians and upgrades
- Upgrade panel: unlock devices, hire technicians (x1 / x10 / max), see next milestone.
- Technicians repair automatically; tapping their bench gives the 2x boost.
- All 5 devices with their repair steps.
- **Done when:** you can play from 0 to the game console unlock.

## M5 — Saving and offline earnings
- Autosave (10 s, on hide, on pagehide), versioned save with migrations.
- Managers per location; offline earnings with cap; "While you were away" modal.
- Export/import save code in settings.
- **Done when:** close the tab for 1 hour, reopen, and get the correct earnings; a save code restores progress on another device.

## M6 — Locations
- Kitchen table → storefront → mall kiosk; each with its own benches and manager.
- Map screen to switch locations.
- **Done when:** the storefront unlocks around 30 to 45 minutes in simulation and in play.

## M7 — Salvage and crafting
- Parts drop from repairs; workshop screen; 5 to 10 craftable gadgets with permanent boosts.
- **Done when:** crafting a gadget changes income as shown in the UI.

## M8 — Prestige
- "Sell to a chain" screen showing reputation you'd earn; reset with confirmation; reputation bonus applied.
- **Done when:** a second run reaches the first run's peak in about half the time (check with the simulation).

## M9 — PWA and polish
- `vite-plugin-pwa`: manifest, icons, offline caching; installable on Android and iPhone.
- Lo-fi music toggle, settings (sound, music, number format), achievements.
- Deploy to a static host (GitHub Pages, Netlify or Cloudflare Pages) and share the link with friends.
- **Done when:** friends can install it from a link and play offline.

## After v1: player feedback (2026-12-13)

From a friend's feedback, checked against the pillars (see `docs/decisions.md`). Golden screws are earned only by playing, never bought. Orders and milestones earn them; boosts and decorations spend them.

## M10 — Orders and golden screws
- Golden screws: a second currency, kept across sales.
- Order board: up to 3 customer orders (fix N of a device, N repairs by hand, earn N coins), sized from the shop's current speed, no deadlines, free swap.
- Run milestones: coin goals that pay screws again every run, with personal-best times (no clock to beat).
- Welcome-back gift: screws after 4+ hours away. No streaks (replaces "daily rewards").
- **Done when:** a new player gets a first order within a minute, the board fills as the shop grows, and old saves load with screws for milestones already passed.

## M11 — Boosts
- Boosts bought with golden screws: ×5 income for a while (30 minutes or 2 hours of play; the timer pauses while the game is closed). Screws never expire, so they are the "stored boosts".
- Time warps: instantly get N hours of income.
- Later, the natural place for an optional rewarded ad.
- **Done when:** a boost changes income as shown, survives closing the game, and the simulation shows how often a regular player can afford one.

## M12 — Decorations and themes
- Decoration slots per location (plants, posters, a cat, a coffee machine) and whole-shop themes, bought with golden screws, kept across sales.
- Each gives a small bonus (+2–5% income or faster customers), shown before buying.
- **Done when:** a bought decoration shows in the shop scene and its bonus shows in income.

## M13 — Head office (research)
- A research tree unlocked by the first sale. Every reputation point earned also gives a research point; spending them never lowers the reputation bonus.
- Branches such as speed, offline, parts and orders.
- **Done when:** a second run with research reaches the first run's peak faster than without (simulation).

## Later
- Named technicians with a personality and a perk, earned from orders and milestones and levelled with parts (no random packs). Only if the game still needs depth after M13.
