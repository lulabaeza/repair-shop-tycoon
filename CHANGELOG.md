# Changelog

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
- Not yet: saving (M5). Reloading the page starts over.
