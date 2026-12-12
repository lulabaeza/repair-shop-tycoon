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
| 2026-12-12 | New `manualRepair.customerArrivalSeconds` = 1.2 in economy.json | Pause between customers; short so a second customer is "already waiting", per the design's first 30 seconds |
| 2026-12-12 | A hand repair pays the moment the last step is tapped; the HUD holds that amount back until the flying coins land | Logic stays independent of animation (nothing is lost if the tab closes mid-animation) while the counter still visibly fills as coins arrive |
| 2026-12-12 | "Back to shop" during a repair: customer keeps waiting, progress resets, nothing lost | Cozy pillar: leaving is never punished; a 5-tap repair is quick to redo |
| 2026-12-12 | Customers only bring devices whose close-up has art (`closeupReady` in devices.ts); in M3 that is the smartphone | Never show a device the player can't repair; M4 adds the other four |
| 2026-12-12 | Coin counter moved to a top HUD pill; the bottom panel holds the next goal (and upgrades in M4) | Coins must stay visible during the full-screen close-up so they can fly to it |
| 2026-12-12 | All sounds synthesised with Web Audio; mute not persisted until M5 | No audio files to make or download; settings saving arrives with the save system |
| 2026-12-12 | Game audio follows the iPhone ring/silent switch (default Web Audio behaviour; no `navigator.audioSession` override) | Polite iOS etiquette: a phone on silent stays silent. Revisit if friends expect sound with the switch on silent |
| 2026-12-12 | Keep following the iPhone silent mode, plus a one-time "No sound? Turn off silent mode 🔔" toast on iPhone/iPad when the first repair opens (flag in localStorage) | Silent mode can't be detected from a web page; playing through it would pause the player's music or podcasts. Tested on iOS 18.7: audio ran fine, the phone was simply in silent mode |
