import { describe, expect, it } from 'vitest';
import { economy, getGadget, type GadgetConfig } from '../src/core/config';
import {
  deviceIncomePerSecond,
  gadgetMultiplier,
  manualRepairPayout,
  technicianCycleSeconds,
  totalIncomePerSecond,
} from '../src/core/economy';
import { Game } from '../src/core/game';
import { applyOffline, computeOffline } from '../src/core/offline';
import { createInitialState, type GameState } from '../src/core/state';
import { stepFixed, tick } from '../src/core/tick';
import {
  autoTapDevice,
  benchSalvage,
  canCraft,
  countFinds,
  craftableCount,
  craftGadget,
  rarePart,
  rollHandSalvage,
} from '../src/core/workshop';
import { GADGET_CONTENT, PART_CONTENT } from '../src/data/workshop';

const BENCH = economy.salvage.benchSalvageSeconds;

/** A random() that returns these values in order. */
function rolls(...values: number[]): () => number {
  let i = 0;
  return () => values[i++ % values.length]!;
}

function withTechs(s: GameState, deviceId: string, technicians: number): GameState {
  return { ...s, devices: { ...s.devices, [deviceId]: { unlocked: true, technicians } } };
}

function stocked(s: GameState, g: GadgetConfig): GameState {
  return { ...s, parts: { ...s.parts, ...g.recipe } };
}

const deviceGadget = economy.gadgets.find((g) => g.effect.kind === 'device')!;
const effectDevice = (deviceGadget.effect as { device: string }).device;
const robot = economy.gadgets.find((g) => g.effect.kind === 'auto-tap')!;
const allGadget = economy.gadgets.find((g) => g.effect.kind === 'all')!;

describe('hand-repair salvage', () => {
  const phone = economy.devices.find((d) => d.id === 'smartphone')!;

  it('drops a part of the device when the common roll wins', () => {
    expect(rollHandSalvage('smartphone', rolls(0, 0, 0.99))).toEqual([phone.salvage[0]]);
    expect(rollHandSalvage('smartphone', rolls(0, 0.999, 0.99))).toEqual([phone.salvage.at(-1)]);
  });

  it('drops nothing when both rolls lose, and the rare part on its own roll', () => {
    expect(rollHandSalvage('smartphone', rolls(0.99, 0, 0.99))).toEqual([]);
    expect(rollHandSalvage('smartphone', rolls(0.99, 0, 0))).toEqual([rarePart()]);
  });

  it('the chances match the config over many repairs', () => {
    let seed = 1;
    const lcg = () => ((seed = (seed * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32);
    const N = 20000;
    const found = Array.from({ length: N }, () => rollHandSalvage('smartphone', lcg)).flat();
    const rare = found.filter((p) => p === rarePart()).length;
    expect((found.length - rare) / N).toBeCloseTo(economy.salvage.handDropChance, 1);
    expect(rare / N).toBeCloseTo(economy.salvage.rareDropChance, 2);
  });
});

describe('bench salvage', () => {
  it('a staffed bench sets aside one part every benchSalvageSeconds, cycling its list', () => {
    const s = withTechs(createInitialState(), 'smartphone', 3);
    const list = economy.devices.find((d) => d.id === 'smartphone')!.salvage;
    const r = benchSalvage(s, BENCH * 5);
    const counts = countFinds(r.finds);
    expect(Object.values(counts).reduce((a, b) => a + b, 0)).toBe(5);
    expect(counts[list[0]!]).toBe(3);
    expect(counts[list[1]!]).toBe(2);
    expect(r.state.parts[list[0]!]).toBe(3);
  });

  it('is the same for one big step or many small ones (offline-safe)', () => {
    const s = withTechs(withTechs(createInitialState(), 'smartphone', 1), 'tablet', 1);
    const big = benchSalvage(s, BENCH * 7.5).state;
    let small = s;
    for (let i = 0; i < 75; i++) small = benchSalvage(small, BENCH / 10).state;
    expect(small.parts).toEqual(big.parts);
    expect(small.salvageProgress['tablet']).toBeCloseTo(big.salvageProgress['tablet']!, 9);
  });

  it('needs a technician; empty and locked benches salvage nothing', () => {
    const s = createInitialState();
    expect(benchSalvage(s, BENCH * 10).state).toBe(s);
  });

  it('runs inside the normal tick, and stepFixed reports the finds', () => {
    const s = withTechs(createInitialState(), 'smartphone', 1);
    expect(Object.values(tick(s, BENCH).parts).reduce((a, b) => a + b, 0)).toBe(1);
    const nearly = { ...s, salvageProgress: { ...s.salvageProgress, smartphone: 0.9999 } };
    const r = stepFixed(nearly, 0, 0.1);
    expect(r.finds).toHaveLength(1);
    expect(r.finds[0]!.deviceId).toBe('smartphone');
  });

  it('keeps salvaging while away only at managed locations', () => {
    let s = withTechs(withTechs(createInitialState(), 'smartphone', 2), 'laptop', 2);
    s = { ...s, locations: { ...s.locations, storefront: { unlocked: true } }, managers: { ...s.managers, 'kitchen-table': true } };
    const r = computeOffline(s, 0, BENCH * 4 * 1000);
    expect(Object.values(r.parts).reduce((a, b) => a + b, 0)).toBe(4); // smartphone only
    expect(r.parts['chip']).toBeUndefined();
    const after = applyOffline(s, r);
    for (const [part, n] of Object.entries(r.parts)) expect(after.parts[part]).toBe(n);
    expect(after.salvageProgress['laptop']).toBe(0);
  });
});

describe('crafting', () => {
  it('needs every part of the recipe, uses them up, and only builds once', () => {
    const s = createInitialState();
    expect(canCraft(s, deviceGadget.id)).toBe(false);
    expect(craftGadget(s, deviceGadget.id)).toBe(s);
    const ready = stocked({ ...s, parts: { ...s.parts, screw: 50 } }, deviceGadget);
    const extraScrews = ready.parts['screw']! - (deviceGadget.recipe['screw'] ?? 0);
    expect(craftableCount(ready)).toBeGreaterThanOrEqual(1);
    const built = craftGadget(ready, deviceGadget.id);
    expect(built.gadgets[deviceGadget.id]).toBe(true);
    for (const part of Object.keys(deviceGadget.recipe)) {
      expect(built.parts[part]).toBe(part === 'screw' ? extraScrews : 0);
    }
    expect(craftGadget(stocked(built, deviceGadget), deviceGadget.id).gadgets).toBe(built.gadgets);
  });

  it('one part short is not enough', () => {
    const [part, n] = Object.entries(deviceGadget.recipe)[0]!;
    const s = stocked(createInitialState(), deviceGadget);
    const short = { ...s, parts: { ...s.parts, [part]: n - 1 } };
    expect(craftGadget(short, deviceGadget.id)).toBe(short);
  });

  it('a device gadget multiplies that device’s income, hand repairs and speed, and nothing else', () => {
    let s = withTechs(withTechs(createInitialState(), effectDevice, 5), effectDevice === 'tablet' ? 'smartphone' : 'tablet', 5);
    const other = effectDevice === 'tablet' ? 'smartphone' : 'tablet';
    const before = { income: deviceIncomePerSecond(s, effectDevice), other: deviceIncomePerSecond(s, other) };
    const hand = manualRepairPayout(s, effectDevice);
    const cycle = technicianCycleSeconds(s, effectDevice);
    s = craftGadget(stocked(s, deviceGadget), deviceGadget.id);
    const m = (deviceGadget.effect as { multiplier: number }).multiplier;
    expect(gadgetMultiplier(s, effectDevice)).toBe(m);
    expect(deviceIncomePerSecond(s, effectDevice)).toBeCloseTo(before.income * m, 9);
    expect(manualRepairPayout(s, effectDevice)).toBeCloseTo(hand * m, 9);
    expect(technicianCycleSeconds(s, effectDevice)).toBeCloseTo(cycle / m, 9);
    expect(deviceIncomePerSecond(s, other)).toBeCloseTo(before.other, 9);
  });

  it('a shop-wide gadget multiplies every device', () => {
    const s = withTechs(withTechs(createInitialState(), 'smartphone', 5), 'tablet', 5);
    const before = totalIncomePerSecond(s);
    const built = craftGadget(stocked(s, allGadget), allGadget.id);
    expect(totalIncomePerSecond(built)).toBeCloseTo(before * (allGadget.effect as { multiplier: number }).multiplier, 9);
  });
});

describe('homemade robot', () => {
  function robotShop(): GameState {
    let s = withTechs(withTechs(createInitialState(), 'smartphone', 10), 'tablet', 1);
    s = craftGadget(stocked(s, robot), robot.id);
    expect(s.gadgets[robot.id]).toBe(true);
    return s;
  }

  it('keeps the best-earning bench where you are boosted', () => {
    const s = robotShop();
    const best = deviceIncomePerSecond(s, 'smartphone') > deviceIncomePerSecond(s, 'tablet') ? 'smartphone' : 'tablet';
    expect(autoTapDevice(s)).toBe(best);
    expect(autoTapDevice(createInitialState())).toBeNull(); // no robot
    expect(autoTapDevice({ ...s, currentLocation: 'storefront' })).toBeNull(); // nobody works there
  });

  it('the game boosts the robot’s bench, and a player tap takes over', () => {
    const s = robotShop();
    const g = new Game(s);
    const target = autoTapDevice(s)!;
    expect(g.isBoosted(target)).toBe(true);
    expect(g.isRobotTapping(target)).toBe(true);
    const coins = g.state.coins;
    g.frame(1);
    // g.state, not s: the game awards achievements the shop already deserves (e.g. Tinkerer).
    expect(g.state.coins - coins).toBeCloseTo(totalIncomePerSecond(g.state, target), 6);
    const other = target === 'smartphone' ? 'tablet' : 'smartphone';
    g.tapBench(other);
    expect(g.isBoosted(other)).toBe(true);
    expect(g.isBoosted(target)).toBe(false);
  });
});

describe('workshop content', () => {
  it('every part and gadget in economy.json has content', () => {
    for (const p of economy.salvage.parts) expect(PART_CONTENT[p.id], p.id).toBeDefined();
    for (const g of economy.gadgets) expect(GADGET_CONTENT[g.id], g.id).toBeDefined();
  });
});

describe('Game.craft', () => {
  it('emits a bought event and changes income right away', () => {
    const s = stocked(withTechs(createInitialState(), effectDevice, 3), deviceGadget);
    const g = new Game(s);
    const events: string[] = [];
    g.on((e) => e.type === 'bought' && events.push(`${e.what}:${e.id}`));
    const before = totalIncomePerSecond(g.state);
    expect(g.craft(deviceGadget.id)).toBe(true);
    expect(g.craft(deviceGadget.id)).toBe(false);
    expect(events).toEqual([`gadget:${deviceGadget.id}`]);
    expect(totalIncomePerSecond(g.state)).toBeGreaterThan(before);
    expect(getGadget(deviceGadget.id).name).toBeTruthy();
  });
});
