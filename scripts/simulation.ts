/**
 * Headless balance simulation (docs/economy.md, "Balance check").
 * Plays the game with a greedy strategy using the real core logic.
 *
 * Model:
 * - Time advances event to event: income is constant between purchases, so `tick` with a
 *   large dt is exact.
 * - Player styles:
 *   'goal'     — plays like 'active' by hand, but follows the next-goal card: buys the goal as
 *                soon as it can afford it, and in the meantime only buys things that get it to
 *                the goal sooner. Closest to a real player chasing the card.
 *   'active'   — plays nonstop, earning the better of (a) hand-repairing the best unlocked
 *                device at its repairTimeSeconds, or (b) tapping a technician bench (2x boost).
 *   'no-boost' — plays nonstop by hand repairs only, never taps technician benches.
 *   'idle'     — only hand-repairs until the first technician is hired, then just waits.
 *                Purchases are judged on passive income only.
 * - Greedy choice: among all purchases, pick the one with the lowest
 *   (time to afford + payback time), where payback = cost / extra coins per second.
 *   Unlocking a device is bundled with its first technician (an unlock alone earns nothing),
 *   and a locked location is bundled with the device that needs it.
 */
import { buyTechnicians, buyTool, earn, hireManager, unlockDevice, unlockLocation } from '../src/core/actions';
import { economy, type EconomyConfig } from '../src/core/config';
import {
  deviceIncomePerSecond,
  deviceUnlockCost,
  locationUnlockCost,
  managerCost,
  manualRepairPayout,
  technicianCost,
  totalIncomePerSecond,
} from '../src/core/economy';
import { nextGoal } from '../src/core/goals';
import { createInitialState, type GameState } from '../src/core/state';
import { tick } from '../src/core/tick';
import { addParts, craftGadget, rarePart } from '../src/core/workshop';
import { earningsForReputation, sellToChain, suggestedGain } from '../src/core/prestige';
import { claimAchievements } from '../src/core/achievements';
import { claimOrder, fillOrders, isOrderDone, swapOrder } from '../src/core/orders';
import { claimRunMilestones } from '../src/core/runMilestones';
import { boostBlock, buyBoost } from '../src/core/boosts';

/** Small seeded random (mulberry32), so order draws are the same every run. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Longest stretch simulated in one go, so orders are handed in about when they finish. */
const MAX_STEP_SECONDS = 120;

export type PlayerStyle = 'goal' | 'active' | 'no-boost' | 'idle';

export interface SimOptions {
  player: PlayerStyle;
  maxSeconds: number;
  /** Times (seconds) at which to record a snapshot. */
  checkpoints: number[];
  config: EconomyConfig;
  /** Start from this state (e.g. right after selling) instead of a new game. */
  initial?: GameState;
  /** Stop once this run's earnings reach this (recorded as firsts['peak']). */
  stopAtLifetime?: number;
  /**
   * What the player spends golden screws on: nothing, time warps, or income boosts (always
   * saving for the item with the most hours of income per screw).
   */
  spend?: SpendStyle;
}

export type SpendStyle = 'none' | 'warp' | 'boost';

export interface SimEvent {
  t: number;
  key: string;
  label: string;
}

export interface Snapshot {
  t: number;
  coins: number;
  incomePerSecond: number;
  lifetimeEarnings: number;
  technicians: Record<string, number>;
  /** Golden screws earned so far (the sim never spends them). */
  goldenScrews: number;
}

export interface SimResult {
  /** First time each key happened, in seconds. */
  firsts: Record<string, number>;
  events: SimEvent[];
  snapshots: Snapshot[];
  purchases: number;
  /** Boosts bought with golden screws. */
  boostsBought: number;
  final: GameState;
}

interface Option {
  key: string;
  label: string;
  cost: number;
  apply: (s: GameState) => GameState;
}

const DEFAULT_CHECKPOINTS = [60, 180, 300, 600, 900, 1800, 2700, 3600, 7200, 14400, 28800, 86400, 172800, 259200];

export function defaultSimOptions(overrides: Partial<SimOptions> = {}): SimOptions {
  return { player: 'active', maxSeconds: 3 * 86400, checkpoints: DEFAULT_CHECKPOINTS, config: economy, ...overrides };
}

function hasAnyTechnician(s: GameState): boolean {
  return Object.values(s.devices).some((d) => d.technicians > 0);
}

/**
 * The homemade robot keeps the best bench boosted. The sim player stands wherever is best,
 * so the robot's pick is the best bench anywhere.
 */
function robotBench(s: GameState, config: EconomyConfig): string | null {
  const has = config.gadgets.some((g) => g.effect.kind === 'auto-tap' && s.gadgets[g.id]);
  if (!has) return null;
  let best: string | null = null;
  let income = 0;
  for (const d of config.devices) {
    const x = deviceIncomePerSecond(s, d.id, {}, config);
    if (x > income) [best, income] = [d.id, x];
  }
  return best;
}

/** What the player does by hand: coins/s on top of passive income, and the device repaired by hand (if any). */
function playerActivity(s: GameState, player: PlayerStyle, config: EconomyConfig): { rate: number; handDevice: string | null } {
  if (player === 'idle' && hasAnyTechnician(s)) return { rate: 0, handDevice: null };
  const robot = robotBench(s, config);
  let best = 0;
  let handDevice: string | null = null;
  for (const d of config.devices) {
    if (!s.devices[d.id]?.unlocked) continue;
    const hand = manualRepairPayout(s, d.id, config) / d.repairTimeSeconds;
    if (hand > best) [best, handDevice] = [hand, d.id];
    if ((player === 'active' || player === 'goal') && d.id !== robot) {
      const passive = deviceIncomePerSecond(s, d.id, {}, config);
      const boost = passive * (config.global.manualTapBoostMultiplier - 1);
      if (boost > best) [best, handDevice] = [boost, null];
    }
  }
  return { rate: best, handDevice };
}

/** Extra coins/s the player earns by hand (hand repairs or bench boost), per the model above. */
export function playerRate(s: GameState, player: PlayerStyle, config: EconomyConfig): number {
  return playerActivity(s, player, config).rate;
}

export function effectiveRate(s: GameState, player: PlayerStyle, config: EconomyConfig): number {
  return totalIncomePerSecond(s, robotBench(s, config), config) + playerRate(s, player, config);
}

/** The rate a player style judges purchases by: idle players only care about passive income. */
function valueRate(s: GameState, player: PlayerStyle, config: EconomyConfig): number {
  return player === 'idle' ? totalIncomePerSecond(s, null, config) : effectiveRate(s, player, config);
}

function listOptions(s: GameState, config: EconomyConfig): Option[] {
  const options: Option[] = [];
  for (const t of config.tools) {
    if (s.tools[t.id]) continue;
    options.push({ key: `tool:${t.id}`, label: `buy ${t.name}`, cost: t.cost, apply: (x) => buyTool(x, t.id, config) });
  }
  for (const l of config.locations) {
    if (!s.locations[l.id]!.unlocked || s.managers[l.id]) continue;
    options.push({
      key: `manager:${l.id}`,
      label: `hire the ${l.name} manager`,
      cost: managerCost(l.id, config),
      apply: (x) => hireManager(x, l.id, config),
    });
  }
  for (const d of config.devices) {
    const ds = s.devices[d.id]!;
    if (ds.unlocked) {
      options.push({
        key: `tech:${d.id}`,
        label: `hire ${d.name} technician #${ds.technicians + 1}`,
        cost: technicianCost(d.id, ds.technicians, 1, config),
        apply: (x) => buyTechnicians(x, d.id, 1, config),
      });
      continue;
    }
    const locationLocked = !s.locations[d.location]!.unlocked;
    let cost = deviceUnlockCost(d.id, config) + technicianCost(d.id, 0, 1, config);
    if (locationLocked) cost += locationUnlockCost(d.location, config);
    options.push({
      key: `unlock:${d.id}`,
      label: `${locationLocked ? `open ${d.location} + ` : ''}unlock ${d.name} + first technician`,
      cost,
      apply: (x) => {
        let y = locationLocked ? unlockLocation(x, d.location, config) : x;
        y = unlockDevice(y, d.id, config);
        return buyTechnicians(y, d.id, 1, config);
      },
    });
  }
  return options;
}

/** The purchase the next-goal card points at, or null when every goal is done. */
function goalOption(s: GameState, config: EconomyConfig): Option | null {
  const g = nextGoal(s, config);
  switch (g.kind) {
    case 'device':
      return { key: `unlock:${g.id}`, label: g.label, cost: g.cost, apply: (x) => unlockDevice(x, g.id, config) };
    case 'location':
      return { key: `location:${g.id}`, label: g.label, cost: g.cost, apply: (x) => unlockLocation(x, g.id, config) };
    case 'manager':
      return { key: `manager:${g.id}`, label: g.label, cost: g.cost, apply: (x) => hireManager(x, g.id, config) };
    case 'tool':
      return { key: `tool:${g.id}`, label: g.label, cost: g.cost, apply: (x) => buyTool(x, g.id, config) };
    case 'sell':
      return null; // the sim never sells by itself; prestigeCheck does

  }
}

export function simulate(opts: SimOptions = defaultSimOptions()): SimResult {
  const { config, player, maxSeconds } = opts;
  let s = opts.initial ?? createInitialState(config);
  let t = 0;
  const firsts: Record<string, number> = {};
  const events: SimEvent[] = [];
  const snapshots: Snapshot[] = [];
  const checkpoints = [...opts.checkpoints].filter((c) => c <= maxSeconds).sort((a, b) => a - b);
  let nextCheckpoint = 0;
  let purchases = 0;
  /** Fractional parts from hand repairs not yet on the shelf. */
  const handParts: Record<string, number> = {};
  /** Fractional hand repairs not yet counted. */
  let handRepairCarry = 0;
  const random = seeded(1);
  // The item worth the most hours of income per screw (an income boost adds multiplier − 1).
  const spend = opts.spend ?? 'none';
  const worth = (b: (typeof config.boosts.items)[number]) =>
    (b.kind === 'warp' ? b.hours : (b.minutes / 60) * (config.boosts.incomeMultiplier - 1)) / b.cost;
  const spendItem =
    spend === 'none'
      ? undefined
      : config.boosts.items.filter((b) => (spend === 'warp' ? b.kind === 'warp' : b.kind === 'income')).sort((a, b) => worth(b) - worth(a))[0];
  let spent = 0;

  // Lifetime-earnings thresholds to time exactly (reputation 1, mall kiosk cost).
  const lifetimeMarks: { key: string; value: number }[] = [
    { key: 'reputation-1', value: config.prestige.divisor * Math.max(1, config.prestige.minimumReputationToOffer) ** 2 },
  ];
  for (const l of config.locations) {
    if (l.unlockCost > 0) lifetimeMarks.push({ key: `earned:${l.id}`, value: l.unlockCost });
  }
  if (opts.stopAtLifetime !== undefined) lifetimeMarks.push({ key: 'peak', value: opts.stopAtLifetime });
  // First run: when the game starts suggesting a sale ("first prestige worth it").
  if (!opts.initial) {
    lifetimeMarks.push({ key: 'sale-suggested', value: earningsForReputation(config.prestige.firstSuggestedReputation, config) });
  }
  const stopped = () => firsts['peak'] !== undefined;

  const mark = (key: string, label: string, at = t) => {
    if (firsts[key] !== undefined) return;
    firsts[key] = at;
    events.push({ t: at, key, label });
  };

  const snapshot = () => {
    const technicians: Record<string, number> = {};
    for (const [id, d] of Object.entries(s.devices)) technicians[id] = d.technicians;
    snapshots.push({
      t,
      coins: s.coins,
      incomePerSecond: effectiveRate(s, player, config),
      lifetimeEarnings: s.lifetimeEarnings,
      technicians,
      goldenScrews: s.goldenScrews,
    });
  };

  /** Advance dt seconds of play (passive income via the real tick + player earnings). */
  const advanceRaw = (dt: number) => {
    if (dt <= 0) return;
    const rate = effectiveRate(s, player, config);
    for (const m of lifetimeMarks) {
      if (firsts[m.key] === undefined && s.lifetimeEarnings + rate * dt >= m.value && rate > 0) {
        mark(m.key, `lifetime earnings reach ${m.value}`, t + Math.max(0, (m.value - s.lifetimeEarnings) / rate));
      }
    }
    const { rate: byHand, handDevice } = playerActivity(s, player, config);
    s = tick(s, dt, { boostedDeviceId: robotBench(s, config) }, config);
    s = earn(s, byHand * dt);
    // Hand repairs drop parts at the expected rate (fractions carried until whole).
    if (handDevice) {
      const d = config.devices.find((x) => x.id === handDevice)!;
      const repairs = dt / d.repairTimeSeconds;
      handRepairCarry += repairs;
      const done = Math.floor(handRepairCarry);
      handRepairCarry -= done;
      s = { ...s, handRepairs: s.handRepairs + done };
      for (const part of d.salvage) handParts[part] = (handParts[part] ?? 0) + (repairs * config.salvage.handDropChance) / d.salvage.length;
      const rare = rarePart(config);
      if (rare) handParts[rare] = (handParts[rare] ?? 0) + repairs * config.salvage.rareDropChance;
      const whole: Record<string, number> = {};
      for (const [part, x] of Object.entries(handParts)) {
        whole[part] = Math.floor(x);
        handParts[part] = x - whole[part]!;
      }
      s = addParts(s, whole);
    }
    t += dt;
    // Gadgets cost no coins: build each as soon as its parts are on the shelf.
    for (const g of config.gadgets) {
      const next = craftGadget(s, g.id, config);
      if (next !== s) {
        s = next;
        mark(`gadget:${g.id}`, `crafted ${g.name}`);
      }
    }
    claim();
    screws(handDevice !== null);
  };

  /**
   * Golden screws, like a player who checks the board: run milestones pay, finished orders are
   * handed in, and fix-by-hand orders are swapped away while the player isn't repairing by hand.
   */
  const screws = (repairingByHand: boolean) => {
    s = claimRunMilestones(s, config).state;
    s = fillOrders(s, random, config);
    for (const o of [...s.orders]) {
      if (isOrderDone(s, o)) s = claimOrder(s, o.id, random, config);
      else if (o.kind === 'hand-repairs' && !repairingByHand) s = swapOrder(s, o.id, random, config);
    }
    if (spendItem && boostBlock(s, spendItem, config) === null && (spendItem.kind === 'warp' || s.incomeBoostSeconds === 0)) {
      s = buyBoost(s, spendItem.id, config);
      mark(`spent:${spendItem.id}`, `bought ${spendItem.id}`);
      spent++;
    }
  };

  /** Award achievements as the real game does after every change. */
  const claim = () => {
    const r = claimAchievements(s, config);
    s = r.state;
    for (const id of r.earned) mark(`achievement:${id}`, `achievement ${id}`);
  };

  /** Advance, stopping at checkpoints to snapshot. */
  const advance = (dt: number) => {
    const end = t + dt;
    while (nextCheckpoint < checkpoints.length && checkpoints[nextCheckpoint]! <= end) {
      while (checkpoints[nextCheckpoint]! - t > MAX_STEP_SECONDS) advanceRaw(MAX_STEP_SECONDS);
      advanceRaw(checkpoints[nextCheckpoint]! - t);
      snapshot();
      nextCheckpoint++;
    }
    while (end - t > MAX_STEP_SECONDS) advanceRaw(MAX_STEP_SECONDS);
    advanceRaw(end - t);
  };

  /** Buy now (topping up a few ms if float rounding leaves us a hair short) and record firsts. */
  const buy = (option: Option) => {
    let next = option.apply(s);
    // Top up: float rounding can leave a hair short, and an income boost running out during the
    // wait makes the real wait longer than planned.
    for (let i = 0; next === s && i < 1000; i++) {
      const rate = effectiveRate(s, player, config);
      advance(Math.max(0.01, rate > 0 ? (option.cost - s.coins) / rate : 0.01));
      next = option.apply(s);
    }
    if (next === s) throw new Error(`Simulation stuck: could not afford "${option.label}"`);
    s = next;
    claim();
    purchases++;
    mark('first-purchase', `first purchase: ${option.label}`);
    if (option.key.startsWith('tool:') || option.key.startsWith('manager:')) mark(option.key, option.label);
    if (option.key.startsWith('tech:') || (option.key.startsWith('unlock:') && player !== 'goal')) {
      mark('first-technician', 'first technician hired');
    }
    for (const d of config.devices) {
      if (d.unlockCost > 0 && s.devices[d.id]!.unlocked) mark(`device:${d.id}`, `${d.name} unlocked`);
    }
    for (const l of config.locations) {
      if (l.unlockCost > 0 && s.locations[l.id]!.unlocked) mark(`location:${l.id}`, `${l.name} opened`);
    }
  };

  /** Greedy pick: lowest (time to afford + payback). */
  const greedyPick = () => {
    const rate = effectiveRate(s, player, config);
    const value = valueRate(s, player, config);
    let best: { option: Option; wait: number; score: number; gain: number } | null = null;
    for (const option of listOptions(s, config)) {
      const after = option.apply({ ...s, coins: Number.MAX_VALUE });
      const gain = valueRate(after, player, config) - value;
      if (!(gain > 0)) continue;
      const short = Math.max(0, option.cost - s.coins);
      const wait = short === 0 ? 0 : rate > 0 ? short / rate : Infinity;
      const score = wait + option.cost / gain;
      if (!best || score < best.score) best = { option, wait, score, gain };
    }
    return best;
  };

  let guard = 0;
  while (t < maxSeconds && !stopped() && guard++ < 2_000_000) {
    if (player === 'goal') {
      const goal = goalOption(s, config);
      if (goal) {
        if (goal.cost <= s.coins) {
          buy(goal);
          continue;
        }
        // Meanwhile, buy only what gets us to the goal sooner.
        const rate = effectiveRate(s, player, config);
        const without = (goal.cost - s.coins) / rate;
        let pick: Option | null = null;
        let bestTime = without;
        for (const option of listOptions(s, config)) {
          if (option.cost > s.coins || option.key === goal.key) continue;
          const after = option.apply(s);
          const gain = effectiveRate(after, player, config) - rate;
          if (!(gain > 0)) continue;
          const withIt = (goal.cost - after.coins) / (rate + gain);
          if (withIt < bestTime) {
            bestTime = withIt;
            pick = option;
          }
        }
        if (pick) {
          buy(pick);
          continue;
        }
        // Nothing helps right now: play on a little (cheaper helpers become affordable).
        const step = Math.max(0.01, Math.min(without, 10));
        if (t + step > maxSeconds) {
          advance(maxSeconds - t);
          break;
        }
        advance(step);
        continue;
      }
    }

    const best = greedyPick();
    if (!best || !Number.isFinite(best.wait)) break;
    if (t + best.wait > maxSeconds) {
      advance(maxSeconds - t);
      break;
    }
    advance(best.wait);
    buy(best.option);
  }

  while (nextCheckpoint < checkpoints.length && checkpoints[nextCheckpoint]! <= t) {
    snapshot();
    nextCheckpoint++;
  }

  return { firsts, events, snapshots, purchases, boostsBought: spent, final: s };
}

export interface PrestigeCheck {
  /** When run 1 sold (seconds of play). */
  saleAt: number;
  /** Run 1's earnings at the sale: the peak run 2 has to reach. */
  peak: number;
  /** Reputation the sale gave. */
  reputation: number;
  /** Seconds run 2 took to earn `peak` (undefined if it didn't within 2× saleAt). */
  run2Seconds: number | undefined;
  /** run2Seconds / saleAt: the target is pacingTargets.laterRunSpeedup. */
  ratio: number | undefined;
  /** When run 2 reaches the game's suggestion for its own sale (undefined if not within 7 days). */
  run2SuggestedSaleSeconds: number | undefined;
}

/**
 * Play a first run for `saleAt` seconds, sell to a chain, and time how long the second run
 * takes to earn as much as the first did ("reaches the first run's peak").
 */
export function prestigeCheck(saleAt: number, player: PlayerStyle = 'goal', config: EconomyConfig = economy): PrestigeCheck {
  const run1 = simulate(defaultSimOptions({ player, maxSeconds: saleAt, checkpoints: [], config }));
  const peak = run1.final.lifetimeEarnings;
  const sold = sellToChain(run1.final, config);
  const run2 = simulate(
    defaultSimOptions({ player, maxSeconds: saleAt * 2, checkpoints: [], config, initial: sold, stopAtLifetime: peak }),
  );
  const run2Seconds = run2.firsts['peak'];
  // Run 2's own suggested sale: its earnings must lift reputation by suggestedGain.
  const target = earningsForReputation(sold.reputation + suggestedGain(sold, config), config) - sold.totalEarnings;
  const run2Long = simulate(
    defaultSimOptions({ player, maxSeconds: 7 * 86400, checkpoints: [], config, initial: sold, stopAtLifetime: target }),
  );
  return {
    saleAt,
    peak,
    reputation: sold.reputation,
    run2Seconds,
    ratio: run2Seconds === undefined ? undefined : run2Seconds / saleAt,
    run2SuggestedSaleSeconds: run2Long.firsts['peak'],
  };
}
