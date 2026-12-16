/**
 * Prestige: sell the business to a chain (docs/economy.md).
 *
 *   reputation = floor(sqrt(totalEarnings / divisor))     (all runs, so selling early can't farm it)
 *   income bonus = reputation × incomeBonusPerPoint       (applied in economy.ts)
 *
 * Selling starts a new run at the kitchen table. Kept: reputation, all-time earnings, the sales
 * count, hand repairs, achievements, gadgets, parts, golden screws, decorations and themes, repair counts and run
 * records. Reset: coins, shops, technicians, managers, tools, bench progress, run milestones, orders.
 */
import { economy, type EconomyConfig } from './config';
import { settleOrdersForSale } from './orders';
import { createInitialState, type GameState } from './state';

/** Reputation that all-time earnings are worth. */
export function reputationFor(totalEarnings: number, config: EconomyConfig = economy): number {
  if (!(totalEarnings > 0)) return 0;
  return Math.floor(Math.sqrt(totalEarnings / config.prestige.divisor));
}

/** All-time earnings at which reputation reaches `points`. */
export function earningsForReputation(points: number, config: EconomyConfig = economy): number {
  return config.prestige.divisor * points * points;
}

/** Reputation a sale right now would add. */
export function pendingReputation(state: GameState, config: EconomyConfig = economy): number {
  return Math.max(0, reputationFor(state.totalEarnings, config) - state.reputation);
}

/** More coins to earn before a sale would add one more point. */
export function earningsToNextPoint(state: GameState, config: EconomyConfig = economy): number {
  const next = Math.max(state.reputation, reputationFor(state.totalEarnings, config)) + 1;
  return Math.max(0, earningsForReputation(next, config) - state.totalEarnings);
}

export function canSell(state: GameState, config: EconomyConfig = economy): boolean {
  return pendingReputation(state, config) >= config.prestige.minimumReputationToOffer;
}

/**
 * The reputation gain at which the game suggests selling: a fixed amount for the first sale,
 * then laterSuggestedGain × what you already have (at least the minimum).
 */
export function suggestedGain(state: GameState, config: EconomyConfig = economy): number {
  const p = config.prestige;
  if (state.reputation <= 0) return p.firstSuggestedReputation;
  return Math.max(p.minimumReputationToOffer, Math.ceil(state.reputation * p.laterSuggestedGain));
}

/** Sell to a chain and start over. Returns the same state when a sale isn't possible. */
export function sellToChain(state: GameState, config: EconomyConfig = economy): GameState {
  if (!canSell(state, config)) return state;
  const fresh = createInitialState(config);
  return {
    ...fresh,
    reputation: state.reputation + pendingReputation(state, config),
    totalEarnings: state.totalEarnings,
    timesSold: state.timesSold + 1,
    handRepairs: state.handRepairs,
    achievements: { ...fresh.achievements, ...state.achievements },
    parts: { ...fresh.parts, ...state.parts },
    gadgets: { ...fresh.gadgets, ...state.gadgets },
    // Golden screws (plus any finished orders), repair counts and personal bests are kept;
    // run milestones start over, and the board refills for the new shop.
    goldenScrews: settleOrdersForSale(state).goldenScrews,
    deviceRepairs: { ...fresh.deviceRepairs, ...state.deviceRepairs },
    nextOrderId: state.nextOrderId,
    bestRunTimes: { ...state.bestRunTimes },
    // Boost time already bought carries on in the new shop.
    incomeBoostSeconds: state.incomeBoostSeconds,
    // Decorations and themes belong to the player, not the run.
    decor: { ...fresh.decor, ...state.decor },
    themes: { ...fresh.themes, ...state.themes },
    theme: state.theme,
  };
}
