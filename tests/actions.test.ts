import { describe, expect, it } from 'vitest';
import { buyTechnicians, completeManualRepair, earn, unlockDevice, unlockLocation } from '../src/core/actions';
import { bulkCost, deviceUnlockCost, locationUnlockCost } from '../src/core/economy';
import { economy, getDevice } from '../src/core/config';
import { createInitialState, type GameState } from '../src/core/state';

function rich(coins: number): GameState {
  return { ...createInitialState(), coins };
}

describe('initial state', () => {
  it('starts with the smartphone at the kitchen table and nothing else', () => {
    const s = createInitialState();
    expect(s.coins).toBe(0);
    expect(s.devices['smartphone']).toEqual({ unlocked: true, technicians: 0 });
    expect(s.devices['tablet']!.unlocked).toBe(false);
    expect(s.locations['kitchen-table']!.unlocked).toBe(true);
    expect(s.locations['storefront']!.unlocked).toBe(false);
    expect(JSON.parse(JSON.stringify(s))).toEqual(s); // plain, serialisable data
  });
});

describe('earn and manual repairs', () => {
  it('adds coins and lifetime earnings', () => {
    const s = earn(createInitialState(), 12);
    expect(s.coins).toBe(12);
    expect(s.lifetimeEarnings).toBe(12);
  });

  it('ignores zero, negative and NaN amounts', () => {
    const s = createInitialState();
    expect(earn(s, 0)).toBe(s);
    expect(earn(s, -5)).toBe(s);
    expect(earn(s, NaN)).toBe(s);
  });

  it('a hand repair pays the device payout; a locked device does nothing', () => {
    const s = createInitialState();
    expect(completeManualRepair(s, 'smartphone').coins).toBe(5);
    expect(completeManualRepair(s, 'tablet')).toBe(s);
  });

  it('does not mutate the input state', () => {
    const s = createInitialState();
    const before = JSON.stringify(s);
    completeManualRepair(s, 'smartphone');
    buyTechnicians(rich(1000), 'smartphone', 10);
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe('buyTechnicians', () => {
  it('buys one and charges the right price', () => {
    const s = buyTechnicians(rich(20), 'smartphone', 1);
    expect(s.devices['smartphone']!.technicians).toBe(1);
    expect(s.coins).toBeCloseTo(5, 10);
    expect(s.lifetimeEarnings).toBe(0); // spending doesn't count as earning
  });

  it('buys x10 at the bulk price', () => {
    const cost = bulkCost(15, economy.global.costGrowthPerPurchase, 0, 10);
    const s = buyTechnicians(rich(cost), 'smartphone', 10);
    expect(s.devices['smartphone']!.technicians).toBe(10);
    expect(s.coins).toBeCloseTo(0, 6);
  });

  it('buys max and leaves less than the next one costs', () => {
    const s = buyTechnicians(rich(1000), 'smartphone', 'max');
    const n = s.devices['smartphone']!.technicians;
    expect(n).toBeGreaterThan(0);
    expect(s.coins).toBeLessThan(15 * economy.global.costGrowthPerPurchase ** n);
  });

  it('does nothing when it cannot happen (same object back)', () => {
    const poor = rich(10);
    expect(buyTechnicians(poor, 'smartphone', 1)).toBe(poor);
    expect(buyTechnicians(poor, 'smartphone', 'max')).toBe(poor);
    const s = rich(1e9);
    expect(buyTechnicians(s, 'tablet', 1)).toBe(s); // locked
    expect(buyTechnicians(s, 'smartphone', 0)).toBe(s);
    expect(buyTechnicians(s, 'smartphone', -3)).toBe(s);
    expect(buyTechnicians(s, 'smartphone', 1.5)).toBe(s);
  });
});

describe('unlocks', () => {
  it('unlocks a kitchen-table device when affordable', () => {
    const s = unlockDevice(rich(getDevice('tablet').unlockCost), 'tablet');
    expect(s.devices['tablet']!.unlocked).toBe(true);
    expect(s.coins).toBe(0);
  });

  it('cannot unlock without coins, twice, or before its location', () => {
    const poor = rich(getDevice('tablet').unlockCost - 1);
    expect(unlockDevice(poor, 'tablet')).toBe(poor);
    const once = unlockDevice(rich(getDevice('tablet').unlockCost * 2), 'tablet');
    expect(unlockDevice(once, 'tablet')).toBe(once);
    const s = rich(1e9);
    expect(unlockDevice(s, 'laptop')).toBe(s);
  });

  it('opening the storefront allows the laptop', () => {
    let s = rich(locationUnlockCost('storefront') + deviceUnlockCost('laptop'));
    s = unlockLocation(s, 'storefront');
    expect(s.locations['storefront']!.unlocked).toBe(true);
    s = unlockDevice(s, 'laptop');
    expect(s.devices['laptop']!.unlocked).toBe(true);
    expect(s.coins).toBe(0);
  });

  it('cannot open a location without coins or twice', () => {
    const poor = rich(1);
    expect(unlockLocation(poor, 'storefront')).toBe(poor);
    const open = unlockLocation(rich(1e6), 'storefront');
    expect(unlockLocation(open, 'storefront')).toBe(open);
    const s = rich(1e9);
    expect(unlockLocation(s, 'kitchen-table')).toBe(s);
  });
});
