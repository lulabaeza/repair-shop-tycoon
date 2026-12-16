/**
 * Economy formulas from docs/economy.md. Pure functions; every number comes from the config.
 */
import { economy, getDevice, getLocation, type DeviceConfig, type EconomyConfig } from './config';
import { achievementMultiplier } from './achievements';
import { decorMultiplier } from './decor';
import { getDeviceState, type GameState } from './state';

// ---------- technician costs ----------

/** Cost of buying `k` technicians when `owned` are already owned. bulkCost(n, k) = base * g^n * (g^k - 1) / (g - 1). */
export function bulkCost(baseCost: number, growth: number, owned: number, k: number): number {
  if (k <= 0) return 0;
  // Exact for a single purchase (the closed form drifts: 15 at growth 1.2 gave 14.999â€¦, shown as "14").
  if (k === 1) return nextCost(baseCost, growth, owned);
  return (baseCost * growth ** owned * (growth ** k - 1)) / (growth - 1);
}

/** Cost of the next single technician (the (owned+1)-th purchase): base * g^owned. */
export function nextCost(baseCost: number, growth: number, owned: number): number {
  return baseCost * growth ** owned;
}

/** Largest k with bulkCost(owned, k) <= coins. Closed form, then nudged to absorb float error. */
export function maxAffordable(baseCost: number, growth: number, owned: number, coins: number): number {
  const first = nextCost(baseCost, growth, owned);
  if (!(coins >= first)) return 0;
  let k = Math.floor(Math.log((coins * (growth - 1)) / first + 1) / Math.log(growth));
  k = Math.max(0, k);
  while (bulkCost(baseCost, growth, owned, k + 1) <= coins) k++;
  while (k > 0 && bulkCost(baseCost, growth, owned, k) > coins) k--;
  return k;
}

export function technicianCost(
  deviceId: string,
  owned: number,
  amount: number,
  config: EconomyConfig = economy,
): number {
  const d = getDevice(deviceId, config);
  return bulkCost(d.technicianBaseCost, config.global.costGrowthPerPurchase, owned, amount);
}

export function maxAffordableTechnicians(
  deviceId: string,
  owned: number,
  coins: number,
  config: EconomyConfig = economy,
): number {
  const d = getDevice(deviceId, config);
  return maxAffordable(d.technicianBaseCost, config.global.costGrowthPerPurchase, owned, coins);
}

// ---------- milestones ----------

/** Number of milestone thresholds reached with `count` technicians. */
export function milestonesReached(count: number, config: EconomyConfig = economy): number {
  return config.global.milestoneThresholds.filter((t) => count >= t).length;
}

/** Speed multiplier from milestones: doubles (milestoneSpeedMultiplier) at each threshold reached. */
export function milestoneMultiplier(count: number, config: EconomyConfig = economy): number {
  return config.global.milestoneSpeedMultiplier ** milestonesReached(count, config);
}

/** The next threshold to reach, or null when all are reached. */
export function nextMilestone(count: number, config: EconomyConfig = economy): number | null {
  return config.global.milestoneThresholds.find((t) => count < t) ?? null;
}

// ---------- income ----------

/** Product of all owned tools' multipliers (1 with none). */
export function toolMultiplier(state: GameState, config: EconomyConfig = economy): number {
  let m = 1;
  for (const t of config.tools) if (state.tools[t.id]) m *= t.multiplier;
  return m;
}

/** Crafted gadgets that boost this device: its own gadget times any shop-wide ones (1 with none). */
export function gadgetMultiplier(state: GameState, deviceId: string, config: EconomyConfig = economy): number {
  let m = 1;
  for (const g of config.gadgets) {
    if (!state.gadgets[g.id]) continue;
    if (g.effect.kind === 'all') m *= g.effect.multiplier;
    else if (g.effect.kind === 'device' && g.effect.device === deviceId) m *= g.effect.multiplier;
  }
  return m;
}

/** Manager perk: 1 + incomeBonus when the location has a manager, else 1. */
export function managerMultiplier(state: GameState, locationId: string, config: EconomyConfig = economy): number {
  return state.managers[locationId] ? 1 + (config.managers.incomeBonus[locationId] ?? 0) : 1;
}

/** × incomeMultiplier while an income boost runs, else 1. */
export function boostMultiplier(state: GameState, config: EconomyConfig = economy): number {
  return state.incomeBoostSeconds > 0 ? config.boosts.incomeMultiplier : 1;
}

export function reputationMultiplier(reputation: number, config: EconomyConfig = economy): number {
  return 1 + reputation * config.prestige.incomeBonusPerPoint;
}

/** Coins per second for one device type from its technicians. `boosted` = player tapping that bench. */
export function deviceIncomePerSecond(
  state: GameState,
  deviceId: string,
  options: { boosted?: boolean } = {},
  config: EconomyConfig = economy,
): number {
  const ds = getDeviceState(state, deviceId);
  if (!ds.unlocked || ds.technicians <= 0) return 0;
  const d = getDevice(deviceId, config);
  const boost = options.boosted ? config.global.manualTapBoostMultiplier : 1;
  return (
    (d.payout / d.repairTimeSeconds) *
    ds.technicians *
    milestoneMultiplier(ds.technicians, config) *
    toolMultiplier(state, config) *
    gadgetMultiplier(state, deviceId, config) *
    managerMultiplier(state, d.location, config) *
    reputationMultiplier(state.reputation, config) *
    achievementMultiplier(state, config) *
    decorMultiplier(state, d.location, config) *
    boostMultiplier(state, config) *
    boost
  );
}

/** Passive coins per second from the devices of one location (no boost). */
export function locationIncomePerSecond(state: GameState, locationId: string, config: EconomyConfig = economy): number {
  let total = 0;
  for (const d of config.devices) if (d.location === locationId) total += deviceIncomePerSecond(state, d.id, {}, config);
  return total;
}

export function managerCost(locationId: string, config: EconomyConfig = economy): number {
  const cost = config.managers.costPerLocation[locationId];
  if (cost === undefined) throw new Error(`No manager cost for location "${locationId}"`);
  return cost;
}

/** Total passive coins per second across all devices. `boostedDeviceId` = the bench being tapped, if any. */
export function totalIncomePerSecond(
  state: GameState,
  boostedDeviceId: string | null = null,
  config: EconomyConfig = economy,
): number {
  let total = 0;
  for (const d of config.devices) {
    total += deviceIncomePerSecond(state, d.id, { boosted: d.id === boostedDeviceId }, config);
  }
  return total;
}

/** Coins from one hand-done repair of this device. Tools help hand repairs too. */
export function manualRepairPayout(state: GameState, deviceId: string, config: EconomyConfig = economy): number {
  const d = getDevice(deviceId, config);
  return (
    d.payout *
    toolMultiplier(state, config) *
    gadgetMultiplier(state, deviceId, config) *
    managerMultiplier(state, d.location, config) *
    reputationMultiplier(state.reputation, config) *
    achievementMultiplier(state, config) *
    decorMultiplier(state, d.location, config) *
    boostMultiplier(state, config)
  );
}

/** Seconds for one technician repair cycle on this device (for visuals): faster with milestones, tools, gadgets and boost. */
export function technicianCycleSeconds(
  state: GameState,
  deviceId: string,
  boosted = false,
  config: EconomyConfig = economy,
): number {
  const d = getDevice(deviceId, config);
  const ds = getDeviceState(state, deviceId);
  const boost = boosted ? config.global.manualTapBoostMultiplier : 1;
  return (
    d.repairTimeSeconds /
    (milestoneMultiplier(ds.technicians, config) * toolMultiplier(state, config) * gadgetMultiplier(state, deviceId, config) * boost)
  );
}

// ---------- unlock rules ----------

/** A device can be unlocked when it is still locked and its location is unlocked. */
export function canUnlockDevice(state: GameState, deviceId: string, config: EconomyConfig = economy): boolean {
  const d: DeviceConfig = getDevice(deviceId, config);
  return !getDeviceState(state, deviceId).unlocked && state.locations[d.location]?.unlocked === true;
}

export function deviceUnlockCost(deviceId: string, config: EconomyConfig = economy): number {
  return getDevice(deviceId, config).unlockCost;
}

/** Locations open in order: a closed one can be opened once every location before it is open. */
export function canUnlockLocation(state: GameState, locationId: string, config: EconomyConfig = economy): boolean {
  const index = config.locations.findIndex((l) => l.id === locationId);
  if (index < 0 || state.locations[locationId]?.unlocked) return false;
  return config.locations.slice(0, index).every((l) => state.locations[l.id]?.unlocked === true);
}

export function locationUnlockCost(locationId: string, config: EconomyConfig = economy): number {
  return getLocation(locationId, config).unlockCost;
}

/** Technician repairs per second on this device (0 without technicians). */
export function technicianRepairsPerSecond(
  state: GameState,
  deviceId: string,
  boosted = false,
  config: EconomyConfig = economy,
): number {
  const ds = getDeviceState(state, deviceId);
  if (!ds.unlocked || ds.technicians <= 0) return 0;
  return ds.technicians / technicianCycleSeconds(state, deviceId, boosted, config);
}

/**
 * Count `seconds` of technician repairs into the all-time per-device tally (orders read it).
 * `include` limits it to some devices (offline: managed locations only); `scale` = offline efficiency.
 */
export function countTechnicianRepairs(
  state: GameState,
  seconds: number,
  options: { boostedDeviceId?: string | null; include?: (deviceId: string) => boolean; scale?: number } = {},
  config: EconomyConfig = economy,
): GameState {
  if (!(seconds > 0)) return state;
  let next: Record<string, number> | null = null;
  for (const d of config.devices) {
    if (options.include && !options.include(d.id)) continue;
    const rate = technicianRepairsPerSecond(state, d.id, d.id === options.boostedDeviceId, config);
    if (rate <= 0) continue;
    next ??= { ...state.deviceRepairs };
    next[d.id] = (next[d.id] ?? 0) + rate * seconds * (options.scale ?? 1);
  }
  return next ? { ...state, deviceRepairs: next } : state;
}
