/**
 * Salvage and crafting (M7). Pure: randomness is passed in, time is a number of seconds.
 *
 * - A hand repair rolls once for a common part of its device and once for the rare part.
 * - Each staffed bench sets aside one common part every `benchSalvageSeconds`, cycling through
 *   its device's `salvage` list. Deterministic, so it's exact for any dt (offline included).
 * - Gadgets are crafted once from parts and give a lasting boost (see gadgetMultiplier in
 *   economy.ts and autoTapDevice below).
 */
import { economy, getGadget, type EconomyConfig } from './config';
import { deviceIncomePerSecond } from './economy';
import type { GameState } from './state';

export interface SalvageFind {
  deviceId: string;
  part: string;
  count: number;
}

/** Add parts to the shelf. Returns the same state when there's nothing to add. */
export function addParts(state: GameState, parts: Readonly<Record<string, number>>): GameState {
  const entries = Object.entries(parts).filter(([, n]) => n > 0);
  if (entries.length === 0) return state;
  const next = { ...state.parts };
  for (const [id, n] of entries) next[id] = (next[id] ?? 0) + n;
  return { ...state, parts: next };
}

/** Sum a list of finds into part counts. */
export function countFinds(finds: readonly SalvageFind[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const f of finds) out[f.part] = (out[f.part] ?? 0) + f.count;
  return out;
}

/** The rare part (only from hand repairs), if the config has one. */
export function rarePart(config: EconomyConfig = economy): string | null {
  return config.salvage.parts.find((p) => p.rare)?.id ?? null;
}

/**
 * Parts dropped by one hand repair of this device. `random` returns [0, 1); it's called
 * three times (common roll, which part, rare roll) so results are reproducible in tests.
 */
export function rollHandSalvage(deviceId: string, random: () => number, config: EconomyConfig = economy): string[] {
  const d = config.devices.find((x) => x.id === deviceId);
  if (!d) return [];
  const found: string[] = [];
  const common = random() < config.salvage.handDropChance;
  const pick = random();
  if (common) found.push(d.salvage[Math.min(d.salvage.length - 1, Math.floor(pick * d.salvage.length))]!);
  const rare = rarePart(config);
  if (random() < config.salvage.rareDropChance && rare) found.push(rare);
  return found;
}

/**
 * Advance bench salvage by `seconds` for staffed benches (optionally only those passing
 * `include`). Returns the new state and what was set aside.
 */
export function benchSalvage(
  state: GameState,
  seconds: number,
  include: (deviceId: string) => boolean = () => true,
  config: EconomyConfig = economy,
): { state: GameState; finds: SalvageFind[] } {
  if (!(seconds > 0)) return { state, finds: [] };
  const step = seconds / config.salvage.benchSalvageSeconds;
  let progress: Record<string, number> | null = null;
  const finds: SalvageFind[] = [];
  for (const d of config.devices) {
    const ds = state.devices[d.id];
    if (!ds?.unlocked || ds.technicians <= 0 || !include(d.id)) continue;
    progress ??= { ...state.salvageProgress };
    const p0 = progress[d.id] ?? 0;
    const p1 = p0 + step;
    progress[d.id] = p1;
    const first = Math.floor(p0);
    const n = Math.floor(p1) - first;
    if (n <= 0) continue;
    // Parts first..first+n-1 cycle through the device's list.
    const len = d.salvage.length;
    const full = Math.floor(n / len);
    for (let j = 0; j < len; j++) {
      const index = (first + j) % len;
      const count = full + (j < n % len ? 1 : 0);
      if (count > 0) finds.push({ deviceId: d.id, part: d.salvage[index]!, count });
    }
  }
  if (!progress) return { state, finds };
  return { state: addParts({ ...state, salvageProgress: progress }, countFinds(finds)), finds };
}

// ---------- crafting ----------

/** True when the shelf holds every part of the recipe and the gadget isn't built yet. */
export function canCraft(state: GameState, gadgetId: string, config: EconomyConfig = economy): boolean {
  const g = getGadget(gadgetId, config);
  if (state.gadgets[gadgetId]) return false;
  return Object.entries(g.recipe).every(([part, n]) => (state.parts[part] ?? 0) >= n);
}

/** Build a gadget from parts. Returns the same state if it can't be built. */
export function craftGadget(state: GameState, gadgetId: string, config: EconomyConfig = economy): GameState {
  if (!canCraft(state, gadgetId, config)) return state;
  const parts = { ...state.parts };
  for (const [part, n] of Object.entries(getGadget(gadgetId, config).recipe)) parts[part] = (parts[part] ?? 0) - n;
  return { ...state, parts, gadgets: { ...state.gadgets, [gadgetId]: true } };
}

/** Number of gadgets that could be crafted right now (for the workshop badge). */
export function craftableCount(state: GameState, config: EconomyConfig = economy): number {
  return config.gadgets.filter((g) => canCraft(state, g.id, config)).length;
}

/**
 * The bench the homemade robot keeps tapping: the best-earning staffed bench where the player
 * is. Null without the robot or with nobody working there.
 */
export function autoTapDevice(state: GameState, config: EconomyConfig = economy): string | null {
  if (!config.gadgets.some((g) => g.effect.kind === 'auto-tap' && state.gadgets[g.id])) return null;
  let best: string | null = null;
  let bestIncome = 0;
  for (const d of config.devices) {
    if (d.location !== state.currentLocation) continue;
    const income = deviceIncomePerSecond(state, d.id, {}, config);
    if (income > bestIncome) {
      best = d.id;
      bestIncome = income;
    }
  }
  return best;
}
