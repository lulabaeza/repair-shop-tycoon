import { describe, expect, it } from 'vitest';
import { economy } from '../src/core/config';
import {
  bulkCost,
  canUnlockDevice,
  deviceIncomePerSecond,
  manualRepairPayout,
  maxAffordable,
  milestoneMultiplier,
  milestonesReached,
  nextCost,
  nextMilestone,
  reputationMultiplier,
  technicianCost,
  totalIncomePerSecond,
} from '../src/core/economy';
import { createInitialState, type GameState } from '../src/core/state';

const g = economy.global.costGrowthPerPurchase;

function withTechs(techs: Record<string, number>, base: GameState = createInitialState()): GameState {
  const devices = { ...base.devices };
  for (const [id, n] of Object.entries(techs)) devices[id] = { unlocked: true, technicians: n };
  return { ...base, devices };
}

describe('technician costs', () => {
  it('first purchase costs the base cost', () => {
    expect(nextCost(15, g, 0)).toBe(15);
    expect(technicianCost('smartphone', 0, 1)).toBe(15); // exact, not 14.999…
    expect(technicianCost('tablet', 0, 1)).toBe(300);
  });

  it('the n-th purchase costs base * g^(n-1)', () => {
    expect(nextCost(15, g, 1)).toBeCloseTo(15 * g, 10);
    expect(nextCost(15, g, 9)).toBeCloseTo(15 * g ** 9, 10);
  });

  it('bulk cost equals the sum of single purchases', () => {
    for (const owned of [0, 1, 7, 42]) {
      for (const k of [1, 10, 25]) {
        let sum = 0;
        for (let i = 0; i < k; i++) sum += nextCost(15, g, owned + i);
        expect(bulkCost(15, g, owned, k)).toBeCloseTo(sum, 6);
      }
    }
  });

  it('bulk cost of zero is free', () => {
    expect(bulkCost(15, g, 5, 0)).toBe(0);
  });

  it('max affordable is the largest k that fits', () => {
    expect(maxAffordable(15, g, 0, 0)).toBe(0);
    expect(maxAffordable(15, g, 0, 14.99)).toBe(0);
    expect(maxAffordable(15, g, 0, 15)).toBe(1);
    // Exactly the cost of 10 must buy 10, not 9 (float edge).
    const ten = bulkCost(15, g, 3, 10);
    expect(maxAffordable(15, g, 3, ten)).toBe(10);
    expect(maxAffordable(15, g, 3, ten - 0.001)).toBe(9);
    for (const coins of [100, 1234.5, 1e6, 3.3e9]) {
      const k = maxAffordable(15, g, 4, coins);
      expect(bulkCost(15, g, 4, k)).toBeLessThanOrEqual(coins);
      expect(bulkCost(15, g, 4, k + 1)).toBeGreaterThan(coins);
    }
  });
});

describe('milestones', () => {
  it('doubles speed at 10, 25, 50 and 100', () => {
    expect(milestoneMultiplier(0)).toBe(1);
    expect(milestoneMultiplier(9)).toBe(1);
    expect(milestoneMultiplier(10)).toBe(2);
    expect(milestoneMultiplier(24)).toBe(2);
    expect(milestoneMultiplier(25)).toBe(4);
    expect(milestoneMultiplier(50)).toBe(8);
    expect(milestoneMultiplier(100)).toBe(16);
    expect(milestoneMultiplier(5000)).toBe(16);
    expect(milestonesReached(60)).toBe(3);
  });

  it('reports the next milestone to aim for', () => {
    expect(nextMilestone(0)).toBe(10);
    expect(nextMilestone(10)).toBe(25);
    expect(nextMilestone(99)).toBe(100);
    expect(nextMilestone(100)).toBeNull();
  });
});

describe('income', () => {
  it('is zero with no technicians', () => {
    expect(totalIncomePerSecond(createInitialState())).toBe(0);
  });

  it('matches payout / repairTime * technicians', () => {
    const s = withTechs({ smartphone: 3 });
    expect(deviceIncomePerSecond(s, 'smartphone')).toBeCloseTo((5 / 3) * 3, 10);
  });

  it('matches the pacing table at 10 technicians (sheet ignores the 10-tech milestone)', () => {
    const s = withTechs({ tablet: 10 });
    // Sheet: 88.9/s; we also apply the 2x milestone at 10 technicians.
    expect(deviceIncomePerSecond(s, 'tablet')).toBeCloseTo(88.9 * 2, 0);
  });

  it('applies milestones, reputation and the tap boost', () => {
    const base = withTechs({ smartphone: 25 });
    const plain = (5 / 3) * 25 * 4;
    expect(deviceIncomePerSecond(base, 'smartphone')).toBeCloseTo(plain, 10);
    expect(deviceIncomePerSecond({ ...base, reputation: 10 }, 'smartphone')).toBeCloseTo(plain * 1.2, 10);
    expect(deviceIncomePerSecond(base, 'smartphone', { boosted: true })).toBeCloseTo(plain * 2, 10);
  });

  it('sums devices and boosts only the tapped bench', () => {
    const s = withTechs({ smartphone: 1, tablet: 1 });
    const phone = 5 / 3;
    const tablet = 40 / 4.5;
    expect(totalIncomePerSecond(s)).toBeCloseTo(phone + tablet, 10);
    expect(totalIncomePerSecond(s, 'tablet')).toBeCloseTo(phone + tablet * 2, 10);
  });

  it('a locked device earns nothing even with technicians in state', () => {
    const s = createInitialState();
    s.devices['tablet'] = { unlocked: false, technicians: 5 };
    expect(deviceIncomePerSecond(s, 'tablet')).toBe(0);
  });

  it('reputation multiplier is 1 + rep * 2%', () => {
    expect(reputationMultiplier(0)).toBe(1);
    expect(reputationMultiplier(31)).toBeCloseTo(1.62, 10);
  });

  it('manual repair pays the device payout', () => {
    expect(manualRepairPayout(createInitialState(), 'smartphone')).toBe(5);
  });
});

describe('unlock rules', () => {
  it('kitchen-table devices can be unlocked from the start, storefront devices cannot', () => {
    const s = createInitialState();
    expect(canUnlockDevice(s, 'tablet')).toBe(true);
    expect(canUnlockDevice(s, 'flip-phone')).toBe(true);
    expect(canUnlockDevice(s, 'laptop')).toBe(false);
    expect(canUnlockDevice(s, 'smartphone')).toBe(false); // already unlocked
  });
});
