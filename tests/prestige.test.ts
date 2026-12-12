import { describe, expect, it } from 'vitest';
import { defaultSimOptions, prestigeCheck, simulate } from '../scripts/simulation';
import { earn } from '../src/core/actions';
import { economy } from '../src/core/config';
import { manualRepairPayout, totalIncomePerSecond } from '../src/core/economy';
import { Game, type GameEvent } from '../src/core/game';
import {
  canSell,
  earningsForReputation,
  earningsToNextPoint,
  pendingReputation,
  reputationFor,
  sellToChain,
  suggestedGain,
} from '../src/core/prestige';
import { parseSave, serializeSave } from '../src/core/save';
import { createInitialState, type GameState } from '../src/core/state';

const { divisor, incomeBonusPerPoint, minimumReputationToOffer, firstSuggestedReputation, laterSuggestedGain } = economy.prestige;

/** A run that has earned `total` coins and built a shop. */
function grownShop(total: number): GameState {
  let s = earn(createInitialState(), total);
  s = {
    ...s,
    devices: { ...s.devices, smartphone: { unlocked: true, technicians: 40 }, tablet: { unlocked: true, technicians: 12 } },
    locations: { ...s.locations, storefront: { unlocked: true } },
    tools: { ...s.tools, 'electric-screwdriver': true },
    managers: { ...s.managers, 'kitchen-table': true },
    currentLocation: 'storefront',
    parts: { ...s.parts, screw: 7, 'vintage-chip': 1 },
    gadgets: { ...s.gadgets, 'custom-charger': true },
    salvageProgress: { ...s.salvageProgress, smartphone: 3.5 },
  };
  return s;
}

describe('reputation formula', () => {
  it('is floor(sqrt(all-time earnings / divisor))', () => {
    expect(reputationFor(0)).toBe(0);
    expect(reputationFor(divisor - 1)).toBe(0);
    expect(reputationFor(divisor)).toBe(1);
    expect(reputationFor(divisor * 9.99)).toBe(3);
    expect(reputationFor(divisor * 100)).toBe(10);
    expect(earningsForReputation(10)).toBe(divisor * 100);
  });

  it('counts every run: earnings keep adding to the total across sales', () => {
    const s = earn(createInitialState(), 123);
    expect(s.lifetimeEarnings).toBe(123);
    expect(s.totalEarnings).toBe(123);
  });

  it('says how much more to earn for the next point', () => {
    const s = grownShop(earningsForReputation(4) + 10);
    expect(earningsToNextPoint(s)).toBe(earningsForReputation(5) - s.totalEarnings);
  });
});

describe('selling to a chain', () => {
  it('needs at least minimumReputationToOffer; before that nothing happens', () => {
    const s = grownShop(earningsForReputation(minimumReputationToOffer) - 1);
    expect(canSell(s)).toBe(false);
    expect(sellToChain(s)).toBe(s);
  });

  it('starts over at the kitchen table, keeping reputation, earnings, gadgets and parts', () => {
    const s = grownShop(earningsForReputation(12) + 5);
    const sold = sellToChain(s);
    const fresh = createInitialState();
    expect(sold.reputation).toBe(12);
    expect(sold.totalEarnings).toBe(s.totalEarnings);
    expect(sold.timesSold).toBe(1);
    expect(sold.parts).toEqual(s.parts);
    expect(sold.gadgets).toEqual(s.gadgets);
    // Reset.
    expect(sold.coins).toBe(0);
    expect(sold.lifetimeEarnings).toBe(0);
    expect(sold.playTimeSeconds).toBe(0);
    expect(sold.devices).toEqual(fresh.devices);
    expect(sold.locations).toEqual(fresh.locations);
    expect(sold.tools).toEqual(fresh.tools);
    expect(sold.managers).toEqual(fresh.managers);
    expect(sold.salvageProgress).toEqual(fresh.salvageProgress);
    expect(sold.currentLocation).toBe(fresh.currentLocation);
  });

  it('can’t be farmed: selling again right away gives nothing', () => {
    const sold = sellToChain(grownShop(earningsForReputation(12)));
    expect(pendingReputation(sold)).toBe(0);
    expect(sellToChain(sold)).toBe(sold);
    // Only new earnings bring new points.
    const later = earn(sold, earningsForReputation(13) - sold.totalEarnings);
    expect(pendingReputation(later)).toBe(1);
  });

  it('the reputation bonus applies to technicians and hand repairs in the new run', () => {
    const sold = sellToChain(grownShop(earningsForReputation(25)));
    const withTechs = { ...sold, devices: { ...sold.devices, smartphone: { unlocked: true, technicians: 1 } } };
    const plain = { ...withTechs, reputation: 0, gadgets: createInitialState().gadgets };
    const plainGadgets = { ...withTechs, reputation: 0 };
    const bonus = 1 + 25 * incomeBonusPerPoint;
    expect(totalIncomePerSecond(plainGadgets)).toBeGreaterThan(totalIncomePerSecond(plain)); // the kept charger still works
    expect(totalIncomePerSecond(withTechs)).toBeCloseTo(totalIncomePerSecond(plainGadgets) * bonus, 9);
    expect(manualRepairPayout(withTechs, 'smartphone')).toBeCloseTo(manualRepairPayout(plainGadgets, 'smartphone') * bonus, 9);
  });

  it('suggests the first sale at firstSuggestedReputation, later ones at laterSuggestedGain × what you have', () => {
    expect(suggestedGain(createInitialState())).toBe(firstSuggestedReputation);
    const s = { ...createInitialState(), reputation: 40 };
    expect(suggestedGain(s)).toBe(Math.max(minimumReputationToOffer, Math.ceil(40 * laterSuggestedGain)));
  });
});

describe('Game.sell', () => {
  it('resets the run, emits sold, and only works when a sale is possible', () => {
    const g = new Game(grownShop(earningsForReputation(9)));
    const events: GameEvent[] = [];
    g.on((e) => events.push(e));
    g.tapBench('smartphone');
    expect(g.sell()).toBe(true);
    expect(events).toContainEqual({ type: 'sold', gained: 9, reputation: 9 });
    expect(g.boost).toBeNull();
    expect(g.session).toBeNull();
    expect(g.state.currentLocation).toBe(createInitialState().currentLocation);
    expect(g.sell()).toBe(false);
  });
});

describe('save v5', () => {
  it('migrates a v4 save: all-time earnings start at this run’s earnings', () => {
    const s = grownShop(5e9);
    const { totalEarnings: _t, timesSold: _n, ...v4 } = { ...s, saveVersion: 4 };
    void [_t, _n];
    const { save, migratedFrom } = parseSave(JSON.stringify({ saveVersion: 4, lastSavedAt: 1, state: v4 }));
    expect(migratedFrom).toBe(4);
    expect(save.state.totalEarnings).toBe(s.lifetimeEarnings);
    expect(save.state.timesSold).toBe(0);
  });

  it('round-trips a sold shop', () => {
    const sold = earn(sellToChain(grownShop(earningsForReputation(30))), 1234);
    expect(parseSave(serializeSave(sold, 1)).save.state).toEqual(sold);
  });
});

describe('prestige pacing (simulation)', () => {
  it('the game first suggests selling within firstPrestigeDays', () => {
    const [lo, hi] = economy.pacingTargets.firstPrestigeDays;
    const r = simulate(defaultSimOptions({ player: 'goal', maxSeconds: (hi + 0.5) * 86400, checkpoints: [] }));
    const at = r.firsts['sale-suggested']! / 86400;
    expect(at).toBeGreaterThanOrEqual(lo);
    expect(at).toBeLessThanOrEqual(hi);
  });

  it('selling at ~2 days: the second run reaches the first run’s peak in about half the time', () => {
    const [lo, hi] = economy.pacingTargets.firstPrestigeDays;
    const r = prestigeCheck(((lo + hi) / 2) * 86400);
    expect(r.ratio).toBeDefined();
    expect(Math.abs(r.ratio! - economy.pacingTargets.laterRunSpeedup)).toBeLessThan(0.1);
  });

  it('each run is faster: run 2 reaches its own suggested sale sooner than run 1 did', () => {
    const [lo, hi] = economy.pacingTargets.firstPrestigeDays;
    const saleAt = ((lo + hi) / 2) * 86400;
    expect(prestigeCheck(saleAt).run2SuggestedSaleSeconds!).toBeLessThan(saleAt);
  });
});
