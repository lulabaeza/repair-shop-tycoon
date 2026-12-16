/**
 * Game state: plain JSON-serialisable data. No class instances, no Maps, no DOM.
 * Logic functions take a state and return a new one; they never mutate their input.
 */
import { economy, type EconomyConfig, type OrderKind } from './config';

/** Bump when GameState's shape changes, and add a migration in save.ts. */
export const SAVE_VERSION = 9;

export interface DeviceState {
  unlocked: boolean;
  technicians: number;
}

export interface LocationState {
  unlocked: boolean;
}

/** A customer's big job on the order board (core/orders.ts). No deadline. */
export interface Order {
  /** Unique per save (from GameState.nextOrderId). */
  id: number;
  kind: OrderKind;
  /** For 'repair-device' orders. */
  device?: string;
  /** Size id from economy.json orders.sizes. */
  size: string;
  /** Repairs or coins to reach, counted from `start`. */
  target: number;
  /** The counter's value when the order arrived (all-time counters, so selling never breaks it). */
  start: number;
  /** Golden screws for finishing it (fixed when it arrives). */
  reward: number;
}

export interface GameState {
  saveVersion: number;
  coins: number;
  /** Coins earned in this run (since the last sale). */
  lifetimeEarnings: number;
  /** Coins earned across every run. Kept when selling; drives reputation. */
  totalEarnings: number;
  /** Seconds of simulated game time in this run (ticks, including offline catch-up). */
  playTimeSeconds: number;
  /** Reputation from selling to a chain. Kept across runs. */
  reputation: number;
  /** How many times the shop was sold to a chain. */
  timesSold: number;
  /** Repairs finished by hand in the close-up, across all runs. */
  handRepairs: number;
  /** Achievements earned (id → true). Kept across runs. */
  achievements: Record<string, boolean>;
  devices: Record<string, DeviceState>;
  locations: Record<string, LocationState>;
  /** Tools owned (bought once). */
  tools: Record<string, boolean>;
  /** Locations with a manager: they keep earning while the game is closed. */
  managers: Record<string, boolean>;
  /** The location the player is looking at: its scene, customers and workbench. */
  currentLocation: string;
  /** Salvaged parts on the workshop shelf, by part id. */
  parts: Record<string, number>;
  /** Gadgets crafted (each once). */
  gadgets: Record<string, boolean>;
  /**
   * Per device: bench salvage progress in parts (grows by 1 every benchSalvageSeconds while
   * staffed). The whole part says how many it set aside, which picks the next part in its list.
   */
  salvageProgress: Record<string, number>;
  /** Golden screws (earned by playing, never bought). Kept across runs. */
  goldenScrews: number;
  /** Repairs per device by anyone (hands and technicians; fractional), across all runs. */
  deviceRepairs: Record<string, number>;
  /** The order board. */
  orders: Order[];
  nextOrderId: number;
  /** Run milestones reached in this run (id → true). Reset when selling. */
  runMilestones: Record<string, boolean>;
  /** Fastest run time (seconds of play) to each run milestone. Kept across runs. */
  bestRunTimes: Record<string, number>;
  /** Seconds of play left on the income boost (0 = none). Only runs while the game is open. */
  incomeBoostSeconds: number;
  /** Decorations bought (id → true). Kept across runs. */
  decor: Record<string, boolean>;
  /** Themes owned (id → true); the default is always owned. Kept across runs. */
  themes: Record<string, boolean>;
  /** The theme the shop wears now. */
  theme: string;
}

/** The location every run starts in: the first one that is free. */
export function startingLocation(config: EconomyConfig = economy): string {
  return (config.locations.find((l) => l.unlockCost === 0) ?? config.locations[0]!).id;
}

export function createInitialState(config: EconomyConfig = economy): GameState {
  const devices: Record<string, DeviceState> = {};
  for (const d of config.devices) devices[d.id] = { unlocked: d.unlockCost === 0, technicians: 0 };
  const locations: Record<string, LocationState> = {};
  for (const l of config.locations) locations[l.id] = { unlocked: l.unlockCost === 0 };
  const tools: Record<string, boolean> = {};
  for (const t of config.tools) tools[t.id] = false;
  const managers: Record<string, boolean> = {};
  for (const l of config.locations) managers[l.id] = false;
  const parts: Record<string, number> = {};
  for (const p of config.salvage.parts) parts[p.id] = 0;
  const gadgets: Record<string, boolean> = {};
  for (const g of config.gadgets) gadgets[g.id] = false;
  const achievements: Record<string, boolean> = {};
  for (const a of config.achievements) achievements[a.id] = false;
  const salvageProgress: Record<string, number> = {};
  for (const d of config.devices) salvageProgress[d.id] = 0;
  const deviceRepairs: Record<string, number> = {};
  for (const d of config.devices) deviceRepairs[d.id] = 0;
  const runMilestones: Record<string, boolean> = {};
  for (const m of config.runMilestones) runMilestones[m.id] = false;
  const decor: Record<string, boolean> = {};
  for (const d of config.decor.items) decor[d.id] = false;
  const themes: Record<string, boolean> = {};
  for (const t of config.decor.themes) themes[t.id] = t.cost === 0;
  return {
    saveVersion: SAVE_VERSION,
    coins: 0,
    lifetimeEarnings: 0,
    totalEarnings: 0,
    playTimeSeconds: 0,
    reputation: 0,
    timesSold: 0,
    handRepairs: 0,
    achievements,
    devices,
    locations,
    tools,
    managers,
    currentLocation: startingLocation(config),
    parts,
    gadgets,
    salvageProgress,
    goldenScrews: 0,
    deviceRepairs,
    orders: [],
    nextOrderId: 1,
    runMilestones,
    bestRunTimes: {},
    incomeBoostSeconds: 0,
    decor,
    themes,
    theme: config.decor.themes[0]!.id,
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
