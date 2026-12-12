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
reputation = floor(sqrt(lifetimeEarnings / 1,000,000))
income bonus = reputation * 2%
```

| Lifetime earnings | Reputation | Income bonus |
| --- | --- | --- |
| 1,000,000 | 1 | 2% |
| 10,000,000 | 3 | 6% |
| 100,000,000 | 10 | 20% |
| 1,000,000,000 | 31 | 62% |
| 10,000,000,000 | 100 | 200% |

Selling resets coins, locations, technicians, managers and tools. It keeps reputation, achievements and crafted decorations.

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

Targets: first upgrade within 30 s, first technician within 3 min, storefront in 30 to 45 min, mall kiosk in 90 to 150 min (added in M6), first prestige worth it after 2 to 3 days, each later run reaches the previous peak in about half the time. Targets are measured with the **goal-follower** simulation (below).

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
