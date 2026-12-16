/**
 * Typed loader for src/data/economy.json — the single source of truth for balance numbers.
 * Pure TypeScript: no DOM or Pixi imports, so the simulation and tests can use it.
 */
import rawEconomy from '../data/economy.json' with { type: 'json' };

export interface GlobalConfig {
  costGrowthPerPurchase: number;
  milestoneThresholds: number[];
  milestoneSpeedMultiplier: number;
  manualTapBoostMultiplier: number;
  /** How long one tap on a technician's bench keeps the boost going. */
  boostSecondsPerTap: number;
  offlineCapHours: number;
  offlineCapHoursMax: number;
  offlineEfficiency: number;
}

export interface DeviceConfig {
  id: string;
  name: string;
  unlockCost: number;
  payout: number;
  repairTimeSeconds: number;
  technicianBaseCost: number;
  location: string;
  /** Common parts this device can drop (ids from salvage.parts, not the rare one). */
  salvage: string[];
  repairSteps: string[];
}

export interface PartConfig {
  id: string;
  name: string;
  /** Only from hand repairs, rolled separately (rareDropChance). */
  rare: boolean;
}

export interface SalvageConfig {
  /** Chance a hand repair drops one common part of its device. */
  handDropChance: number;
  /** Chance a hand repair also drops the rare part. */
  rareDropChance: number;
  /** A staffed bench sets aside one common part this often. */
  benchSalvageSeconds: number;
  parts: PartConfig[];
}

export type GadgetEffect =
  | { kind: 'device'; device: string; multiplier: number }
  | { kind: 'all'; multiplier: number }
  /** Keeps the best bench at the player's location boosted, as if tapped. */
  | { kind: 'auto-tap' };

/** Crafted once from parts; a lasting boost. */
export interface GadgetConfig {
  id: string;
  name: string;
  recipe: Record<string, number>;
  effect: GadgetEffect;
}

export type AchievementCondition =
  | { kind: 'hand-repairs'; count: number }
  | { kind: 'technicians'; count: number }
  | { kind: 'location'; location: string }
  | { kind: 'all-devices' }
  | { kind: 'gadgets'; count: number }
  | { kind: 'sold'; count: number }
  | { kind: 'total-earnings'; count: number };

export interface AchievementConfig {
  id: string;
  name: string;
  condition: AchievementCondition;
  /** Permanent income bonus once earned (0.02 = +2%), added to the other achievements' bonuses. */
  bonus: number;
}

export interface LocationConfig {
  id: string;
  name: string;
  unlockCost: number;
  benches: number;
}

/** Shop-wide tool: bought once, multiplies all income (technicians and hand repairs). */
export interface ToolConfig {
  id: string;
  name: string;
  cost: number;
  multiplier: number;
}

export interface ManagersConfig {
  costPerLocation: Record<string, number>;
  /** Perk: extra income at the manager's own location (0.1 = +10%). */
  incomeBonus: Record<string, number>;
}

export interface PrestigeConfig {
  name: string;
  currency: string;
  divisor: number;
  formula: string;
  incomeBonusPerPoint: number;
  /** Selling is possible once it would give at least this much reputation. */
  minimumReputationToOffer: number;
  /** The goal card suggests the first sale once it would give this much reputation. */
  firstSuggestedReputation: number;
  /** Later sales are suggested once the new points are at least this × the reputation owned. */
  laterSuggestedGain: number;
}

export interface GoldenScrewsConfig {
  /** Coming back after at least this long brings a small gift (no streaks, nothing to miss). */
  welcomeGiftMinAwayHours: number;
  welcomeGiftScrews: number;
}

export type OrderKind = 'repair-device' | 'hand-repairs' | 'earn';
export const ORDER_KINDS: readonly OrderKind[] = ['repair-device', 'hand-repairs', 'earn'];

export interface OrderSizeConfig {
  id: string;
  /** Chance weight of this size for a new order. */
  weight: number;
  /** Target = this many minutes of the shop's current speed (repairs or income). */
  minutes: number;
  /** Device orders ask for at least this many repairs. */
  minCount: number;
  /** Fix-by-hand orders ask for this many. */
  handRepairs: number;
  /** Golden screws for finishing it. */
  reward: number;
}

export interface OrdersConfig {
  slots: number;
  kindWeights: Record<OrderKind, number>;
  sizes: OrderSizeConfig[];
}

export interface RunMilestoneConfig {
  id: string;
  /** Coins earned in this run. */
  earnings: number;
  /** Golden screws, once per run. */
  reward: number;
}

export type BoostItemConfig =
  /** × incomeMultiplier on all income for `minutes` of play. */
  | { id: string; kind: 'income'; minutes: number; cost: number }
  /** `hours` of the current passive income, paid at once. */
  | { id: string; kind: 'warp'; hours: number; cost: number };

export interface BoostsConfig {
  incomeMultiplier: number;
  /** Buying more income boost adds time, up to this much in total. */
  maxActiveHours: number;
  items: BoostItemConfig[];
}

/** One decoration: one per slot per location. Adds `incomeBonus` to that location's income. */
export interface DecorItemConfig {
  id: string;
  location: string;
  /** Which spot it fills (plant, poster, pet, coffee). Names and art live in data/decor.ts. */
  slot: string;
  /** Golden screws. */
  cost: number;
  incomeBonus: number;
}

/** A whole-shop look. The active theme adds `incomeBonus` to all income. */
export interface ThemeConfig {
  id: string;
  cost: number;
  incomeBonus: number;
}

export interface DecorConfig {
  items: DecorItemConfig[];
  /** The first theme is the free default. */
  themes: ThemeConfig[];
}

export interface ManualRepairConfig {
  /** Pause after a customer leaves before the next one walks in. */
  customerArrivalSeconds: number;
}

export interface PacingTargets {
  firstUpgradeSeconds: number;
  firstTechnicianMinutes: number;
  storefrontMinutes: [number, number];
  mallKioskMinutes: [number, number];
  firstPrestigeDays: [number, number];
  laterRunSpeedup: number;
}

export interface EconomyConfig {
  version: number;
  global: GlobalConfig;
  devices: DeviceConfig[];
  locations: LocationConfig[];
  tools: ToolConfig[];
  managers: ManagersConfig;
  salvage: SalvageConfig;
  gadgets: GadgetConfig[];
  achievements: AchievementConfig[];
  goldenScrews: GoldenScrewsConfig;
  orders: OrdersConfig;
  runMilestones: RunMilestoneConfig[];
  boosts: BoostsConfig;
  decor: DecorConfig;
  prestige: PrestigeConfig;
  manualRepair: ManualRepairConfig;
  pacingTargets: PacingTargets;
}

export class EconomyConfigError extends Error {
  constructor(message: string) {
    super(`economy.json: ${message}`);
    this.name = 'EconomyConfigError';
  }
}

// ---------- small validation helpers ----------

type Obj = Record<string, unknown>;

function fail(path: string, msg: string): never {
  throw new EconomyConfigError(`${path} ${msg}`);
}

function obj(v: unknown, path: string): Obj {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) fail(path, 'must be an object');
  return v as Obj;
}

function arr(v: unknown, path: string): unknown[] {
  if (!Array.isArray(v)) fail(path, 'must be an array');
  return v;
}

function str(o: Obj, key: string, path: string): string {
  const v = o[key];
  if (typeof v !== 'string' || v.length === 0) fail(`${path}.${key}`, 'must be a non-empty string');
  return v;
}

interface NumRule {
  min?: number;
  /** Strictly greater than this value. */
  gt?: number;
  max?: number;
  integer?: boolean;
}

function num(o: Obj, key: string, path: string, rule: NumRule = {}): number {
  return checkNum(o[key], `${path}.${key}`, rule);
}

function checkNum(v: unknown, path: string, rule: NumRule): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) fail(path, 'must be a finite number');
  if (rule.min !== undefined && v < rule.min) fail(path, `must be >= ${rule.min} (got ${v})`);
  if (rule.gt !== undefined && v <= rule.gt) fail(path, `must be > ${rule.gt} (got ${v})`);
  if (rule.max !== undefined && v > rule.max) fail(path, `must be <= ${rule.max} (got ${v})`);
  if (rule.integer && !Number.isInteger(v)) fail(path, `must be an integer (got ${v})`);
  return v;
}

function numRange(o: Obj, key: string, path: string): [number, number] {
  const a = arr(o[key], `${path}.${key}`);
  if (a.length !== 2) fail(`${path}.${key}`, 'must be [min, max]');
  const lo = checkNum(a[0], `${path}.${key}[0]`, { min: 0 });
  const hi = checkNum(a[1], `${path}.${key}[1]`, { min: lo });
  return [lo, hi];
}

function uniqueIds(items: { id: string }[], path: string): void {
  const seen = new Set<string>();
  for (const { id } of items) {
    if (seen.has(id)) fail(path, `has duplicate id "${id}"`);
    seen.add(id);
  }
}

// ---------- section parsers ----------

function parseGlobal(v: unknown): GlobalConfig {
  const p = 'global';
  const o = obj(v, p);
  const thresholds = arr(o['milestoneThresholds'], `${p}.milestoneThresholds`).map((t, i) =>
    checkNum(t, `${p}.milestoneThresholds[${i}]`, { gt: 0, integer: true }),
  );
  if (thresholds.length === 0) fail(`${p}.milestoneThresholds`, 'must not be empty');
  for (let i = 1; i < thresholds.length; i++) {
    if (thresholds[i]! <= thresholds[i - 1]!) fail(`${p}.milestoneThresholds`, 'must be strictly increasing');
  }
  const offlineCapHours = num(o, 'offlineCapHours', p, { gt: 0 });
  return {
    // Must be > 1: bulk cost divides by (g - 1).
    costGrowthPerPurchase: num(o, 'costGrowthPerPurchase', p, { gt: 1 }),
    milestoneThresholds: thresholds,
    milestoneSpeedMultiplier: num(o, 'milestoneSpeedMultiplier', p, { min: 1 }),
    manualTapBoostMultiplier: num(o, 'manualTapBoostMultiplier', p, { min: 1 }),
    boostSecondsPerTap: num(o, 'boostSecondsPerTap', p, { gt: 0, max: 10 }),
    offlineCapHours,
    offlineCapHoursMax: num(o, 'offlineCapHoursMax', p, { min: offlineCapHours }),
    offlineEfficiency: num(o, 'offlineEfficiency', p, { min: 0, max: 1 }),
  };
}

function parseLocation(v: unknown, i: number): LocationConfig {
  const p = `locations[${i}]`;
  const o = obj(v, p);
  return {
    id: str(o, 'id', p),
    name: str(o, 'name', p),
    unlockCost: num(o, 'unlockCost', p, { min: 0 }),
    benches: num(o, 'benches', p, { min: 1, integer: true }),
  };
}

function parseDevice(v: unknown, i: number, locationIds: Set<string>, commonParts: Set<string>): DeviceConfig {
  const p = `devices[${i}]`;
  const o = obj(v, p);
  const location = str(o, 'location', p);
  if (!locationIds.has(location)) fail(`${p}.location`, `refers to unknown location "${location}"`);
  const salvage = arr(o['salvage'], `${p}.salvage`).map((s, j) => {
    if (typeof s !== 'string' || !commonParts.has(s)) fail(`${p}.salvage[${j}]`, `must be a common part id (got ${JSON.stringify(s)})`);
    return s;
  });
  if (salvage.length === 0) fail(`${p}.salvage`, 'must not be empty');
  const steps = arr(o['repairSteps'], `${p}.repairSteps`).map((s, j) => {
    if (typeof s !== 'string' || s.length === 0) fail(`${p}.repairSteps[${j}]`, 'must be a non-empty string');
    return s;
  });
  if (steps.length === 0) fail(`${p}.repairSteps`, 'must not be empty');
  return {
    id: str(o, 'id', p),
    name: str(o, 'name', p),
    unlockCost: num(o, 'unlockCost', p, { min: 0 }),
    payout: num(o, 'payout', p, { gt: 0 }),
    repairTimeSeconds: num(o, 'repairTimeSeconds', p, { gt: 0 }),
    technicianBaseCost: num(o, 'technicianBaseCost', p, { gt: 0 }),
    location,
    salvage,
    repairSteps: steps,
  };
}

function parseSalvage(v: unknown): SalvageConfig {
  const p = 'salvage';
  const o = obj(v, p);
  const parts = arr(o['parts'], `${p}.parts`).map((x, i): PartConfig => {
    const pp = `${p}.parts[${i}]`;
    const po = obj(x, pp);
    const rare = po['rare'];
    if (rare !== undefined && typeof rare !== 'boolean') fail(`${pp}.rare`, 'must be true or false');
    return { id: str(po, 'id', pp), name: str(po, 'name', pp), rare: rare === true };
  });
  if (!parts.some((x) => !x.rare)) fail(`${p}.parts`, 'needs at least one common part');
  uniqueIds(parts, `${p}.parts`);
  return {
    handDropChance: num(o, 'handDropChance', p, { min: 0, max: 1 }),
    rareDropChance: num(o, 'rareDropChance', p, { min: 0, max: 1 }),
    benchSalvageSeconds: num(o, 'benchSalvageSeconds', p, { gt: 0 }),
    parts,
  };
}

function parseGadget(v: unknown, i: number, partIds: Set<string>, deviceIds: Set<string>): GadgetConfig {
  const p = `gadgets[${i}]`;
  const o = obj(v, p);
  const recipeIn = obj(o['recipe'], `${p}.recipe`);
  const recipe: Record<string, number> = {};
  for (const [part, n] of Object.entries(recipeIn)) {
    if (!partIds.has(part)) fail(`${p}.recipe`, `refers to unknown part "${part}"`);
    recipe[part] = checkNum(n, `${p}.recipe.${part}`, { gt: 0, integer: true });
  }
  if (Object.keys(recipe).length === 0) fail(`${p}.recipe`, 'must not be empty');
  const e = obj(o['effect'], `${p}.effect`);
  const ep = `${p}.effect`;
  let effect: GadgetEffect;
  switch (e['kind']) {
    case 'device': {
      const device = str(e, 'device', ep);
      if (!deviceIds.has(device)) fail(`${ep}.device`, `refers to unknown device "${device}"`);
      effect = { kind: 'device', device, multiplier: num(e, 'multiplier', ep, { gt: 1 }) };
      break;
    }
    case 'all':
      effect = { kind: 'all', multiplier: num(e, 'multiplier', ep, { gt: 1 }) };
      break;
    case 'auto-tap':
      effect = { kind: 'auto-tap' };
      break;
    default:
      fail(`${ep}.kind`, 'must be "device", "all" or "auto-tap"');
  }
  return { id: str(o, 'id', p), name: str(o, 'name', p), recipe, effect };
}

function parseAchievement(v: unknown, i: number, locationIds: Set<string>, gadgetCount: number): AchievementConfig {
  const p = `achievements[${i}]`;
  const o = obj(v, p);
  const c = obj(o['condition'], `${p}.condition`);
  const cp = `${p}.condition`;
  const count = (max = Infinity) => num(c, 'count', cp, { min: 1, max, integer: true });
  let condition: AchievementCondition;
  switch (c['kind']) {
    case 'hand-repairs':
    case 'technicians':
    case 'sold':
      condition = { kind: c['kind'], count: count() };
      break;
    case 'gadgets':
      condition = { kind: 'gadgets', count: count(gadgetCount) };
      break;
    case 'total-earnings':
      condition = { kind: 'total-earnings', count: num(c, 'count', cp, { gt: 0 }) };
      break;
    case 'location': {
      const location = str(c, 'location', cp);
      if (!locationIds.has(location)) fail(`${cp}.location`, `refers to unknown location "${location}"`);
      condition = { kind: 'location', location };
      break;
    }
    case 'all-devices':
      condition = { kind: 'all-devices' };
      break;
    default:
      fail(`${cp}.kind`, 'must be one of hand-repairs, technicians, location, all-devices, gadgets, sold, total-earnings');
  }
  return { id: str(o, 'id', p), name: str(o, 'name', p), condition, bonus: num(o, 'bonus', p, { min: 0, max: 1 }) };
}

function parseTool(v: unknown, i: number): ToolConfig {
  const p = `tools[${i}]`;
  const o = obj(v, p);
  return {
    id: str(o, 'id', p),
    name: str(o, 'name', p),
    cost: num(o, 'cost', p, { gt: 0 }),
    multiplier: num(o, 'multiplier', p, { gt: 1 }),
  };
}

function parseManagers(v: unknown, locationIds: Set<string>): ManagersConfig {
  const p = 'managers';
  const o = obj(v, p);
  const costs = obj(o['costPerLocation'], `${p}.costPerLocation`);
  const costPerLocation: Record<string, number> = {};
  for (const id of locationIds) {
    costPerLocation[id] = num(costs, id, `${p}.costPerLocation`, { min: 0 });
  }
  for (const key of Object.keys(costs)) {
    if (!locationIds.has(key)) fail(`${p}.costPerLocation`, `refers to unknown location "${key}"`);
  }
  const bonuses = obj(o['incomeBonus'], `${p}.incomeBonus`);
  const incomeBonus: Record<string, number> = {};
  for (const id of locationIds) {
    incomeBonus[id] = num(bonuses, id, `${p}.incomeBonus`, { min: 0, max: 10 });
  }
  for (const key of Object.keys(bonuses)) {
    if (!locationIds.has(key)) fail(`${p}.incomeBonus`, `refers to unknown location "${key}"`);
  }
  return { costPerLocation, incomeBonus };
}

function parsePrestige(v: unknown): PrestigeConfig {
  const p = 'prestige';
  const o = obj(v, p);
  return {
    name: str(o, 'name', p),
    currency: str(o, 'currency', p),
    divisor: num(o, 'divisor', p, { gt: 0 }),
    formula: str(o, 'formula', p),
    incomeBonusPerPoint: num(o, 'incomeBonusPerPoint', p, { min: 0 }),
    minimumReputationToOffer: num(o, 'minimumReputationToOffer', p, { min: 1, integer: true }),
    firstSuggestedReputation: num(o, 'firstSuggestedReputation', p, { min: 1, integer: true }),
    laterSuggestedGain: num(o, 'laterSuggestedGain', p, { gt: 0 }),
  };
}

function parseGoldenScrews(v: unknown): GoldenScrewsConfig {
  const p = 'goldenScrews';
  const o = obj(v, p);
  return {
    welcomeGiftMinAwayHours: num(o, 'welcomeGiftMinAwayHours', p, { gt: 0 }),
    welcomeGiftScrews: num(o, 'welcomeGiftScrews', p, { min: 0, integer: true }),
  };
}

function parseOrders(v: unknown): OrdersConfig {
  const p = 'orders';
  const o = obj(v, p);
  const w = obj(o['kindWeights'], `${p}.kindWeights`);
  const kindWeights = {} as Record<OrderKind, number>;
  for (const k of ORDER_KINDS) kindWeights[k] = num(w, k, `${p}.kindWeights`, { min: 0 });
  for (const key of Object.keys(w)) {
    if (!(ORDER_KINDS as readonly string[]).includes(key)) fail(`${p}.kindWeights`, `has unknown kind "${key}"`);
  }
  if (kindWeights['hand-repairs'] <= 0) fail(`${p}.kindWeights.hand-repairs`, 'must be > 0 (the only kind open at the very start)');
  const sizes = arr(o['sizes'], `${p}.sizes`).map((x, i) => {
    const sp = `${p}.sizes[${i}]`;
    const so = obj(x, sp);
    return {
      id: str(so, 'id', sp),
      weight: num(so, 'weight', sp, { gt: 0 }),
      minutes: num(so, 'minutes', sp, { gt: 0 }),
      minCount: num(so, 'minCount', sp, { min: 1, integer: true }),
      handRepairs: num(so, 'handRepairs', sp, { min: 1, integer: true }),
      reward: num(so, 'reward', sp, { min: 1, integer: true }),
    };
  });
  if (sizes.length === 0) fail(`${p}.sizes`, 'must not be empty');
  uniqueIds(sizes, `${p}.sizes`);
  return { slots: num(o, 'slots', p, { min: 1, max: 6, integer: true }), kindWeights, sizes };
}

function parseRunMilestones(v: unknown): RunMilestoneConfig[] {
  const list = arr(v, 'runMilestones').map((x, i) => {
    const p = `runMilestones[${i}]`;
    const o = obj(x, p);
    return { id: str(o, 'id', p), earnings: num(o, 'earnings', p, { gt: 0 }), reward: num(o, 'reward', p, { min: 1, integer: true }) };
  });
  uniqueIds(list, 'runMilestones');
  for (let i = 1; i < list.length; i++) {
    if (list[i]!.earnings <= list[i - 1]!.earnings) fail('runMilestones', 'earnings must be strictly increasing');
  }
  return list;
}

function parseBoosts(v: unknown): BoostsConfig {
  const p = 'boosts';
  const o = obj(v, p);
  const maxActiveHours = num(o, 'maxActiveHours', p, { gt: 0 });
  const items = arr(o['items'], `${p}.items`).map((x, i): BoostItemConfig => {
    const ip = `${p}.items[${i}]`;
    const io = obj(x, ip);
    const id = str(io, 'id', ip);
    const cost = num(io, 'cost', ip, { min: 1, integer: true });
    switch (io['kind']) {
      case 'income': {
        const minutes = num(io, 'minutes', ip, { gt: 0 });
        if (minutes > maxActiveHours * 60) fail(`${ip}.minutes`, `must fit in maxActiveHours (${maxActiveHours}h)`);
        return { id, kind: 'income', minutes, cost };
      }
      case 'warp':
        return { id, kind: 'warp', hours: num(io, 'hours', ip, { gt: 0 }), cost };
      default:
        fail(`${ip}.kind`, 'must be "income" or "warp"');
    }
  });
  uniqueIds(items, `${p}.items`);
  return { incomeMultiplier: num(o, 'incomeMultiplier', p, { gt: 1 }), maxActiveHours, items };
}

function parseDecor(v: unknown, locationIds: ReadonlySet<string>): DecorConfig {
  const p = 'decor';
  const o = obj(v, p);
  const items = arr(o['items'], `${p}.items`).map((x, i): DecorItemConfig => {
    const ip = `${p}.items[${i}]`;
    const io = obj(x, ip);
    const location = str(io, 'location', ip);
    if (!locationIds.has(location)) fail(`${ip}.location`, `is not a location ("${location}")`);
    return {
      id: str(io, 'id', ip),
      location,
      slot: str(io, 'slot', ip),
      cost: num(io, 'cost', ip, { min: 1, integer: true }),
      incomeBonus: num(io, 'incomeBonus', ip, { gt: 0, max: 0.5 }),
    };
  });
  uniqueIds(items, `${p}.items`);
  const taken = new Set<string>();
  for (const it of items) {
    const key = `${it.location}/${it.slot}`;
    if (taken.has(key)) fail(`${p}.items`, `has two decorations for ${key}`);
    taken.add(key);
  }
  const themes = arr(o['themes'], `${p}.themes`).map((x, i): ThemeConfig => {
    const ip = `${p}.themes[${i}]`;
    const io = obj(x, ip);
    return {
      id: str(io, 'id', ip),
      cost: num(io, 'cost', ip, { min: 0, integer: true }),
      incomeBonus: num(io, 'incomeBonus', ip, { min: 0, max: 0.5 }),
    };
  });
  if (themes.length === 0) fail(`${p}.themes`, 'must not be empty');
  uniqueIds(themes, `${p}.themes`);
  if (themes[0]!.cost !== 0 || themes[0]!.incomeBonus !== 0) fail(`${p}.themes[0]`, 'is the default theme: it must be free and give no bonus');
  for (const [i, t] of themes.entries()) if (i > 0 && t.cost < 1) fail(`${p}.themes[${i}].cost`, 'must be >= 1');
  return { items, themes };
}

function parseManualRepair(v: unknown): ManualRepairConfig {
  const p = 'manualRepair';
  const o = obj(v, p);
  return { customerArrivalSeconds: num(o, 'customerArrivalSeconds', p, { min: 0, max: 60 }) };
}

function parsePacing(v: unknown): PacingTargets {
  const p = 'pacingTargets';
  const o = obj(v, p);
  return {
    firstUpgradeSeconds: num(o, 'firstUpgradeSeconds', p, { gt: 0 }),
    firstTechnicianMinutes: num(o, 'firstTechnicianMinutes', p, { gt: 0 }),
    storefrontMinutes: numRange(o, 'storefrontMinutes', p),
    mallKioskMinutes: numRange(o, 'mallKioskMinutes', p),
    firstPrestigeDays: numRange(o, 'firstPrestigeDays', p),
    laterRunSpeedup: num(o, 'laterRunSpeedup', p, { gt: 0, max: 1 }),
  };
}

function parseTools(v: unknown): ToolConfig[] {
  const tools = arr(v, 'tools').map(parseTool);
  uniqueIds(tools, 'tools');
  return tools;
}

/**
 * Validate raw JSON and return a typed config. Throws EconomyConfigError with the
 * offending path on any problem. Unknown keys (e.g. "_comment", "_note") are ignored.
 */
export function parseEconomy(raw: unknown): EconomyConfig {
  const root = obj(raw, '(root)');

  const locations = arr(root['locations'], 'locations').map(parseLocation);
  if (locations.length === 0) fail('locations', 'must not be empty');
  uniqueIds(locations, 'locations');
  const locationIds = new Set(locations.map((l) => l.id));

  const salvage = parseSalvage(root['salvage']);
  const commonParts = new Set(salvage.parts.filter((x) => !x.rare).map((x) => x.id));

  const devices = arr(root['devices'], 'devices').map((d, i) => parseDevice(d, i, locationIds, commonParts));
  if (devices.length === 0) fail('devices', 'must not be empty');
  uniqueIds(devices, 'devices');

  const partIds = new Set(salvage.parts.map((x) => x.id));
  const deviceIds = new Set(devices.map((d) => d.id));
  const gadgets = arr(root['gadgets'], 'gadgets').map((g, i) => parseGadget(g, i, partIds, deviceIds));
  uniqueIds(gadgets, 'gadgets');

  const achievements = arr(root['achievements'], 'achievements').map((a, i) =>
    parseAchievement(a, i, locationIds, gadgets.length),
  );
  uniqueIds(achievements, 'achievements');

  return {
    version: num(root, 'version', '(root)', { min: 1, integer: true }),
    global: parseGlobal(root['global']),
    devices,
    locations,
    tools: parseTools(root['tools']),
    managers: parseManagers(root['managers'], locationIds),
    salvage,
    gadgets,
    achievements,
    goldenScrews: parseGoldenScrews(root['goldenScrews']),
    orders: parseOrders(root['orders']),
    runMilestones: parseRunMilestones(root['runMilestones']),
    boosts: parseBoosts(root['boosts']),
    decor: parseDecor(root['decor'], locationIds),
    prestige: parsePrestige(root['prestige']),
    manualRepair: parseManualRepair(root['manualRepair']),
    pacingTargets: parsePacing(root['pacingTargets']),
  };
}

/** The validated game economy. Throws at import time if economy.json is broken. */
export const economy: EconomyConfig = parseEconomy(rawEconomy);

export function getDevice(id: string, config: EconomyConfig = economy): DeviceConfig {
  const d = config.devices.find((x) => x.id === id);
  if (!d) throw new Error(`Unknown device "${id}"`);
  return d;
}

export function getTool(id: string, config: EconomyConfig = economy): ToolConfig {
  const t = config.tools.find((x) => x.id === id);
  if (!t) throw new Error(`Unknown tool "${id}"`);
  return t;
}

export function getGadget(id: string, config: EconomyConfig = economy): GadgetConfig {
  const g = config.gadgets.find((x) => x.id === id);
  if (!g) throw new Error(`Unknown gadget "${id}"`);
  return g;
}

export function getLocation(id: string, config: EconomyConfig = economy): LocationConfig {
  const l = config.locations.find((x) => x.id === id);
  if (!l) throw new Error(`Unknown location "${id}"`);
  return l;
}

export function getBoostItem(id: string, config: EconomyConfig = economy): BoostItemConfig {
  const b = config.boosts.items.find((x) => x.id === id);
  if (!b) throw new Error(`Unknown boost "${id}"`);
  return b;
}

export function getDecorItem(id: string, config: EconomyConfig = economy): DecorItemConfig {
  const d = config.decor.items.find((x) => x.id === id);
  if (!d) throw new Error(`Unknown decoration "${id}"`);
  return d;
}

export function getTheme(id: string, config: EconomyConfig = economy): ThemeConfig {
  const t = config.decor.themes.find((x) => x.id === id);
  if (!t) throw new Error(`Unknown theme "${id}"`);
  return t;
}
