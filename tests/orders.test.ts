import { describe, expect, it } from 'vitest';
import { completeManualRepair, earn } from '../src/core/actions';
import { economy } from '../src/core/config';
import { technicianRepairsPerSecond, totalIncomePerSecond } from '../src/core/economy';
import { Game, type GameEvent } from '../src/core/game';
import { applyOffline, computeOffline } from '../src/core/offline';
import {
  claimOrder,
  createOrder,
  fillOrders,
  isOrderDone,
  niceTarget,
  orderOptions,
  orderProgress,
  orderTarget,
  swapOrder,
} from '../src/core/orders';
import { earningsForReputation, sellToChain } from '../src/core/prestige';
import { claimRunMilestones, getRunMilestone, welcomeGift } from '../src/core/runMilestones';
import { parseSave, serializeSave } from '../src/core/save';
import { createInitialState, type GameState, type Order } from '../src/core/state';
import { tick } from '../src/core/tick';

/** Repeats the given values as random() results. */
function seq(...values: number[]): () => number {
  let i = 0;
  return () => values[i++ % values.length]!;
}

function withTechs(devices: Record<string, number>): GameState {
  const s = createInitialState();
  for (const [id, n] of Object.entries(devices)) s.devices[id] = { unlocked: true, technicians: n };
  return s;
}

const size = (id: string) => economy.orders.sizes.find((s) => s.id === id)!;

function order(partial: Partial<Order> & Pick<Order, 'kind' | 'target'>): Order {
  return { id: 1, size: 'small', start: 0, reward: 2, ...partial };
}

describe('repair counts (what device orders read)', () => {
  it('technicians add repairs at their speed while ticking', () => {
    const s = withTechs({ smartphone: 10 });
    const rate = technicianRepairsPerSecond(s, 'smartphone');
    expect(rate).toBeGreaterThan(0);
    expect(tick(s, 60).deviceRepairs['smartphone']).toBeCloseTo(rate * 60, 6);
    // Tapping a bench makes it faster, so more repairs.
    expect(tick(s, 60, { boostedDeviceId: 'smartphone' }).deviceRepairs['smartphone']).toBeCloseTo(rate * 60 * 2, 6);
  });

  it('a hand repair counts one for its device', () => {
    const s = completeManualRepair(createInitialState(), 'smartphone');
    expect(s.deviceRepairs['smartphone']).toBe(1);
  });

  it('while away, only managed locations repair', () => {
    const s = withTechs({ smartphone: 10, laptop: 5 });
    s.locations['storefront'] = { unlocked: true };
    s.managers['kitchen-table'] = true;
    const r = computeOffline(s, 0, 3_600_000);
    const after = applyOffline(s, r);
    expect(after.deviceRepairs['smartphone']).toBeCloseTo(
      technicianRepairsPerSecond(s, 'smartphone') * 3600 * economy.global.offlineEfficiency,
      6,
    );
    expect(after.deviceRepairs['laptop']).toBe(0);
  });
});

describe('order targets', () => {
  it('rounds up to friendly numbers', () => {
    expect(niceTarget(0)).toBe(1);
    expect(niceTarget(3.2)).toBe(4);
    expect(niceTarget(41)).toBe(41);
    expect(niceTarget(41.2)).toBe(42);
    expect(niceTarget(1234)).toBe(1300);
    expect(niceTarget(9_870_000)).toBe(9_900_000);
  });

  it('sizes device and earn orders from the speed right now, hand orders from the config', () => {
    const s = withTechs({ smartphone: 50 });
    const medium = size('medium');
    const rate = technicianRepairsPerSecond(s, 'smartphone');
    expect(orderTarget(s, { kind: 'repair-device', device: 'smartphone' }, medium)).toBe(
      Math.max(medium.minCount, niceTarget(rate * medium.minutes * 60)),
    );
    expect(orderTarget(s, { kind: 'earn' }, medium)).toBe(niceTarget(totalIncomePerSecond(s) * medium.minutes * 60));
    expect(orderTarget(s, { kind: 'hand-repairs' }, medium)).toBe(medium.handRepairs);
  });

  it('a slow device still asks for at least minCount repairs', () => {
    const s = withTechs({ smartphone: 1 });
    const small = size('small');
    expect(orderTarget(s, { kind: 'repair-device', device: 'smartphone' }, small)).toBeGreaterThanOrEqual(small.minCount);
  });
});

describe('the order board', () => {
  it('a brand-new shop only gets a fix-by-hand order; more arrive as the shop grows', () => {
    const fresh = fillOrders(createInitialState(), seq(0.5));
    expect(fresh.orders.map((o) => o.kind)).toEqual(['hand-repairs']);
    const grown = fillOrders({ ...fresh, devices: { ...fresh.devices, smartphone: { unlocked: true, technicians: 3 } } }, seq(0.5));
    expect(grown.orders).toHaveLength(economy.orders.slots);
    expect(new Set(grown.orders.map((o) => o.kind))).toEqual(new Set(['hand-repairs', 'repair-device', 'earn']));
    expect(new Set(grown.orders.map((o) => o.id)).size).toBe(3);
    expect(grown.nextOrderId).toBe(4);
  });

  it('the very first order of a save is the smallest size, whatever the dice say', () => {
    const first = fillOrders(createInitialState(), seq(0.999)).orders[0]!;
    expect(first.size).toBe(economy.orders.sizes[0]!.id);
    expect(first.target).toBe(economy.orders.sizes[0]!.handRepairs);
  });

  it('never offers the same job twice at once', () => {
    let s = withTechs({ smartphone: 3, tablet: 3 });
    s = fillOrders(s, seq(0.1, 0.9, 0.3));
    const keys = s.orders.map((o) => `${o.kind}:${o.device ?? ''}`);
    expect(new Set(keys).size).toBe(keys.length);
    expect(orderOptions(s).every((o) => !keys.includes(`${o.kind}:${o.device ?? ''}`))).toBe(true);
  });

  it('counts progress from when the order arrived', () => {
    let s = earn(createInitialState(), 500);
    const o = order({ kind: 'earn', target: 1000, start: s.totalEarnings });
    s = { ...s, orders: [o] };
    expect(orderProgress(s, o)).toEqual({ have: 0, need: 1000 });
    s = earn(s, 999);
    expect(isOrderDone(s, o)).toBe(false);
    s = earn(s, 5);
    expect(isOrderDone(s, o)).toBe(true);
    expect(orderProgress(s, o)).toEqual({ have: 1000, need: 1000 });
  });

  it('claiming pays golden screws and brings a new order; an unfinished one can’t be claimed', () => {
    const o = order({ kind: 'hand-repairs', target: 2, reward: 3 });
    let s: GameState = { ...createInitialState(), orders: [o], nextOrderId: 2 };
    expect(claimOrder(s, o.id, seq(0.5))).toBe(s);
    s = completeManualRepair(completeManualRepair(s, 'smartphone'), 'smartphone');
    const claimed = claimOrder(s, o.id, seq(0.5));
    expect(claimed.goldenScrews).toBe(3);
    expect(claimed.orders.some((x) => x.id === o.id)).toBe(false);
    expect(claimed.orders).toHaveLength(1); // the next fix-by-hand order
    expect(claimed.orders[0]!.start).toBe(2);
    expect(claimOrder(claimed, o.id, seq(0.5))).toBe(claimed);
  });

  it('swapping gives a different job in the same place, and does nothing when there is no other', () => {
    let s = fillOrders(withTechs({ smartphone: 3, tablet: 3 }), seq(0.5));
    const before = s.orders[1]!;
    const swapped = swapOrder(s, before.id, seq(0.5));
    expect(swapped.orders[1]!.id).not.toBe(before.id);
    expect(`${swapped.orders[1]!.kind}:${swapped.orders[1]!.device}`).not.toBe(`${before.kind}:${before.device}`);
    // A brand-new shop has only the one job to offer.
    s = fillOrders(createInitialState(), seq(0.5));
    expect(swapOrder(s, s.orders[0]!.id, seq(0.5))).toBe(s);
  });

  it('createOrder returns null when everything possible is already on the board', () => {
    const s = fillOrders(createInitialState(), seq(0.5));
    expect(createOrder(s, seq(0.5))).toBeNull();
  });
});

describe('Game and orders', () => {
  it('announces a finished order once, and claiming emits the reward', () => {
    const game = new Game(createInitialState(), economy, seq(0.5));
    const events: GameEvent[] = [];
    game.on((e) => events.push(e));
    const o = game.state.orders[0]!;
    expect(o.kind).toBe('hand-repairs');
    game.state = { ...game.state, handRepairs: o.target };
    game.frame(0.1);
    game.frame(0.1);
    expect(events.filter((e) => e.type === 'order-done')).toEqual([{ type: 'order-done', orderId: o.id }]);
    expect(game.claimOrder(o.id)).toBe(true);
    expect(game.state.goldenScrews).toBe(o.reward);
    expect(events.some((e) => e.type === 'order-claimed' && e.reward === o.reward)).toBe(true);
  });

  it('selling pays finished orders, keeps golden screws and records, and starts a fresh board', () => {
    const s = withTechs({ smartphone: 3 });
    s.totalEarnings = earningsForReputation(5);
    s.lifetimeEarnings = s.totalEarnings;
    s.goldenScrews = 7;
    s.bestRunTimes = { 'run-1m': 100 };
    s.deviceRepairs['smartphone'] = 40;
    s.orders = [order({ id: 1, kind: 'repair-device', device: 'smartphone', target: 10, reward: 4 }), order({ id: 2, kind: 'earn', target: 1e30 })];
    s.nextOrderId = 3;
    const sold = sellToChain(s);
    expect(sold.goldenScrews).toBe(11);
    expect(sold.orders).toEqual([]);
    expect(sold.nextOrderId).toBe(3);
    expect(sold.bestRunTimes).toEqual({ 'run-1m': 100 });
    expect(sold.deviceRepairs['smartphone']).toBe(40);
    expect(Object.values(sold.runMilestones).every((v) => !v)).toBe(true);

    const game = new Game(s, economy, seq(0.5));
    game.sell();
    expect(game.state.orders.map((o) => o.kind)).toEqual(['hand-repairs']);
    expect(game.state.orders[0]!.id).toBeGreaterThanOrEqual(3);
  });
});

describe('run milestones', () => {
  const first = economy.runMilestones[0]!;

  it('pay golden screws once per run and keep the fastest time', () => {
    let s: GameState = { ...earn(createInitialState(), first.earnings), playTimeSeconds: 900 };
    const r = claimRunMilestones(s);
    expect(r.reached).toEqual([{ id: first.id, reward: first.reward, seconds: 900, previousBest: undefined }]);
    s = r.state;
    expect(s.goldenScrews).toBe(first.reward);
    expect(s.bestRunTimes[first.id]).toBe(900);
    expect(claimRunMilestones(s).state).toBe(s);

    // Next run: slower, so the record stays; then faster, so it's beaten.
    s = { ...s, runMilestones: {}, playTimeSeconds: 1200 };
    const slower = claimRunMilestones(s);
    expect(slower.reached[0]!.previousBest).toBe(900);
    expect(slower.state.bestRunTimes[first.id]).toBe(900);
    expect(slower.state.goldenScrews).toBe(first.reward * 2);
    const faster = claimRunMilestones({ ...s, playTimeSeconds: 600 });
    expect(faster.state.bestRunTimes[first.id]).toBe(600);
  });

  it('pass several at once, and count this run only (not all-time earnings)', () => {
    const s = createInitialState();
    s.totalEarnings = 1e15;
    expect(claimRunMilestones(s).reached).toEqual([]);
    s.lifetimeEarnings = economy.runMilestones[1]!.earnings;
    expect(claimRunMilestones(s).reached.map((r) => r.id)).toEqual([first.id, economy.runMilestones[1]!.id]);
  });

  it('an old save loading gets the screws but no record', () => {
    const s = { ...earn(createInitialState(), first.earnings), playTimeSeconds: 50_000 };
    const game = new Game(s, economy, seq(0.5));
    expect(game.state.goldenScrews).toBe(first.reward);
    expect(game.state.bestRunTimes[first.id]).toBeUndefined();
    expect(getRunMilestone(first.id)).toBe(first);
  });

  it('the game announces a milestone with the time and the old record', () => {
    const game = new Game(createInitialState(), economy, seq(0.5));
    game.state = { ...game.state, bestRunTimes: { [first.id]: 5000 } };
    const events: GameEvent[] = [];
    game.on((e) => events.push(e));
    game.state = { ...earn(game.state, first.earnings), playTimeSeconds: 4000 };
    game.frame(0.1);
    const m = events.find((e) => e.type === 'run-milestone');
    expect(m).toMatchObject({ id: first.id, reward: first.reward, previousBest: 5000 });
    expect(game.state.bestRunTimes[first.id]).toBeCloseTo(4000.1, 6);
  });
});

describe('welcome-back gift', () => {
  const hours = economy.goldenScrews.welcomeGiftMinAwayHours;

  it('comes after a real break, with no streak to keep', () => {
    expect(welcomeGift(hours * 3600 - 1)).toBe(0);
    expect(welcomeGift(hours * 3600)).toBe(economy.goldenScrews.welcomeGiftScrews);
    expect(welcomeGift(30 * 24 * 3600)).toBe(economy.goldenScrews.welcomeGiftScrews);
  });

  it('is added when the game credits time away', () => {
    const game = new Game(createInitialState(), economy, seq(0.5));
    const events: GameEvent[] = [];
    game.on((e) => events.push(e));
    const gift = game.addOffline(computeOffline(game.state, 0, hours * 3_600_000));
    expect(gift).toBe(economy.goldenScrews.welcomeGiftScrews);
    expect(game.state.goldenScrews).toBe(gift);
    expect(events.some((e) => e.type === 'gift')).toBe(true);
    expect(game.addOffline(computeOffline(game.state, 0, 60_000))).toBe(0);
  });
});

describe('saving orders and golden screws', () => {
  it('round-trips everything new', () => {
    const s = fillOrders(withTechs({ smartphone: 3 }), seq(0.5));
    s.goldenScrews = 12;
    s.deviceRepairs['smartphone'] = 12.5;
    s.runMilestones['run-1m'] = true;
    s.bestRunTimes = { 'run-1m': 321 };
    const back = parseSave(serializeSave(s, 1000)).save.state;
    expect(back.orders).toEqual(s.orders);
    expect(back.nextOrderId).toBe(s.nextOrderId);
    expect(back.goldenScrews).toBe(12);
    expect(back.deviceRepairs['smartphone']).toBe(12.5);
    expect(back.runMilestones['run-1m']).toBe(true);
    expect(back.bestRunTimes).toEqual({ 'run-1m': 321 });
  });

  it('migrates a v6 save: no screws, empty board (the game fills it)', () => {
    const s = createInitialState() as unknown as Record<string, unknown>;
    for (const k of ['goldenScrews', 'deviceRepairs', 'orders', 'nextOrderId', 'runMilestones', 'bestRunTimes']) delete s[k];
    const v6 = JSON.stringify({ saveVersion: 6, lastSavedAt: 1000, state: { ...s, saveVersion: 6 } });
    const r = parseSave(v6);
    expect(r.migratedFrom).toBe(6);
    expect(r.save.state.goldenScrews).toBe(0);
    expect(r.save.state.orders).toEqual([]);
    expect(new Game(r.save.state, economy, seq(0.5)).state.orders).toHaveLength(1);
  });

  it('drops orders that no longer fit the config, and keeps ids unique', () => {
    const s = createInitialState();
    const bad = [
      order({ id: 4, kind: 'repair-device', device: 'time-machine', target: 5 }),
      order({ id: 5, kind: 'hand-repairs', target: 5, size: 'gigantic' }),
      order({ id: 6, kind: 'earn', target: 100 }),
      order({ id: 6, kind: 'hand-repairs', target: 5 }),
    ];
    const text = serializeSave({ ...s, orders: bad, nextOrderId: 2 }, 1000);
    const back = parseSave(text).save.state;
    expect(back.orders.map((o) => o.id)).toEqual([6]);
    expect(back.nextOrderId).toBe(7);
  });

  it('refuses a malformed order instead of guessing', () => {
    const s = createInitialState();
    const text = serializeSave({ ...s, orders: [order({ kind: 'earn', target: -5 })] }, 1000);
    expect(() => parseSave(text)).toThrow(/orders\[0\]\.target/);
  });
});
