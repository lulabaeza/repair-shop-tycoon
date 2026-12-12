# Build notes

Practical rules for anyone (human or model) building the next milestone. Read with `CLAUDE.md`
and `docs/decisions.md`. Keep this file short; add a rule when a mistake was made twice.

## Rules of this codebase

- **Numbers live in `src/data/economy.json`**, parsed and validated by `src/core/config.ts`. A new
  number means a new JSON field plus a parser check plus a test in `tests/config.test.ts`.
  Tests read numbers from `economy`, never hard-code them (balance changes must not break tests).
- **`src/core/` is pure**: no DOM, no Pixi, no `Date.now()`, no `localStorage`. Time and storage are
  passed in (see `core/offline.ts`, `core/save.ts`). Browser glue lives in `src/platform/`.
- **Actions return the same state object when nothing happens** (can't afford, locked). Callers use
  `next === state` to detect that. Never throw on a wrong action; never take anything away.
- **Rendering never owns state.** `src/render/` and `src/ui/` read `game.state` / `game.flow` and call
  `Game` methods. `Game` (`core/game.ts`) emits events: `paid`, `bought`, `offline`.
- **Save shape changes**: bump `SAVE_VERSION` in `core/state.ts`, add a migration in `MIGRATIONS`
  in `core/save.ts`, extend `normalizeState`, and add a migration test in `tests/save.test.ts`.
- **Purchases from the UI only spend coins already shown** (`hud.displayedCoins`): coins still flying
  to the counter aren't spendable. Use `UpgradePanel.buy(cost, action, sound)`.
- **Cozy pillar**: no fail states, no penalties, wrong taps give a soft `tock` and nothing else.
  Unaffordable buttons are faded (`.cant`), inert ones (`.inert`) do nothing.
- **Content** (hints, customer lines, colours, blurbs, step kinds) lives in `src/data/devices.ts`.
  Each repair step has a `kind`; the close-up animates by kind. Art per device is one builder in
  `src/render/deviceArt.ts` (targets, halo shapes, `aside` pose, `glow`, `face`).
- Log every design call not covered by `docs/` in `docs/decisions.md`; one `CHANGELOG.md` entry per
  milestone. Run `npm test`, `npm run e2e`, `npm run build` and `npm run simulate -- --goal` before
  calling it done.

## Pixi v8 pitfalls (each cost us a bug)

- `Graphics.arc` continues from the last point: call `moveTo(start)` first or you get a stray line.
- A tween whose target was destroyed throws every frame. Guard `if (obj.destroyed) return` in
  `update` callbacks that touch sprites which can be rebuilt (stations, layout on resize). The
  `Tweener` drops a throwing tween, but the animation is lost.
- Rebuilding on resize: cancel the owner's tweens first (`tweener.cancelAll(this)`), and use a
  generation counter (`gen`) so finished promises from old tweens don't act on new sprites.
- Finished tap targets should get `eventMode = 'none'` so they don't block taps underneath.
- Text needs the Nunito font loaded before it's measured (done in `main.ts`).

## Browser tests (Playwright)

- `npm run e2e` runs `tests/e2e/*.spec.ts` in headless Chromium as a 390×844 touch phone, with a fresh
  profile per test (your own save is never touched). Reuses the dev server on :5173, else starts one.
  `npm run e2e:ui` opens Playwright's UI to watch and step through them.
- Every test fails on a console error or page exception (the `errors` fixture in `tests/e2e/helpers.ts`).
  That's how the "Tween dropped" bug in the table pop-in was found.
- Seed a save with `seedSave(page, state, savedAgoMs, version)` before `openGame`. Drive repairs with
  `startHandRepair` / `finishHandRepair` (they use `__game`, `__closeup`, `__shop`). Force salvage
  rolls with `__game.random = () => 0`.
- Locally it renders with the GPU (D3D11 flags in `playwright.config.ts`): ~60 fps. In software
  (`CI` or `E2E_SOFTWARE=1`) the close-up runs ~18 fps and the suite takes about twice as long.
- HUD text updates on the next frame: use `expect.poll` / web-first assertions, not a one-off read.
- On failure, a screenshot and trace land in `test-results/` (`npx playwright show-trace …`).

## Verifying in the browser by hand

- Prefer a Playwright test for anything worth checking twice. The Chrome extension is for looking
  around together with the user.
- Mobile size is 390×844. The dev server runs on `http://localhost:5173` (the user often runs it
  themselves with `--host`; reuse it instead of starting another).
- **Harness**: open a plain same-origin page such as `http://localhost:5173/CHANGELOG.md`, clear its
  body, and add an `<iframe src="/" style="width:390px;height:844px">`. Don't use the game page itself
  as the harness: that copy of the game autosaves over the test save.
- In dev, `window.__game` and `window.__closeup` exist inside the iframe. Drive taps with synthetic
  `PointerEvent`s on the canvas (`pointerdown` + `pointerup` at canvas-relative coordinates).
  `__closeup.def.targets[id].display.getGlobalPosition()` gives a target's position.
- Removing the iframe is a real "close" (`pagehide` saves). To test time away, close, edit
  `lastSavedAt` in `localStorage['repair-shop-tycoon.save']`, reopen.
- Clean up afterwards: remove `repair-shop-tycoon.save` and `repair-shop-tycoon.save-unreadable`
  from localStorage so the user's game starts fresh.
- `?debug` shows a panel with fast-forward (+1 min / +10 min / +1 h) and "Away" buttons.

## Status

M9 done: installable offline app, music, settings, achievements. Live at
https://lulabaeza.github.io/repair-shop-tycoon/ (GitHub Pages; every push to `master` runs the unit
tests, builds and publishes). Still to confirm by people: installing on a real Android and iPhone,
and how the music sounds.

- The `github-pages` environment only lets `master` deploy (it was created while another branch was
  the default; fixed in the repo's environment settings).

- `npm run e2e` also builds the game and runs `tests/e2e/pwa.spec.ts` against `vite preview` on :4173
  (project "installed-app"): the service worker only exists in a production build.
- Achievements are `src/core/achievements.ts`; `Game` awards them after every change and emits
  `achievement`. A new number in an achievement goes in economy.json like any other.
- Device preferences (sound, music, number style) live in localStorage outside the save.
- Change the icon in `scripts/icons.ts`, then `npm run icons` and commit `public/`.

M8 (prestige: sell to a chain) done.

- Prestige rules are `src/core/prestige.ts`; the sheet is `src/ui/sell.ts`, the map card is at the bottom
  of `src/ui/map.ts`. `Game.sell()` emits `sold`; persistence saves on it and the shop scene rebuilds.
- Reputation counts `totalEarnings` (all runs), not `lifetimeEarnings` (this run only).
- `npm run simulate -- --prestige` checks the run-2 speed-up; `prestigeCheck()` in `scripts/simulation.ts`.

- Per-location backdrop art is in `src/render/locations.ts`; the map sheet is `src/ui/map.ts`.
- The scene reads the top safe-area inset (`safeTop`): place new wall decor at `f.top + …`.
- Workshop logic is `src/core/workshop.ts`, the sheet `src/ui/workshop.ts`, part/gadget text and colours
  `src/data/workshop.ts`. Randomness (hand drops) comes from `Game`'s injected `random`; in the browser
  `__game.random = () => 0` forces a find on the next hand repair.
- The bench that runs at 2x is `game.boostedDeviceId()` (player tap, else the robot). Use it, not `game.boost`.
- Long modal sheets: give children `flex-shrink: 0` (see `.workshop > *`) or text overlaps when it scrolls.
- Still to confirm by a person: storefront opens in 30–45 minutes of real play.
