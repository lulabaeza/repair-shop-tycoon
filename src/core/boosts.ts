/**
 * Boosts (M11), bought with golden screws:
 *   income:  × incomeMultiplier on all income for `minutes` of play. The timer only runs while
 *            the game is open (offline earnings ignore it), so a boost is never wasted while
 *            you're away. Buying more adds time, up to maxActiveHours.
 *   warp:    `hours` of the current passive income at once (the boost itself doesn't count).
 * Screws never expire, so there's no stored-boost inventory: you buy a boost when you want it.
 */
import { earn } from './actions';
import { economy, getBoostItem, type BoostItemConfig, type EconomyConfig } from './config';
import { totalIncomePerSecond } from './economy';
import type { GameState } from './state';

/** Why a boost can't be bought right now (null = it can). */
export type BoostBlock = 'screws' | 'full' | 'no-income';

/** Coins a time warp of `hours` would pay right now: passive income without the boost. */
export function warpCoins(state: GameState, hours: number, config: EconomyConfig = economy): number {
  return totalIncomePerSecond({ ...state, incomeBoostSeconds: 0 }, null, config) * hours * 3600;
}

export function boostBlock(state: GameState, item: BoostItemConfig, config: EconomyConfig = economy): BoostBlock | null {
  if (item.kind === 'income' && state.incomeBoostSeconds + item.minutes * 60 > config.boosts.maxActiveHours * 3600 + 1e-6) {
    return 'full';
  }
  if (item.kind === 'warp' && !(warpCoins(state, item.hours, config) > 0)) return 'no-income';
  if (state.goldenScrews < item.cost) return 'screws';
  return null;
}

/** Spend golden screws on a boost. Same state when it can't be bought. */
export function buyBoost(state: GameState, id: string, config: EconomyConfig = economy): GameState {
  const item = getBoostItem(id, config);
  if (boostBlock(state, item, config) !== null) return state;
  const paid = { ...state, goldenScrews: state.goldenScrews - item.cost };
  if (item.kind === 'income') return { ...paid, incomeBoostSeconds: paid.incomeBoostSeconds + item.minutes * 60 };
  return earn(paid, warpCoins(state, item.hours, config));
}
