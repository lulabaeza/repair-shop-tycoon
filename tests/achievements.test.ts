import { describe, expect, it } from 'vitest';
import { completeManualRepair, earn } from '../src/core/actions';
import {
  achievementMultiplier,
  achievementProgress,
  claimAchievements,
  getAchievement,
  isAchievementMet,
} from '../src/core/achievements';
import { economy } from '../src/core/config';
import { deviceIncomePerSecond, manualRepairPayout } from '../src/core/economy';
import { Game, type GameEvent } from '../src/core/game';
import { earningsForReputation, sellToChain } from '../src/core/prestige';
import { parseSave, serializeSave } from '../src/core/save';
import { createInitialState, type GameState } from '../src/core/state';

const bonusOf = (id: string) => getAchievement(id).bonus;

function withTechs(n: number): GameState {
  const s = createInitialState();
  return { ...s, devices: { ...s.devices, smartphone: { unlocked: true, technicians: n } } };
}

describe('achievement conditions', () => {
  it('counts hand repairs, and only hand repairs', () => {
    let s = withTechs(1);
    expect(isAchievementMet(s, getAchievement('first-fix'))).toBe(false);
    s = completeManualRepair(s, 'smartphone');
    expect(s.handRepairs).toBe(1);
    expect(isAchievementMet(s, getAchievement('first-fix'))).toBe(true);
    expect(achievementProgress(s, getAchievement('steady-hands'))).toEqual({ have: 1, need: 100 });
  });

  it('a repair on a locked device does nothing at all', () => {
    const s = createInitialState();
    expect(completeManualRepair(s, 'laptop')).toBe(s);
  });

  it('checks technicians across devices, locations, all devices, gadgets, sales and total earnings', () => {
    let s = withTechs(60);
    s = { ...s, devices: { ...s.devices, tablet: { unlocked: true, technicians: 40 } } };
    expect(isAchievementMet(s, getAchievement('full-house'))).toBe(true);
    expect(isAchievementMet(s, getAchievement('open-for-business'))).toBe(false);
    s = { ...s, locations: { ...s.locations, storefront: { unlocked: true } } };
    expect(isAchievementMet(s, getAchievement('open-for-business'))).toBe(true);
    const all = Object.fromEntries(economy.devices.map((d) => [d.id, { unlocked: true, technicians: 0 }]));
    expect(isAchievementMet({ ...s, devices: all }, getAchievement('museum-of-tech'))).toBe(true);
    expect(isAchievementMet({ ...s, gadgets: { ...s.gadgets, 'power-bank': true } }, getAchievement('tinkerer'))).toBe(true);
    expect(isAchievementMet({ ...s, timesSold: 1 }, getAchievement('sold-out'))).toBe(true);
    expect(isAchievementMet(earn(s, 1e9), getAchievement('pocket-change'))).toBe(true);
  });
});

describe('claiming', () => {
  it('returns the same state when nothing new is earned', () => {
    const s = createInitialState();
    const r = claimAchievements(s);
    expect(r.state).toBe(s);
    expect(r.earned).toEqual([]);
  });

  it('awards once; later checks don’t award it again', () => {
    const s = completeManualRepair(withTechs(1), 'smartphone');
    const first = claimAchievements(s);
    expect(first.earned).toEqual(['first-fix']);
    expect(claimAchievements(first.state).earned).toEqual([]);
  });

  it('the bonus adds up and raises technician income and hand repairs', () => {
    const s = withTechs(5);
    const earned = { ...s, achievements: { ...s.achievements, 'first-fix': true, 'sold-out': true } };
    const m = 1 + bonusOf('first-fix') + bonusOf('sold-out');
    expect(achievementMultiplier(earned)).toBeCloseTo(m, 12);
    expect(deviceIncomePerSecond(earned, 'smartphone')).toBeCloseTo(deviceIncomePerSecond(s, 'smartphone') * m, 9);
    expect(manualRepairPayout(earned, 'smartphone')).toBeCloseTo(manualRepairPayout(s, 'smartphone') * m, 9);
  });

  it('achievements and the hand-repair count survive selling to a chain', () => {
    let s = earn(withTechs(5), earningsForReputation(3));
    s = { ...s, handRepairs: 42, achievements: { ...s.achievements, 'first-fix': true } };
    const sold = sellToChain(s);
    expect(sold.handRepairs).toBe(42);
    expect(sold.achievements['first-fix']).toBe(true);
  });

  it('every achievement can be reached: none asks for more gadgets than exist', () => {
    for (const a of economy.achievements) {
      if (a.condition.kind === 'gadgets') expect(a.condition.count).toBeLessThanOrEqual(economy.gadgets.length);
    }
  });
});

describe('Game', () => {
  it('awards what an old save already deserves quietly, and announces new ones', () => {
    const s = { ...withTechs(1), locations: { ...createInitialState().locations, storefront: { unlocked: true } } };
    const g = new Game(s, economy, () => 0.99);
    expect(g.state.achievements['open-for-business']).toBe(true);
    const events: GameEvent[] = [];
    g.on((e) => events.push(e));
    g.flow = { ...g.flow, phase: 'waiting', deviceId: 'smartphone' } as typeof g.flow;
    const session = g.beginRepair()!;
    for (const step of session.steps) for (const target of step.targets) g.tap(target);
    expect(events).toContainEqual({ type: 'achievement', id: 'first-fix' });
    expect(g.state.achievements['first-fix']).toBe(true);
  });
});

describe('save v6', () => {
  it('migrates a v5 save: no hand repairs counted yet, no achievements stored', () => {
    const s = withTechs(3);
    const { handRepairs: _h, achievements: _a, ...v5 } = { ...s, saveVersion: 5 };
    void [_h, _a];
    const { save, migratedFrom } = parseSave(JSON.stringify({ saveVersion: 5, lastSavedAt: 1, state: v5 }));
    expect(migratedFrom).toBe(5);
    expect(save.state.handRepairs).toBe(0);
    expect(Object.values(save.state.achievements).every((x) => x === false)).toBe(true);
  });

  it('round-trips achievements', () => {
    const s = { ...withTechs(3), handRepairs: 7, achievements: { ...createInitialState().achievements, tinkerer: true } };
    expect(parseSave(serializeSave(s, 1)).save.state).toEqual(s);
  });
});
