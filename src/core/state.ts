/**
 * Game state: plain JSON-serialisable data. No class instances, no Maps, no DOM.
 * Logic functions take a state and return a new one; they never mutate their input.
 */
import { economy, type EconomyConfig } from './config';

export const SAVE_VERSION = 1;

export interface DeviceState {
  unlocked: boolean;
  technicians: number;
}

export interface LocationState {
  unlocked: boolean;
}

export interface GameState {
  saveVersion: number;
  coins: number;
  /** Total coins ever earned in this run (drives reputation in M8). */
  lifetimeEarnings: number;
  /** Seconds of simulated game time in this run (ticks, including offline catch-up later). */
  playTimeSeconds: number;
  /** Reputation from selling to a chain (M8). Kept across runs. */
  reputation: number;
  devices: Record<string, DeviceState>;
  locations: Record<string, LocationState>;
  /** Tools owned (bought once). */
  tools: Record<string, boolean>;
}

export function createInitialState(config: EconomyConfig = economy): GameState {
  const devices: Record<string, DeviceState> = {};
  for (const d of config.devices) devices[d.id] = { unlocked: d.unlockCost === 0, technicians: 0 };
  const locations: Record<string, LocationState> = {};
  for (const l of config.locations) locations[l.id] = { unlocked: l.unlockCost === 0 };
  const tools: Record<string, boolean> = {};
  for (const t of config.tools) tools[t.id] = false;
  return {
    saveVersion: SAVE_VERSION,
    coins: 0,
    lifetimeEarnings: 0,
    playTimeSeconds: 0,
    reputation: 0,
    devices,
    locations,
    tools,
  };
}

export function getDeviceState(state: GameState, id: string): DeviceState {
  const d = state.devices[id];
  if (!d) throw new Error(`Unknown device "${id}" in state`);
  return d;
}

export function getLocationState(state: GameState, id: string): LocationState {
  const l = state.locations[id];
  if (!l) throw new Error(`Unknown location "${id}" in state`);
  return l;
}
