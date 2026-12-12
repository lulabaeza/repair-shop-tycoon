import { describe, expect, it } from 'vitest';
import { buyTool } from '../src/core/actions';
import { economy } from '../src/core/config';
import { Game } from '../src/core/game';
import { nextGoal } from '../src/core/goals';
import {
  deviceIncomePerSecond,
  manualRepairPayout,
  technicianCycleSeconds,
  toolMultiplier,
} from '../src/core/economy';
import { createInitialState, type GameState } from '../src/core/state';

function rich(coins: number): GameState {
  return { ...createInitialState(), coins };
}

describe('tools', () => {
  it('starts with no tools and a multiplier of 1', () => {
    const s = createInitialState();
    expect(Object.values(s.tools).every((v) => v === false)).toBe(true);
    expect(toolMultiplier(s)).toBe(1);
  });

  it('buying a tool charges once and multiplies income and hand repairs', () => {
    const tool = economy.tools[0]!;
    let s = rich(tool.cost + 100);
    s = { ...s, devices: { ...s.devices, smartphone: { unlocked: true, technicians: 2 } } };
    const before = deviceIncomePerSecond(s, 'smartphone');
    const bought = buyTool(s, tool.id);
    expect(bought.tools[tool.id]).toBe(true);
    expect(bought.coins).toBe(100);
    expect(deviceIncomePerSecond(bought, 'smartphone')).toBeCloseTo(before * tool.multiplier, 10);
    expect(manualRepairPayout(bought, 'smartphone')).toBeCloseTo(5 * tool.multiplier, 10);
    expect(technicianCycleSeconds(bought, 'smartphone')).toBeCloseTo(3 / tool.multiplier, 10);
    // Can't buy twice; can't buy without coins.
    expect(buyTool(bought, tool.id)).toBe(bought);
    const poor = rich(1);
    expect(buyTool(poor, tool.id)).toBe(poor);
  });

  it('multipliers stack', () => {
    const s = createInitialState();
    for (const t of economy.tools) s.tools[t.id] = true;
    const expected = economy.tools.reduce((m, t) => m * t.multiplier, 1);
    expect(toolMultiplier(s)).toBeCloseTo(expected, 10);
  });
});

describe('next goal', () => {
  it('walks through devices, the storefront, then tools', () => {
    let s = createInitialState();
    expect(nextGoal(s)).toMatchObject({ kind: 'device', id: 'tablet', cost: economy.devices[1]!.unlockCost });
    s = { ...s, devices: { ...s.devices, tablet: { unlocked: true, technicians: 0 }, 'flip-phone': { unlocked: true, technicians: 0 } } };
    expect(nextGoal(s)).toMatchObject({ kind: 'manager', id: 'kitchen-table', label: 'Hire a kitchen table manager', cost: 1000 });
    s = { ...s, managers: { ...s.managers, 'kitchen-table': true } };
    expect(nextGoal(s)).toMatchObject({ kind: 'location', id: 'storefront', label: 'Open the storefront' });
    s = { ...s, locations: { ...s.locations, storefront: { unlocked: true } } };
    expect(nextGoal(s)).toMatchObject({ kind: 'device', id: 'laptop' });
    for (const id of Object.keys(s.devices)) s.devices[id] = { unlocked: true, technicians: 0 };
    expect(nextGoal(s)).toMatchObject({ kind: 'tool', id: 'electric-screwdriver' });
    for (const t of economy.tools) s.tools[t.id] = true;
    expect(nextGoal(s)).toMatchObject({ kind: 'manager', id: 'storefront' });
    s.managers['storefront'] = true;
    expect(nextGoal(s)).toMatchObject({ kind: 'sell', have: 0, need: economy.prestige.firstSuggestedReputation });
  });
});

describe('Game purchases and bench boost', () => {
  it('hire / unlock / tool return true only when something happened, and emit events', () => {
    const g = new Game(rich(100000));
    const events: string[] = [];
    g.on((e) => {
      if (e.type === 'bought') events.push(`${e.what}:${e.id}`);
    });
    expect(g.hire('smartphone', 10)).toBe(true);
    expect(g.state.devices['smartphone']!.technicians).toBe(10);
    expect(g.unlockDevice('tablet')).toBe(true);
    expect(g.buyTool('electric-screwdriver')).toBe(true);
    expect(g.unlockDevice('laptop')).toBe(false); // needs the storefront
    expect(g.unlockLocation('storefront')).toBe(false); // can't afford
    expect(events).toEqual(['technicians:smartphone', 'device:tablet', 'tool:electric-screwdriver']);
  });

  it('tapping a staffed bench doubles it for boostSecondsPerTap, then wears off', () => {
    const g = new Game(rich(1000));
    expect(g.tapBench('smartphone')).toBe(false); // nobody works there yet
    g.hire('smartphone', 1);
    const coins0 = g.state.coins;
    expect(g.tapBench('smartphone')).toBe(true);
    expect(g.isBoosted('smartphone')).toBe(true);
    g.frame(0.5);
    const boosted = g.state.coins - coins0;
    expect(boosted).toBeCloseTo((5 / 3) * 2 * 0.5, 6);
    g.frame(economy.global.boostSecondsPerTap);
    expect(g.isBoosted('smartphone')).toBe(false);
    const c1 = g.state.coins;
    g.frame(0.5);
    expect(g.state.coins - c1).toBeCloseTo((5 / 3) * 0.5, 6);
  });

  it('debugAdvance runs the normal tick', () => {
    const g = new Game(rich(15));
    g.hire('smartphone', 1);
    g.debugAdvance(60);
    expect(g.state.coins).toBeCloseTo((5 / 3) * 60, 6);
  });
});
