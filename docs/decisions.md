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
| 2026-12-12 | Tools added (M4): screwdriver 25 ×1.2, magnifying lamp 10K ×1.2, ultrasonic cleaner 1M ×1.25, soldering station 20M ×1.5; they multiply all income incl. hand repairs. Storefront raised 1M → 1.5M | First draft (×1.5/×1.5/×1.5/×2 at 25/2.5K/150K/5M) put the storefront at 10–14 min. Chosen set: storefront ~32 min active, ~23 min hand-repairs-only, ~49 min idle |
| 2026-12-12 | Devices can be unlocked in any order (player's choice); the next-goal card still points at the next one in order | Player freedom; note the greedy simulation sometimes opens the storefront for the console and gets the laptop later |
| 2026-12-12 | Bench boost: each tap on a technician bench gives 2x on that bench for `boostSecondsPerTap` (1 s); only one bench boosted at a time | "2x while tapping" needs a duration per tap; 1 s means steady tapping keeps it on without a punishing timer |
| 2026-12-12 | Shop scene layout: a back counter with one station per device (technicians, progress bar, "+coins" pops, tap to boost); the kitchen table moves to the front for hand repairs | Everything you own stays visible on one screen; locked devices show as faded icons on the counter, so the next thing to unlock is always in view |
| 2026-12-12 | Each repair step has a `kind` (unscrew, remove, place, set-aside, put-back, swap, clean, apply, power) in `src/data/devices.ts`; the close-up animates by kind, and the art per device lives in `src/render/deviceArt.ts` | New devices need data and one art builder, no new close-up code |
| 2026-12-12 | Purchases only use coins already shown on the counter (coins still flying from a repair are not spendable until they land) | What a button shows and what a tap does always agree |
| 2026-12-12 | Debug panel (`?debug`) gets +1 min / +10 min / +1 h fast-forward through the normal tick | Testing pacing on a phone; not reachable in normal play |
| 2026-12-12 | Offline cap stays at 8 h in v1; the upgrade to `offlineCapHoursMax` (24 h) comes in a later milestone | M5 scope is saving + offline; the cap upgrade needs a purchase to hang off |
| 2026-12-12 | Manager perks (e.g. +10% tablet income) wait for M6 (locations); in M5 a manager only keeps its location earning while away | Keeps M5 focused; perks fit with the location work |
| 2026-12-12 | A hidden tab (switched apps, locked phone) counts as time away: credited on return by the same offline rules, and autosave pauses while hidden | Browsers stop the game loop in hidden tabs, so that time was being lost; one rule for "away" is easiest to understand |
| 2026-12-12 | A repair or waiting customer in progress isn't saved; after a reload a new customer comes | Customers are a few seconds of state; nothing earned is lost |
| 2026-12-12 | An imported save code starts its offline clock at the moment of import (no earnings for the time between export and import) | Moving a shop is not time away; avoids double-counting when the old device keeps playing |
| 2026-12-12 | Save that can't be read: the raw text is kept under `repair-shop-tycoon.save-unreadable`, a new shop opens, and a toast says so | Never silently lose progress; a broken save can still be recovered by hand |
| 2026-12-12 | The next-goal card asks for the manager of each open location before pointing at the next location (and after all tools) | Managers are what make "respect the player's time" work; they should be easy to discover |
| 2026-12-12 | Sound on/off is remembered on the device (`repair-shop-tycoon.muted`), separate from the game save and save codes | It's a device preference, not part of the shop |
