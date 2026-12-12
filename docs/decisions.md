# Decisions log

Record design and balance decisions made while building: date, decision, why.

| Date | Decision | Why |
| --- | --- | --- |
| 2026-12-12 | Web app (Vite + TS + PixiJS) as a PWA instead of Godot | Idle games are UI-heavy; friends play from a link on Android and iPhone; Capacitor later for stores |
| 2026-12-12 | Flat vector, cozy pastel art style | Quick to produce, consistent across many devices, sharp on every screen |
| 2026-12-12 | Unlock costs raised (tablet 3k, flip 50k, laptop 750k, console 7.5M) | Early game was too fast; laptop/storefront now at ~36 min, inside the 30–45 min target |
| 2026-12-12 | Storefront unlock 500,000 (placeholder) | Must come just before the laptop (750,000); tune with the simulation |
| 2026-12-12 | `economy.json` is validated at startup (`src/core/config.ts`); a broken file shows an error screen instead of a half-working game | Balance edits are frequent; a typo should fail loudly with the exact path, not silently produce NaN coins |
| 2026-12-12 | Layout: shop scene takes the top 55% of the screen, HTML panel the rest; on wide screens the game stays a 480 px max phone column | Portrait, one-thumb play; panel area is where upgrades live, scene must still read clearly |
| 2026-12-12 | Nunito self-hosted through `@fontsource/nunito` (weights 600/700/800) | Art style asks for a self-hosted rounded font; no network calls in v1 |
| 2026-12-12 | Until tools exist in `economy.json`, "first upgrade" in the simulation means the first purchase of any kind (a 15-coin technician) | Tools (better screwdriver etc.) have no numbers yet and no milestone builds them; proposal: add tool numbers in M4 |
| 2026-12-12 | Bench counts are visual (where hand repairs happen), not a cap on technicians | The kitchen table has 1 bench but 3 devices; a cap would block the early game |
| 2026-12-12 | A hand repair takes the device's `repairTimeSeconds` and pays `payout` × reputation bonus | No separate manual numbers in the JSON; 3–15 s matches the design's 3–8 s for early devices |
| 2026-12-12 | Displayed numbers round down (999,999 shows `999K`, not `1M`) | The display never claims more coins than the player has, so "can I afford it?" is never misleading |
| 2026-12-12 | Live loop catches up at most 5 s of ticks per frame; longer gaps belong to offline earnings (M5) | Avoids a freeze after the tab was in the background |
| 2026-12-12 | Simulation greedy score = time to afford + payback time; device unlock bundled with its first technician, location with the device needing it | "Best income per cost" alone ignores waiting; an unlock alone earns nothing |
| 2026-12-12 | Storefront unlock raised 500,000 → 1,000,000 (replaces the 500,000 placeholder above) | M2 simulation: at 500k an active player opened it at ~25 min, before the 30–45 min target. At 1M: active 30 min, hand-repairs-only 27 min, idle 36 min. At 1.5M+ the greedy player skipped the laptop and opened the storefront for the console. The storefront now costs more than the laptop (750k); fine, since the laptop needs the storefront and both are bought together |
