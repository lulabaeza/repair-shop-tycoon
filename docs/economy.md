# Economy

All values live in `src/data/economy.json`. They mirror the "Repair Shop Tycoon economy model" Claude Sheet. If you change a number, change it in the JSON and note why in `docs/decisions.md`.

## Formulas

Cost of the n-th purchase of a technician (n starts at 1):

```
cost(n) = technicianBaseCost * costGrowthPerPurchase^(n - 1)
```

Cost of buying k more when you already own n (for "buy x10" / "buy max"):

```
bulkCost(n, k) = base * g^n * (g^k - 1) / (g - 1)
```

Income per second for one device type:

```
income/s = (payout / repairTimeSeconds) * technicians * speedMultiplier * (1 + reputation * incomeBonusPerPoint)
```

- `speedMultiplier` doubles at each milestone (owning 10, 25, 50, 100 technicians of that device), times any tool or crafted-gadget bonuses (and the manager perk at that location).
- Manual tapping on a technician's bench: `manualTapBoostMultiplier` (2x) while tapping.

## Offline earnings

```
offlineSeconds = min(now - lastSavedAt, offlineCapHours * 3600)
earned = sum over locations with a manager of (location income/s * offlineSeconds * offlineEfficiency)
```

- `offlineEfficiency` is 1.0 (no penalty: relaxing pillar).
- Cap starts at 8 hours, upgradeable to 24.
- Show a "While you were away" modal: time away, repairs done, coins earned.
- Guard against clock changes: if `now < lastSavedAt`, earn nothing and reset the timestamp.

## Prestige: sell to a chain

```
reputation = floor(sqrt(totalEarnings / 2,000,000,000))    totalEarnings = coins earned across ALL runs
a sale adds reputation(totalEarnings) - reputation owned   (so selling twice in a row gives nothing)
income bonus = reputation * 2%                             (technicians and hand repairs)
```

Changed in M8: the divisor was 1,000,000, which gave about 2,150 reputation (+4,300% income) after two days. See `docs/decisions.md`.

| All-time earnings | Reputation | Income bonus | Goal-follower reaches it |
| --- | --- | --- | --- |
| 2B | 1 | 2% | ~2.5 h |
| 128B | 8 | 16% | 6 h |
| 1.29T | 25 | 50% | 1 day |
| 5T | 50 | 100% | ~2 days (first sale suggested) |
| 8.6T | 65 | 130% | 3 days |

Selling keeps reputation, all-time earnings, gadgets and parts. It resets coins, locations, devices, technicians, managers, tools and bench salvage progress.

**When the game suggests selling** (goal card, after every device, location, tool and manager is bought): the first sale at `firstSuggestedReputation` (50) and later sales when the new points reach `laterSuggestedGain` (0.5) × the reputation already owned. Selling is possible from `minimumReputationToOffer` (1) and is never forced.

Measured with `npm run simulate -- --prestige` (goal-follower). Run 1 sells at the time shown; run 2 then has to earn as much as run 1 did:

| Sale at | Reputation | Run 2 reaches run 1's peak | Ratio | Run 2's own suggested sale |
| --- | --- | --- | --- | --- |
| 1 day | 25 | 15h 40m | 0.65 | 18h 10m |
| 2 days | 48 | 1 day 0h | 0.51 | 1 day 3h |
| 3 days | 65 | 1 day 7h | 0.43 | 1 day 12h |

## Achievements (M9)

```
income multiplier = 1 + sum of the bonuses of achievements earned   (technicians and hand repairs)
```

13 achievements in `economy.json`, +25% in total. Kept forever, also when selling. Hand repairs, sales and total earnings count across all runs; technicians, locations, devices and gadgets are checked in the current run. With them, the goal-follower is first suggested to sell at 1 day 22h (was 2 days 2h) and run 2 reaches run 1's two-day peak in 0.47× the time (was 0.51×).

## Pacing (from the sheet)

Assumes 10 technicians on the newest device and ignores income from older devices, so real play is somewhat faster. Treat these as an upper bound.

| Device | Unlock cost | Income/s with 10 technicians | Unlocks at (minutes played) |
| --- | --- | --- | --- |
| Smartphone | 0 | 16.7 | 0 |
| Tablet | 3,000 | 88.9 | 3.0 |
| Flip phone | 50,000 | 518.5 | 12.4 |
| Laptop | 750,000 | 3,000 | 36.5 |
| Game console | 7,500,000 | 16,666.7 | 78.1 |

The unlock costs in this table are the original sheet values; M6 raised them ×8 (see `docs/decisions.md`). The "unlocks at" column is still the pacing reference, and the goal-follower simulation now matches it closely.

Targets: first upgrade within 30 s, first technician within 3 min, storefront in 30 to 45 min, mall kiosk in 90 to 150 min (added in M6), first prestige worth it after about 2 days (1.75 to 2.25, changed in M8), each later run reaches the previous peak in about half the time. Targets are measured with the **goal-follower** simulation (below).

## Balance check (build this in milestone 2)

Write `scripts/simulate.ts`: a headless simulation that plays the game with a simple greedy strategy (always buy the cheapest upgrade with the best income-per-cost) and prints when each device, location and the first prestige unlock. Run it after every balance change and compare against the targets above.

Player styles (`npm run simulate -- --goal | --idle | --no-boost`, default active):
- **goal** (reference since M6): follows the next-goal card, buys the goal when it can, and meanwhile only buys what gets it there sooner. Closest to a real player.
- **active / no-boost / idle**: greedy (time to afford + payback). Useful as stress checks; they come out about 3× slower than the goal-follower because they put off unlocks.

## Placeholders still to tune

- Device and location unlock costs (×8 in M6; storefront 12M, mall kiosk 200M, Desktop PC 800M). Confirm in real play.
- Manager costs and the +10% manager perk
- Tool upgrades and crafted-gadget bonuses (gadgets ×1.5 per device, ×1.1 shop-wide since M7)
- Salvage rates (M7: hand repair 30% common / 2% rare; each staffed bench one part per 4 min) and gadget recipes

## Salvage and crafting (M7)

```
hand repair:  common part with handDropChance, rare part with rareDropChance (independent rolls)
bench:        one common part every benchSalvageSeconds per staffed bench, cycling the device's salvage list
income/s:     … × gadgetMultiplier(device)   (product of owned gadgets for that device and shop-wide ones)
```

Bench salvage also runs offline for managed locations (same capped seconds as offline earnings).

## Golden screws, orders and run milestones (M10)

Golden screws are earned, never bought, and spent on boosts (below).

```
order target   repair-device:  max(minCount, nice(technician repairs/s of that device × minutes × 60))
               hand-repairs:   handRepairs (fixed per size)
               earn:           nice(income/s × minutes × 60)
progress       all-time counter now − counter when the order arrived
               (deviceRepairs counts hand and technician repairs, offline too for managed locations)
run milestone  coins earned this run ≥ earnings → reward, once per run; fastest play time kept
welcome gift   away ≥ welcomeGiftMinAwayHours → welcomeGiftScrews (no streak)
```

`nice()` rounds up to two significant digits (41.2 → 42, 1,234 → 1,300). The first order of a save is always the smallest size. Kinds are picked by `orders.kindWeights` among those that make sense right now: device orders need a device with technicians, earn orders need income, so a brand-new shop starts with one fix-by-hand order and the board fills as the shop grows. Selling pays finished orders and starts a fresh board.

| Size | Weight | Minutes of current speed | Min repairs | By hand | Reward |
| --- | --- | --- | --- | --- | --- |
| small | 0.45 | 20 | 5 | 3 | 1 |
| medium | 0.35 | 60 | 10 | 6 | 2 |
| large | 0.2 | 180 | 20 | 12 | 4 |

(Lengthened in M11 from 5 / 15 / 45 minutes: see the boosts section.)

Run milestones: 1M (+1), 100M (+2), 10B (+3), 1T (+5) coins in one run. Saves from before M10 get the screws for milestones already passed, with no record time (unknown).

## Boosts (M11)

```
income boost   all income (technicians and hand repairs) × incomeMultiplier (5) for `minutes` of play
               the timer only runs while the game is open; offline earnings ignore it
               buying more adds time, up to maxActiveHours (4) in total
time warp      coins = passive income/s (without the boost) × hours × 3600, paid at once
```

| Item | Gives | Cost | Hours of income per screw |
| --- | --- | --- | --- |
| ×5 income, 30 min | +2 h of income | 35 | 0.057 |
| ×5 income, 2 hours | +8 h of income | 120 | 0.067 |
| Time warp, 1 hour | 1 h | 10 | 0.1 |
| Time warp, 4 hours | 4 h | 35 | 0.114 |

**How it was tuned** (`npm run simulate -- --screws`): the simulation hands in orders as they finish, swaps away fix-by-hand orders while not repairing by hand, collects run milestones (no welcome-back gifts), and optionally spends every screw on the best-value warp or income boost.

| Nonstop player | Screws 1h | 4h | 1 day | 2 days | First sale suggested: never spending | all on warps | all on income boosts |
| --- | --- | --- | --- | --- | --- | --- | --- |
| goal-follower | 20 | 50 | 182 | 326 | 1d 22h | 1d 10h (17 warps) | 1d 11h (5 boosts) |
| idle | 19 | 37 | 151 | 291 | 3d 10h | 2d 04h | 2d 18h |

With M10's first numbers (orders of 5 / 15 / 45 minutes) a nonstop player earned ~20 screws an hour, and spending them on warps cut the first sale from 1d 22h to 8h 46m. Longer orders and the prices above make spending everything about 25% faster for a nonstop goal-follower (the target, chosen by the player), whether on warps or income boosts. Income boosts are priced higher per hour than warps because ×5 compounds: it lands while the shop is buying, and the purchases keep paying. Idle players gain more from warps (~37%), since warps pay passive income they'd otherwise wait for; players who check in a few times a day earn far fewer screws (orders still progress while away where a manager is on duty).

