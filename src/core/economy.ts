/**
 * Economy formulas from docs/economy.md. Pure functions; every number comes from the config.
 */
import { economy, getDevice, getLocation, type DeviceConfig, type EconomyConfig } from './config';
import { getDeviceState, type GameState } from './state';

// ---------- technician costs ----------

/** Cost of buying `k` technicians when `owned` are already owned. bulkCost(n, k) = base * g^n * (g^k - 1) / (g - 1). */
export function bulkCost(baseCost: number, growth: number, owned: number, k: number): number {
  if (k <= 0) return 0;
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
    reputationMultiplier(state.reputation, config) *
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
  return getDevice(deviceId, config).payout * toolMultiplier(state, config) * reputationMultiplier(state.reputation, config);
}

/** Seconds for one technician repair cycle on this device (for visuals): faster with milestones, tools and boost. */
export function technicianCycleSeconds(
  state: GameState,
  deviceId: string,
  boosted = false,
  config: EconomyConfig = economy,
): number {
  const d = getDevice(deviceId, config);
  const ds = getDeviceState(state, deviceId);
  const boost = boosted ? config.global.manualTapBoostMultiplier : 1;
  return d.repairTimeSeconds / (milestoneMultiplier(ds.technicians, config) * toolMultiplier(state, config) * boost);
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

export function locationUnlockCost(locationId: string, config: EconomyConfig = economy): number {
  return getLocation(locationId, config).unlockCost;
}
