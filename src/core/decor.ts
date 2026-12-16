/**
 * Decorations and themes (M12), bought with golden screws and kept when selling.
 *   decoration: one per slot per location; adds its bonus to that location's income.
 *   theme:      restyles the whole shop; the active one adds its bonus to all income. Switching
 *               between owned themes is free.
 * Bonuses at one location add up; the theme's bonus multiplies on top.
 */
import { economy, getDecorItem, getTheme, type DecorItemConfig, type EconomyConfig, type ThemeConfig } from './config';
import type { GameState } from './state';

/** Why something can't be bought right now (null = it can). */
export type DecorBlock = 'owned' | 'screws' | 'locked';

/** The theme every shop starts with. */
export function defaultTheme(config: EconomyConfig = economy): string {
  return config.decor.themes[0]!.id;
}

/** Decorations that belong to a location. */
export function decorFor(locationId: string, config: EconomyConfig = economy): DecorItemConfig[] {
  return config.decor.items.filter((d) => d.location === locationId);
}

/** Slot ids owned at a location (what the scene draws). */
export function ownedSlots(state: GameState, locationId: string, config: EconomyConfig = economy): string[] {
  return decorFor(locationId, config).filter((d) => state.decor[d.id]).map((d) => d.slot);
}

/** Sum of the bonuses of the decorations owned at a location. */
export function decorBonus(state: GameState, locationId: string, config: EconomyConfig = economy): number {
  let sum = 0;
  for (const d of decorFor(locationId, config)) if (state.decor[d.id]) sum += d.incomeBonus;
  return sum;
}

export function themeBonus(state: GameState, config: EconomyConfig = economy): number {
  return config.decor.themes.find((t) => t.id === state.theme)?.incomeBonus ?? 0;
}

/** Income multiplier for devices at this location: (1 + decorations) × (1 + theme). */
export function decorMultiplier(state: GameState, locationId: string, config: EconomyConfig = economy): number {
  return (1 + decorBonus(state, locationId, config)) * (1 + themeBonus(state, config));
}

/** You can only decorate a shop you have opened. */
export function decorBlock(state: GameState, item: DecorItemConfig): DecorBlock | null {
  if (state.decor[item.id]) return 'owned';
  if (!state.locations[item.location]?.unlocked) return 'locked';
  if (state.goldenScrews < item.cost) return 'screws';
  return null;
}

export function themeBlock(state: GameState, theme: ThemeConfig): DecorBlock | null {
  if (state.themes[theme.id]) return 'owned';
  if (state.goldenScrews < theme.cost) return 'screws';
  return null;
}

/** Spend golden screws on a decoration. Same state when it can't be bought. */
export function buyDecor(state: GameState, id: string, config: EconomyConfig = economy): GameState {
  const item = getDecorItem(id, config);
  if (decorBlock(state, item) !== null) return state;
  return { ...state, goldenScrews: state.goldenScrews - item.cost, decor: { ...state.decor, [id]: true } };
}

/** Buy a theme and put it on. Same state when it can't be bought. */
export function buyTheme(state: GameState, id: string, config: EconomyConfig = economy): GameState {
  const theme = getTheme(id, config);
  if (themeBlock(state, theme) !== null) return state;
  return { ...state, goldenScrews: state.goldenScrews - theme.cost, themes: { ...state.themes, [id]: true }, theme: id };
}

/** Put on a theme you own (free). Same state when you don't own it or it's already on. */
export function setTheme(state: GameState, id: string, config: EconomyConfig = economy): GameState {
  getTheme(id, config);
  if (!state.themes[id] || state.theme === id) return state;
  return { ...state, theme: id };
}
