# Repair Shop Tycoon — Claude Code starter kit

A relaxing idle game about growing a kitchen-table phone repair stall into a chain of repair shops. Web app (Vite + TypeScript + PixiJS), played as a PWA.

## What's in here

| File | What it is |
| --- | --- |
| `CLAUDE.md` | Instructions Claude Code reads automatically: pillars, stack, architecture rules |
| `docs/design.md` | Full game design document |
| `docs/economy.md` | Formulas, offline earnings, prestige, pacing, balance check |
| `docs/art-style.md` | Flat pastel style rules and palette |
| `docs/roadmap.md` | Milestones M1 to M9 with acceptance criteria |
| `docs/decisions.md` | Log for design decisions made while building |
| `src/data/economy.json` | Every balance number in the game |

## How to start

1. Unzip this folder, `cd` into it, run `git init`.
2. Start Claude Code in the folder: `claude`
3. Paste this as the first prompt:

```
Read CLAUDE.md and everything in docs/. Then build milestone M1 from docs/roadmap.md.
Before writing code, give me a short plan for M1 and wait for my OK.
When M1's acceptance criteria pass, stop and tell me how to run it.
```

4. After each milestone, test it yourself (ideally on your phone via `npm run dev -- --host`), then ask for the next one:

```
M1 looks good. Build M2 from docs/roadmap.md. Same approach: plan first, then build, then stop.
```

## Tips

- Go milestone by milestone. M3 (the manual repair) is the one to get right; spend time there until it feels good.
- When you tweak balance, edit `src/data/economy.json` and run the simulation from M2.
- If Claude Code makes a design call that isn't in the docs, it logs it in `docs/decisions.md`. Review that file now and then.
