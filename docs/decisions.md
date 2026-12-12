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
