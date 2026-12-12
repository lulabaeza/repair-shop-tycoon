# Repair Shop Tycoon — instructions for Claude Code

A relaxing idle/tycoon mobile game: grow a kitchen-table phone repair stall into a chain of repair shops.
Built first for a small group of friends (played from a link as a PWA), with a possible store release later.

Read these before writing code:
- `docs/design.md` — the full game design (vision, loop, mechanics, progression, meta, look and feel, v1 scope)
- `docs/economy.md` — formulas, pacing targets and how balance is checked
- `docs/art-style.md` — palette and visual rules
- `docs/roadmap.md` — the build milestones, in order, with acceptance criteria
- `src/data/economy.json` — the single source of truth for every number in the game

## Design pillars (never break these)

1. **Cozy, never stressful.** No fail states, no penalties, no timers that punish, no angry customers. Wrong taps do nothing bad.
2. **Satisfying hands-on repairs.** The tap-to-repair close-up is the signature feature. It must feel tactile: sound, motion, small particle pops.
3. **Always something to look forward to.** The next goal is always visible on screen.
4. **Respect the player's time.** Generous offline earnings, short sessions are worthwhile, no daily-login pressure.
5. **Charming tech nostalgia.** Light humor in item text; devices span eras.

## Tech stack

| Part | Choice |
| --- | --- |
| Build | Vite + TypeScript (strict mode) |
| Menus, upgrades, panels | Plain HTML/CSS (no UI framework unless clearly needed) |
| Shop scene and repair close-up | PixiJS v8 |
| Tests | Vitest |
| Saving | localStorage (versioned JSON) + export/import save code (base64) |
| Offline earnings | `lastSavedAt` timestamp, computed on load, capped by `offlineCapHours` |
| Distribution v1 | PWA (manifest + service worker via `vite-plugin-pwa`), portrait, one-thumb play |
| Later | Capacitor wrapper for Android/iOS stores |

## Architecture rules

- **Game logic is pure TypeScript with no DOM or Pixi imports** (`src/core/`). It takes state + time delta and returns new state. This makes it testable and lets offline earnings reuse the same tick code.
- **Rendering is separate** (`src/render/` for Pixi, `src/ui/` for HTML panels). Rendering reads state; it never owns it.
- **All balance numbers come from `src/data/economy.json`.** Never hard-code a cost, payout, time or multiplier in logic or UI.
- Large numbers: use plain `number` while values stay below ~1e15; add a big-number formatter (`1.2K`, `3.4M`, `5.6B`, `7.8T`, then `aa`, `ab`…) in `src/core/format.ts`. Switch to `break_eternity.js` only if a later milestone needs it.
- Fixed tick in logic (e.g. 10 ticks/s); rendering interpolates at display frame rate.
- Save on: every 10 seconds, `visibilitychange` to hidden, and `pagehide`. Include a `saveVersion` and migrate old saves.
- No network calls, no analytics, no accounts in v1. Nothing leaves the device.

## Suggested folder layout

```
src/
  core/        state.ts, tick.ts, economy.ts, offline.ts, prestige.ts, save.ts, format.ts
  data/        economy.json, devices.ts (names, flavor text, repair steps)
  render/      shop scene, repair close-up, particles (PixiJS)
  ui/          HUD, upgrade panel, welcome-back modal, settings (HTML/CSS)
  audio/       small sound manager (Web Audio)
  main.ts
tests/         vitest specs for core/
public/        icons, manifest assets
```

## Working agreements

- Work milestone by milestone from `docs/roadmap.md`. Finish and verify one before starting the next.
- Write Vitest tests for everything in `src/core/` (costs, income, offline, prestige, save migration).
- Keep a short `CHANGELOG.md` entry per milestone.
- Mobile first: test at 390×844 portrait. Touch targets at least 44×44 px.
- Placeholder art is fine early: simple rounded shapes in the palette from `docs/art-style.md`. Never block progress on art.
- When a design question is not answered in `docs/`, pick the option that best fits the pillars, note it in `docs/decisions.md`, and continue.
- Never commit secrets or personal data.
