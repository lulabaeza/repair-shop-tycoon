/**
 * Headless balance simulation (docs/economy.md, "Balance check").
 * Plays the game with a greedy strategy using the real core logic.
 *
 * Model:
 * - Time advances event to event: income is constant between purchases, so `tick` with a
 *   large dt is exact.
 * - Player styles:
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
import { buyTechnicians, buyTool, earn, unlockDevice, unlockLocation } from '../src/core/actions';
import { economy, type EconomyConfig } from '../src/core/config';
import {
  deviceIncomePerSecond,
  deviceUnlockCost,
  locationUnlockCost,
  manualRepairPayout,
  technicianCost,
  totalIncomePerSecond,
} from '../src/core/economy';
import { createInitialState, type GameState } from '../src/core/state';
import { tick } from '../src/core/tick';

export type PlayerStyle = 'active' | 'no-boost' | 'idle';

export interface SimOptions {
  player: PlayerStyle;
  maxSeconds: number;
  /** Times (seconds) at which to record a snapshot. */
  checkpoints: number[];
  config: EconomyConfig;
}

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
}

export interface SimResult {
  /** First time each key happened, in seconds. */
  firsts: Record<string, number>;
  events: SimEvent[];
  snapshots: Snapshot[];
  purchases: number;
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

/** Extra coins/s the player earns by hand (hand repairs or bench boost), per the model above. */
export function playerRate(s: GameState, player: PlayerStyle, config: EconomyConfig): number {
  if (player === 'idle' && hasAnyTechnician(s)) return 0;
  let best = 0;
  for (const d of config.devices) {
    if (!s.devices[d.id]?.unlocked) continue;
    best = Math.max(best, manualRepairPayout(s, d.id, config) / d.repairTimeSeconds);
    if (player === 'active') {
      const passive = deviceIncomePerSecond(s, d.id, {}, config);
      best = Math.max(best, passive * (config.global.manualTapBoostMultiplier - 1));
    }
  }
  return best;
}

export function effectiveRate(s: GameState, player: PlayerStyle, config: EconomyConfig): number {
  return totalIncomePerSecond(s, null, config) + playerRate(s, player, config);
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

export function simulate(opts: SimOptions = defaultSimOptions()): SimResult {
  const { config, player, maxSeconds } = opts;
  let s = createInitialState(config);
  let t = 0;
  const firsts: Record<string, number> = {};
  const events: SimEvent[] = [];
  const snapshots: Snapshot[] = [];
  const checkpoints = [...opts.checkpoints].filter((c) => c <= maxSeconds).sort((a, b) => a - b);
  let nextCheckpoint = 0;
  let purchases = 0;

  // Lifetime-earnings thresholds to time exactly (reputation 1, mall kiosk cost).
  const lifetimeMarks: { key: string; value: number }[] = [
    { key: 'reputation-1', value: config.prestige.divisor * Math.max(1, config.prestige.minimumReputationToOffer) ** 2 },
  ];
  for (const l of config.locations) {
    if (l.unlockCost > 0) lifetimeMarks.push({ key: `earned:${l.id}`, value: l.unlockCost });
  }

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
    const byHand = playerRate(s, player, config);
    s = tick(s, dt, {}, config);
    s = earn(s, byHand * dt);
    t += dt;
  };

  /** Advance, stopping at checkpoints to snapshot. */
  const advance = (dt: number) => {
    const end = t + dt;
    while (nextCheckpoint < checkpoints.length && checkpoints[nextCheckpoint]! <= end) {
      advanceRaw(checkpoints[nextCheckpoint]! - t);
      snapshot();
      nextCheckpoint++;
    }
    advanceRaw(end - t);
  };

  let guard = 0;
  while (t < maxSeconds && guard++ < 1_000_000) {
    const rate = effectiveRate(s, player, config);
    const value = valueRate(s, player, config);
    let best: { option: Option; wait: number; score: number } | null = null;
    for (const option of listOptions(s, config)) {
      const after = option.apply({ ...s, coins: Number.MAX_VALUE });
      const gain = valueRate(after, player, config) - value;
      if (!(gain > 0)) continue;
      const short = Math.max(0, option.cost - s.coins);
      const wait = short === 0 ? 0 : rate > 0 ? short / rate : Infinity;
      const score = wait + option.cost / gain;
      if (!best || score < best.score) best = { option, wait, score };
    }
    if (!best || !Number.isFinite(best.wait)) break;

    if (t + best.wait > maxSeconds) {
      advance(maxSeconds - t);
      break;
    }
    advance(best.wait);
    let next = best.option.apply(s);
    // Float rounding can leave us a hair short: top up with a few ms of play.
    for (let i = 0; next === s && i < 10; i++) {
      advance(0.01);
      next = best.option.apply(s);
    }
    if (next === s) throw new Error(`Simulation stuck: could not afford "${best.option.label}"`);
    s = next;
    purchases++;

    mark('first-purchase', `first purchase: ${best.option.label}`);
    if (best.option.key.startsWith('tool:')) mark(best.option.key, best.option.label);
    if (best.option.key.startsWith('tech:') || best.option.key.startsWith('unlock:')) {
      mark('first-technician', 'first technician hired');
    }
    if (best.option.key.startsWith('unlock:')) {
      const id = best.option.key.slice('unlock:'.length);
      mark(`device:${id}`, best.option.label);
    }
    for (const l of config.locations) {
      if (l.unlockCost > 0 && s.locations[l.id]!.unlocked) mark(`location:${l.id}`, `${l.name} opened`);
    }
  }

  while (nextCheckpoint < checkpoints.length && checkpoints[nextCheckpoint]! <= t) {
    snapshot();
    nextCheckpoint++;
  }

  return { firsts, events, snapshots, purchases, final: s };
}
