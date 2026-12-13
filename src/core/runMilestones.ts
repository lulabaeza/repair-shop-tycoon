/**
 * Run milestones (M10): coins earned in this run (since the last sale) pay golden screws at
 * each threshold, again every run, so starting over feels rewarding. The fastest time to each
 * is kept as a personal best. There's no clock to beat: a slow run just doesn't set a record.
 */
import { economy, type EconomyConfig, type RunMilestoneConfig } from './config';
import type { GameState } from './state';

export interface RunMilestoneReached {
  id: string;
  reward: number;
  /** Seconds of play in this run when it was reached. */
  seconds: number;
  /** The best time before this one (undefined the first time). */
  previousBest: number | undefined;
}

/**
 * Pay out every milestone this run has passed. `recordTimes: false` (an old save loading)
 * still pays, but sets no record: the run time it was really reached at is unknown.
 */
export function claimRunMilestones(
  state: GameState,
  config: EconomyConfig = economy,
  recordTimes = true,
): { state: GameState; reached: RunMilestoneReached[] } {
  const reached: RunMilestoneReached[] = [];
  for (const m of config.runMilestones) {
    if (state.runMilestones[m.id] || state.lifetimeEarnings < m.earnings) continue;
    reached.push({ id: m.id, reward: m.reward, seconds: state.playTimeSeconds, previousBest: state.bestRunTimes[m.id] });
  }
  if (reached.length === 0) return { state, reached };
  const runMilestones = { ...state.runMilestones };
  const bestRunTimes = { ...state.bestRunTimes };
  let screws = state.goldenScrews;
  for (const r of reached) {
    runMilestones[r.id] = true;
    screws += r.reward;
    if (recordTimes && (r.previousBest === undefined || r.seconds < r.previousBest)) bestRunTimes[r.id] = r.seconds;
  }
  return { state: { ...state, runMilestones, bestRunTimes, goldenScrews: screws }, reached };
}

/** The next milestone of this run, or null when all are reached. */
export function nextRunMilestone(state: GameState, config: EconomyConfig = economy): RunMilestoneConfig | null {
  return config.runMilestones.find((m) => !state.runMilestones[m.id]) ?? null;
}

export function getRunMilestone(id: string, config: EconomyConfig = economy): RunMilestoneConfig {
  const m = config.runMilestones.find((x) => x.id === id);
  if (!m) throw new Error(`Unknown run milestone "${id}"`);
  return m;
}

/**
 * The welcome-back gift: golden screws for coming back after a real break. No streaks, no
 * "come back tomorrow": tomorrow or next week gives the same.
 */
export function welcomeGift(awaySeconds: number, config: EconomyConfig = economy): number {
  const g = config.goldenScrews;
  return awaySeconds >= g.welcomeGiftMinAwayHours * 3600 ? g.welcomeGiftScrews : 0;
}
