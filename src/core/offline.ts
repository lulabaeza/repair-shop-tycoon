/**
 * Offline earnings (docs/economy.md):
 *   offlineSeconds = min(now - lastSavedAt, offlineCapHours * 3600)
 *   earned = sum over locations with a manager of (location income/s * offlineSeconds * offlineEfficiency)
 * Pure: the caller passes the clock. Income is constant while away (nothing is bought), so
 * this is exact and matches what the same time would have earned with the game open.
 */
import { earn } from './actions';
import { economy, type EconomyConfig } from './config';
import { countTechnicianRepairs, locationIncomePerSecond, technicianCycleSeconds } from './economy';
import type { GameState } from './state';
import { benchSalvage, countFinds } from './workshop';

export interface OfflineResult {
  /** Real time away (ms clock difference, in seconds; 0 if the clock went backwards). */
  awaySeconds: number;
  /** Seconds that earned (away time, capped). */
  seconds: number;
  /** True when the away time was longer than the cap. */
  capped: boolean;
  /** The clock is earlier than the last save (manual clock change, timezone trickery). */
  clockWentBack: boolean;
  earned: number;
  /** Technician repairs done in managed locations while away (for the welcome-back modal). */
  repairs: number;
  /** At least one open location has a manager. */
  anyManager: boolean;
  /** Parts the benches of managed locations set aside while away, by part id. */
  parts: Record<string, number>;
}

/** Benches keep salvaging while away only where a manager is on duty. */
function managedDevice(state: GameState, config: EconomyConfig): (deviceId: string) => boolean {
  return (deviceId) => {
    const location = config.devices.find((d) => d.id === deviceId)?.location ?? '';
    return state.managers[location] === true && state.locations[location]?.unlocked === true;
  };
}

export function offlineCapSeconds(config: EconomyConfig = economy): number {
  return config.global.offlineCapHours * 3600;
}

export function computeOffline(
  state: GameState,
  lastSavedAt: number,
  now: number,
  config: EconomyConfig = economy,
): OfflineResult {
  const anyManager = config.locations.some((l) => state.managers[l.id] && state.locations[l.id]?.unlocked);
  const rawSeconds = (now - lastSavedAt) / 1000;
  if (!Number.isFinite(rawSeconds) || rawSeconds < 0) {
    return { awaySeconds: 0, seconds: 0, capped: false, clockWentBack: rawSeconds < 0, earned: 0, repairs: 0, anyManager, parts: {} };
  }
  // The income boost is paused while the game is closed, so it doesn't count here.
  state = { ...state, incomeBoostSeconds: 0 };
  const cap = offlineCapSeconds(config);
  const seconds = Math.min(rawSeconds, cap);
  let rate = 0;
  let repairs = 0;
  for (const l of config.locations) {
    if (!state.managers[l.id] || !state.locations[l.id]?.unlocked) continue;
    rate += locationIncomePerSecond(state, l.id, config);
    for (const d of config.devices) {
      const ds = state.devices[d.id];
      if (d.location !== l.id || !ds?.unlocked || ds.technicians <= 0) continue;
      repairs += (ds.technicians * seconds) / technicianCycleSeconds(state, d.id, false, config);
    }
  }
  return {
    awaySeconds: rawSeconds,
    seconds,
    capped: rawSeconds > cap,
    clockWentBack: false,
    earned: rate * seconds * config.global.offlineEfficiency,
    repairs: Math.floor(repairs * config.global.offlineEfficiency),
    anyManager,
    parts: countFinds(benchSalvage(state, seconds, managedDevice(state, config), config).finds),
  };
}

/**
 * Add offline earnings and bench salvage to the state. Away time counts as play time (it's
 * still this run). Must get the state the result was computed from (salvage is recomputed
 * from it, deterministically).
 */
export function applyOffline(state: GameState, result: OfflineResult, config: EconomyConfig = economy): GameState {
  if (result.seconds <= 0) return state;
  const managed = managedDevice(state, config);
  const salvaged = benchSalvage(state, result.seconds, managed, config).state;
  const counted = countTechnicianRepairs(salvaged, result.seconds, { include: managed, scale: config.global.offlineEfficiency }, config);
  const next = earn(counted, result.earned);
  return { ...next, playTimeSeconds: next.playTimeSeconds + result.seconds };
}
