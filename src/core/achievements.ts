/**
 * Achievements (docs/design.md: "small permanent bonuses"). Earned once, kept forever, also
 * across sales. Each adds its bonus to one income multiplier: 1 + sum of bonuses earned.
 */
import { economy, type AchievementConfig, type EconomyConfig } from './config';
import type { GameState } from './state';

/** Progress toward an achievement: `have` of `need` (need 1 for yes/no conditions). */
export interface AchievementProgress {
  have: number;
  need: number;
}

export function achievementProgress(state: GameState, a: AchievementConfig, config: EconomyConfig = economy): AchievementProgress {
  const c = a.condition;
  switch (c.kind) {
    case 'hand-repairs':
      return { have: state.handRepairs, need: c.count };
    case 'technicians': {
      let total = 0;
      for (const d of Object.values(state.devices)) total += d.technicians;
      return { have: total, need: c.count };
    }
    case 'location':
      return { have: state.locations[c.location]?.unlocked ? 1 : 0, need: 1 };
    case 'all-devices': {
      const have = config.devices.filter((d) => state.devices[d.id]?.unlocked).length;
      return { have, need: config.devices.length };
    }
    case 'gadgets':
      return { have: config.gadgets.filter((g) => state.gadgets[g.id]).length, need: c.count };
    case 'sold':
      return { have: state.timesSold, need: c.count };
    case 'total-earnings':
      return { have: state.totalEarnings, need: c.count };
  }
}

export function isAchievementMet(state: GameState, a: AchievementConfig, config: EconomyConfig = economy): boolean {
  const p = achievementProgress(state, a, config);
  return p.have >= p.need;
}

/**
 * Award every achievement whose condition is now met. Returns the same state (and no ids)
 * when nothing new was earned.
 */
export function claimAchievements(state: GameState, config: EconomyConfig = economy): { state: GameState; earned: string[] } {
  const earned: string[] = [];
  for (const a of config.achievements) {
    if (!state.achievements[a.id] && isAchievementMet(state, a, config)) earned.push(a.id);
  }
  if (earned.length === 0) return { state, earned };
  const achievements = { ...state.achievements };
  for (const id of earned) achievements[id] = true;
  return { state: { ...state, achievements }, earned };
}

/** 1 + the bonuses of every achievement earned. */
export function achievementMultiplier(state: GameState, config: EconomyConfig = economy): number {
  let m = 1;
  for (const a of config.achievements) if (state.achievements[a.id]) m += a.bonus;
  return m;
}

export function getAchievement(id: string, config: EconomyConfig = economy): AchievementConfig {
  const a = config.achievements.find((x) => x.id === id);
  if (!a) throw new Error(`Unknown achievement "${id}"`);
  return a;
}
