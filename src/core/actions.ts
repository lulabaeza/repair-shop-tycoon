/**
 * Player actions. Each returns a new state, or the *same* state object when the action
 * can't happen (locked, can't afford, bad amount). Nothing bad ever happens on a wrong action.
 */
import { economy, getTool, type EconomyConfig } from './config';
import {
  canUnlockDevice,
  canUnlockLocation,
  deviceUnlockCost,
  locationUnlockCost,
  managerCost,
  manualRepairPayout,
  maxAffordableTechnicians,
  technicianCost,
} from './economy';
import { getDeviceState, getLocationState, type GameState } from './state';

/** Add earned coins (counts toward this run's and all-time earnings). */
export function earn(state: GameState, amount: number): GameState {
  if (!(amount > 0)) return state;
  return {
    ...state,
    coins: state.coins + amount,
    lifetimeEarnings: state.lifetimeEarnings + amount,
    totalEarnings: state.totalEarnings + amount,
  };
}

function spend(state: GameState, cost: number): GameState {
  // Guard tiny float drift so "exactly enough" never leaves -0.0000001 coins.
  return { ...state, coins: Math.max(0, state.coins - cost) };
}

export type BuyAmount = number | 'max';

/** Hire technicians for an unlocked device. `amount` is a count (1, 10, …) or 'max'. */
export function buyTechnicians(
  state: GameState,
  deviceId: string,
  amount: BuyAmount,
  config: EconomyConfig = economy,
): GameState {
  const ds = getDeviceState(state, deviceId);
  if (!ds.unlocked) return state;
  const k = amount === 'max' ? maxAffordableTechnicians(deviceId, ds.technicians, state.coins, config) : amount;
  if (!Number.isInteger(k) || k <= 0) return state;
  const cost = technicianCost(deviceId, ds.technicians, k, config);
  if (cost > state.coins) return state;
  const next = spend(state, cost);
  return { ...next, devices: { ...next.devices, [deviceId]: { ...ds, technicians: ds.technicians + k } } };
}

export function unlockDevice(state: GameState, deviceId: string, config: EconomyConfig = economy): GameState {
  if (!canUnlockDevice(state, deviceId, config)) return state;
  const cost = deviceUnlockCost(deviceId, config);
  if (cost > state.coins) return state;
  const next = spend(state, cost);
  const ds = getDeviceState(next, deviceId);
  return { ...next, devices: { ...next.devices, [deviceId]: { ...ds, unlocked: true } } };
}

export function unlockLocation(state: GameState, locationId: string, config: EconomyConfig = economy): GameState {
  const ls = getLocationState(state, locationId);
  if (!canUnlockLocation(state, locationId, config)) return state;
  const cost = locationUnlockCost(locationId, config);
  if (cost > state.coins) return state;
  const next = spend(state, cost);
  return { ...next, locations: { ...next.locations, [locationId]: { ...ls, unlocked: true } } };
}

/** Hire the manager of an open location (once). Managed locations keep earning while the game is closed. */
export function hireManager(state: GameState, locationId: string, config: EconomyConfig = economy): GameState {
  if (!getLocationState(state, locationId).unlocked || state.managers[locationId]) return state;
  const cost = managerCost(locationId, config);
  if (cost > state.coins) return state;
  const next = spend(state, cost);
  return { ...next, managers: { ...next.managers, [locationId]: true } };
}

/** Go to another open location. */
export function travel(state: GameState, locationId: string): GameState {
  if (!getLocationState(state, locationId).unlocked || state.currentLocation === locationId) return state;
  return { ...state, currentLocation: locationId };
}

/** The player finished a hand repair of this device: pay out. Does nothing for a locked device. */
export function completeManualRepair(state: GameState, deviceId: string, config: EconomyConfig = economy): GameState {
  if (!getDeviceState(state, deviceId).unlocked) return state;
  const paid = earn(state, manualRepairPayout(state, deviceId, config));
  return {
    ...paid,
    handRepairs: paid.handRepairs + 1,
    deviceRepairs: { ...paid.deviceRepairs, [deviceId]: (paid.deviceRepairs[deviceId] ?? 0) + 1 },
  };
}

/** Buy a tool (once). */
export function buyTool(state: GameState, toolId: string, config: EconomyConfig = economy): GameState {
  const tool = getTool(toolId, config);
  if (state.tools[toolId] || tool.cost > state.coins) return state;
  const next = spend(state, tool.cost);
  return { ...next, tools: { ...next.tools, [toolId]: true } };
}
