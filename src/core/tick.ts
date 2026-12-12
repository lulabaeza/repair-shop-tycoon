/**
 * Fixed-step simulation. Logic advances in TICK_SECONDS steps; rendering interpolates.
 * `tick` is exact for any dt because income is constant between purchases, so offline
 * earnings (M5) can call it once with a large dt.
 */
import { earn } from './actions';
import { economy, type EconomyConfig } from './config';
import { totalIncomePerSecond } from './economy';
import type { GameState } from './state';

/** Engine constant (not a balance number): logic ticks per second. */
export const TICKS_PER_SECOND = 10;
export const TICK_SECONDS = 1 / TICKS_PER_SECOND;
const EPSILON = 1e-9;

export interface TickOptions {
  /** Device whose bench the player is tapping (2x boost), if any. */
  boostedDeviceId?: string | null;
}

export function tick(
  state: GameState,
  dtSeconds: number,
  options: TickOptions = {},
  config: EconomyConfig = economy,
): GameState {
  if (!(dtSeconds > 0)) return state;
  const income = totalIncomePerSecond(state, options.boostedDeviceId ?? null, config) * dtSeconds;
  const next = earn(state, income);
  return { ...next, playTimeSeconds: next.playTimeSeconds + dtSeconds };
}

export interface FixedStepResult {
  state: GameState;
  /** Leftover real time (< TICK_SECONDS) to carry into the next frame. */
  accumulator: number;
  /** 0..1 progress into the next tick, for render interpolation. */
  alpha: number;
  steps: number;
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
  // Tolerance so frame-time float drift (60 x 1/60 = 0.9999…) never drops a tick.
  while (acc >= TICK_SECONDS - EPSILON && steps < maxSteps) {
    s = tick(s, TICK_SECONDS, options, config);
    acc = Math.max(0, acc - TICK_SECONDS);
    steps++;
  }
  if (steps === maxSteps) acc = Math.min(acc, TICK_SECONDS);
  return { state: s, accumulator: acc, alpha: Math.min(1, acc / TICK_SECONDS), steps };
}
