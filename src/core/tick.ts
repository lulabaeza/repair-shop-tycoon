/**
 * Fixed-step simulation. Logic advances in TICK_SECONDS steps; rendering interpolates.
 * `tick` is exact for any dt because income and bench salvage are constant between
 * purchases, so offline earnings can call it once with a large dt.
 */
import { earn } from './actions';
import { economy, type EconomyConfig } from './config';
import { countTechnicianRepairs, totalIncomePerSecond } from './economy';
import type { GameState } from './state';
import { benchSalvage, type SalvageFind } from './workshop';

/** Engine constant (not a balance number): logic ticks per second. */
export const TICKS_PER_SECOND = 10;
export const TICK_SECONDS = 1 / TICKS_PER_SECOND;
const EPSILON = 1e-9;

export interface TickOptions {
  /** Device whose bench is being tapped (2x boost), if any. */
  boostedDeviceId?: string | null;
}

/** One step: income, play time and bench salvage. Also returns the parts benches set aside. */
export function tickDetailed(
  state: GameState,
  dtSeconds: number,
  options: TickOptions = {},
  config: EconomyConfig = economy,
): { state: GameState; finds: SalvageFind[] } {
  if (!(dtSeconds > 0)) return { state, finds: [] };
  // The income boost runs out part-way: tick up to that moment boosted, the rest without.
  if (state.incomeBoostSeconds > 0 && dtSeconds > state.incomeBoostSeconds) {
    const first = tickDetailed(state, state.incomeBoostSeconds, options, config);
    const rest = tickDetailed(first.state, dtSeconds - state.incomeBoostSeconds, options, config);
    return { state: rest.state, finds: [...first.finds, ...rest.finds] };
  }
  const income = totalIncomePerSecond(state, options.boostedDeviceId ?? null, config) * dtSeconds;
  const earned = countTechnicianRepairs(earn(state, income), dtSeconds, { boostedDeviceId: options.boostedDeviceId ?? null }, config);
  const salvaged = benchSalvage(earned, dtSeconds, undefined, config);
  return {
    state: {
      ...salvaged.state,
      playTimeSeconds: state.playTimeSeconds + dtSeconds,
      incomeBoostSeconds: Math.max(0, state.incomeBoostSeconds - dtSeconds),
    },
    finds: salvaged.finds,
  };
}

export function tick(
  state: GameState,
  dtSeconds: number,
  options: TickOptions = {},
  config: EconomyConfig = economy,
): GameState {
  return tickDetailed(state, dtSeconds, options, config).state;
}

export interface FixedStepResult {
  state: GameState;
  /** Leftover real time (< TICK_SECONDS) to carry into the next frame. */
  accumulator: number;
  /** 0..1 progress into the next tick, for render interpolation. */
  alpha: number;
  steps: number;
  /** Parts benches set aside during these steps. */
  finds: SalvageFind[];
}

/**
 * Advance by real elapsed time in fixed ticks. Long gaps (tab hidden) are capped at
 * `maxSteps`; offline earnings handle real absences separately.
 */
export function stepFixed(
  state: GameState,
  accumulator: number,
  elapsedSeconds: number,
  options: TickOptions = {},
  maxSteps = TICKS_PER_SECOND * 5,
  config: EconomyConfig = economy,
): FixedStepResult {
  let acc = accumulator + Math.max(0, elapsedSeconds);
  let s = state;
  let steps = 0;
  const finds: SalvageFind[] = [];
  // Tolerance so frame-time float drift (60 x 1/60 = 0.9999…) never drops a tick.
  while (acc >= TICK_SECONDS - EPSILON && steps < maxSteps) {
    const r = tickDetailed(s, TICK_SECONDS, options, config);
    s = r.state;
    if (r.finds.length > 0) finds.push(...r.finds);
    acc = Math.max(0, acc - TICK_SECONDS);
    steps++;
  }
  if (steps === maxSteps) acc = Math.min(acc, TICK_SECONDS);
  return { state: s, accumulator: acc, alpha: Math.min(1, acc / TICK_SECONDS), steps, finds };
}
