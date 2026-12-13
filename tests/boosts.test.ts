import { describe, expect, it } from 'vitest';
import { boostBlock, buyBoost, warpCoins } from '../src/core/boosts';
import { economy, getBoostItem } from '../src/core/config';
import { boostMultiplier, manualRepairPayout, totalIncomePerSecond } from '../src/core/economy';
import { Game, type GameEvent } from '../src/core/game';
import { applyOffline, computeOffline } from '../src/core/offline';
import { earningsForReputation, sellToChain } from '../src/core/prestige';
import { parseSave, serializeSave } from '../src/core/save';
import { createInitialState, type GameState } from '../src/core/state';
import { tick } from '../src/core/tick';

const M = economy.boosts.incomeMultiplier;
const income = (id: string) => {
  const b = getBoostItem(id);
  if (b.kind !== 'income') throw new Error('not an income boost');
  return b;
};
const warp = (id: string) => {
  const b = getBoostItem(id);
  if (b.kind !== 'warp') throw new Error('not a warp');
  return b;
};
const small = economy.boosts.items.find((b) => b.kind === 'income')!.id;
const warpId = economy.boosts.items.find((b) => b.kind === 'warp')!.id;

function shop(screws = 100): GameState {
  const s = createInitialState();
  s.devices['smartphone'] = { unlocked: true, technicians: 20 };
  s.devices['tablet'] = { unlocked: true, technicians: 5 };
  s.managers['kitchen-table'] = true;
  s.goldenScrews = screws;
  return s;
}

describe('the income boost', () => {
  it('multiplies technician income and hand repairs while it runs', () => {
    const s = shop();
    const boosted = { ...s, incomeBoostSeconds: 60 };
    expect(boostMultiplier(boosted)).toBe(M);
    expect(totalIncomePerSecond(boosted)).toBeCloseTo(totalIncomePerSecond(s) * M, 6);
    expect(manualRepairPayout(boosted, 'smartphone')).toBeCloseTo(manualRepairPayout(s, 'smartphone') * M, 6);
  });

  it('runs out exactly part-way through a tick', () => {
    const s = shop();
    const rate = totalIncomePerSecond(s);
    const after = tick({ ...s, incomeBoostSeconds: 10 }, 30);
    expect(after.incomeBoostSeconds).toBe(0);
    expect(after.coins).toBeCloseTo(rate * (10 * M + 20), 4);
    // Repair speed is not boosted: same repairs as without.
    expect(after.deviceRepairs['smartphone']).toBeCloseTo(tick(s, 30).deviceRepairs['smartphone']!, 6);
  });

  it('pauses while the game is closed: offline earnings ignore it and it keeps its time', () => {
    const s = { ...shop(), incomeBoostSeconds: 600 };
    const r = computeOffline(s, 0, 3_600_000);
    expect(r.earned).toBeCloseTo(computeOffline({ ...s, incomeBoostSeconds: 0 }, 0, 3_600_000).earned, 4);
    expect(applyOffline(s, r).incomeBoostSeconds).toBe(600);
  });

  it('costs golden screws, adds time, and stacks up to the maximum', () => {
    const b = income(small);
    let s = shop(1000);
    s = buyBoost(s, b.id);
    expect(s.goldenScrews).toBe(1000 - b.cost);
    expect(s.incomeBoostSeconds).toBe(b.minutes * 60);
    const max = economy.boosts.maxActiveHours * 3600;
    while (boostBlock(s, b) === null) s = buyBoost(s, b.id);
    expect(boostBlock(s, b)).toBe('full');
    expect(s.incomeBoostSeconds).toBeLessThanOrEqual(max);
    expect(s.incomeBoostSeconds + b.minutes * 60).toBeGreaterThan(max);
    expect(buyBoost(s, b.id)).toBe(s);
  });

  it('can’t be bought without enough screws', () => {
    const b = income(small);
    const s = shop(b.cost - 1);
    expect(boostBlock(s, b)).toBe('screws');
    expect(buyBoost(s, b.id)).toBe(s);
  });
});

describe('time warps', () => {
  it('pay hours of passive income at once (not boosted), counting as earnings', () => {
    const w = warp(warpId);
    const s = { ...shop(), incomeBoostSeconds: 100 };
    const expected = totalIncomePerSecond({ ...s, incomeBoostSeconds: 0 }) * w.hours * 3600;
    expect(warpCoins(s, w.hours)).toBeCloseTo(expected, 4);
    const after = buyBoost(s, w.id);
    expect(after.coins).toBeCloseTo(expected, 4);
    expect(after.lifetimeEarnings).toBeCloseTo(expected, 4);
    expect(after.totalEarnings).toBeCloseTo(expected, 4);
    expect(after.goldenScrews).toBe(100 - w.cost);
    expect(after.incomeBoostSeconds).toBe(100);
  });

  it('need some income to warp', () => {
    const s = { ...createInitialState(), goldenScrews: 100 };
    expect(boostBlock(s, warp(warpId))).toBe('no-income');
    expect(buyBoost(s, warpId)).toBe(s);
  });
});

describe('Game and boosts', () => {
  it('emits what a warp paid, and the boost survives selling', () => {
    const s = shop();
    s.totalEarnings = earningsForReputation(3);
    s.lifetimeEarnings = s.totalEarnings;
    const game = new Game(s);
    const events: GameEvent[] = [];
    game.on((e) => events.push(e));
    expect(game.buyBoost(warpId)).toBe(true);
    const e = events.find((x) => x.type === 'boost');
    expect(e).toMatchObject({ id: warpId });
    expect(e && e.type === 'boost' && e.coins).toBeGreaterThan(0);
    expect(game.buyBoost(small)).toBe(true);
    expect(sellToChain(game.state).incomeBoostSeconds).toBe(income(small).minutes * 60);
  });
});

describe('saving boosts', () => {
  it('round-trips the boost time, and migrates a v7 save with none', () => {
    const s = { ...shop(), incomeBoostSeconds: 1234.5 };
    expect(parseSave(serializeSave(s, 1000)).save.state.incomeBoostSeconds).toBe(1234.5);
    const v7 = createInitialState() as unknown as Record<string, unknown>;
    delete v7['incomeBoostSeconds'];
    const r = parseSave(JSON.stringify({ saveVersion: 7, lastSavedAt: 1, state: { ...v7, saveVersion: 7 } }));
    expect(r.migratedFrom).toBe(7);
    expect(r.save.state.incomeBoostSeconds).toBe(0);
  });

  it('never loads more boost time than the maximum', () => {
    const s = { ...shop(), incomeBoostSeconds: 1e9 };
    expect(parseSave(serializeSave(s, 1000)).save.state.incomeBoostSeconds).toBe(economy.boosts.maxActiveHours * 3600);
  });
});
