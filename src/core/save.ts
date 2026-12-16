/**
 * Saving: a versioned JSON save, migrations from older versions, and portable save codes.
 * Pure: storage access goes through the small KeyValueStore interface (localStorage in the
 * browser, a Map in tests). A save that can't be read is never silently thrown away: the
 * caller keeps the raw text as a backup.
 */
import { economy, ORDER_KINDS, type EconomyConfig, type OrderKind } from './config';
import { createInitialState, SAVE_VERSION, type GameState, type Order } from './state';

export const SAVE_KEY = 'repair-shop-tycoon.save';
export const BACKUP_KEY = 'repair-shop-tycoon.save-unreadable';
export const CODE_PREFIX = 'RST1:';

export interface SaveFile {
  saveVersion: number;
  /** Epoch ms of the save; offline earnings count from here. */
  lastSavedAt: number;
  state: GameState;
}

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type LoadResult =
  | { kind: 'none' }
  | { kind: 'ok'; save: SaveFile; migratedFrom: number | null }
  | { kind: 'error'; error: string; raw: string; backupKept: boolean };

export class SaveError extends Error {}

// ---------- migrations ----------

type Json = Record<string, unknown>;

/** Each entry upgrades a save from version `n` to `n + 1`. Saves are plain JSON here. */
const MIGRATIONS: Record<number, (save: Json) => Json> = {
  // v1 → v2 (M5): managers per location.
  1: (save) => {
    const state = (save['state'] ?? {}) as Json;
    return { ...save, saveVersion: 2, state: { ...state, saveVersion: 2, managers: {} } };
  },
  // v2 → v3 (M6): the location the player is looking at (filled in by normalizeState).
  2: (save) => {
    const state = (save['state'] ?? {}) as Json;
    return { ...save, saveVersion: 3, state: { ...state, saveVersion: 3 } };
  },
  // v3 → v4 (M7): salvaged parts, crafted gadgets, bench salvage progress (all start empty).
  3: (save) => {
    const state = (save['state'] ?? {}) as Json;
    return { ...save, saveVersion: 4, state: { ...state, saveVersion: 4, parts: {}, gadgets: {}, salvageProgress: {} } };
  },
  // v4 → v5 (M8): all-time earnings (so far only one run: this run's earnings) and sales count.
  4: (save) => {
    const state = (save['state'] ?? {}) as Json;
    return {
      ...save,
      saveVersion: 5,
      state: { ...state, saveVersion: 5, totalEarnings: state['lifetimeEarnings'] ?? 0, timesSold: 0 },
    };
  },
  // v5 → v6 (M9): achievements and the hand-repair count. Achievements already deserved are
  // awarded by the game when the save loads.
  5: (save) => {
    const state = (save['state'] ?? {}) as Json;
    return { ...save, saveVersion: 6, state: { ...state, saveVersion: 6, handRepairs: 0, achievements: {} } };
  },
  // v6 → v7 (M10): golden screws, order board, per-device repair counts, run milestones.
  // The board fills itself when the game starts; milestones already passed pay out then.
  6: (save) => {
    const state = (save['state'] ?? {}) as Json;
    return {
      ...save,
      saveVersion: 7,
      state: { ...state, saveVersion: 7, goldenScrews: 0, deviceRepairs: {}, orders: [], nextOrderId: 1, runMilestones: {}, bestRunTimes: {} },
    };
  },
  // v7 → v8 (M11): seconds left on the income boost.
  7: (save) => {
    const state = (save['state'] ?? {}) as Json;
    return { ...save, saveVersion: 8, state: { ...state, saveVersion: 8, incomeBoostSeconds: 0 } };
  },
  // v8 → v9 (M12): decorations and themes (none owned yet, the default theme on).
  8: (save) => {
    const state = (save['state'] ?? {}) as Json;
    return { ...save, saveVersion: 9, state: { ...state, saveVersion: 9, decor: {}, themes: {} } };
  },
};

function isObj(v: unknown): v is Json {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function count(v: unknown, path: string, integer = false): number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || (integer && !Number.isInteger(v))) {
    throw new SaveError(`${path} must be a ${integer ? 'whole ' : ''}number ≥ 0`);
  }
  return v;
}

function flag(v: unknown, path: string): boolean {
  if (v === undefined) return false;
  if (typeof v !== 'boolean') throw new SaveError(`${path} must be true or false`);
  return v;
}

/**
 * Check a (migrated) state and fit it to the current config: devices, locations, tools,
 * managers, parts and gadgets added to economy.json since the save start locked/unowned/empty;
 * ids no longer in the config are dropped.
 */
function normalizeState(raw: unknown, config: EconomyConfig): GameState {
  if (!isObj(raw)) throw new SaveError('state is missing');
  const fresh = createInitialState(config);
  const devicesIn = isObj(raw['devices']) ? raw['devices'] : {};
  const locationsIn = isObj(raw['locations']) ? raw['locations'] : {};
  const toolsIn = isObj(raw['tools']) ? raw['tools'] : {};
  const managersIn = isObj(raw['managers']) ? raw['managers'] : {};

  const state: GameState = {
    ...fresh,
    coins: count(raw['coins'], 'coins'),
    lifetimeEarnings: count(raw['lifetimeEarnings'], 'lifetimeEarnings'),
    playTimeSeconds: count(raw['playTimeSeconds'], 'playTimeSeconds'),
    reputation: count(raw['reputation'], 'reputation', true),
    timesSold: count(raw['timesSold'], 'timesSold', true),
    handRepairs: count(raw['handRepairs'], 'handRepairs', true),
  };
  // All-time earnings can never be below this run's.
  state.totalEarnings = Math.max(count(raw['totalEarnings'], 'totalEarnings'), state.lifetimeEarnings);
  for (const d of config.devices) {
    const v = devicesIn[d.id];
    if (v === undefined) continue;
    if (!isObj(v)) throw new SaveError(`devices.${d.id} is malformed`);
    state.devices[d.id] = {
      unlocked: flag(v['unlocked'], `devices.${d.id}.unlocked`) || d.unlockCost === 0,
      technicians: count(v['technicians'], `devices.${d.id}.technicians`, true),
    };
  }
  for (const l of config.locations) {
    const v = locationsIn[l.id];
    if (v === undefined) continue;
    if (!isObj(v)) throw new SaveError(`locations.${l.id} is malformed`);
    state.locations[l.id] = { unlocked: flag(v['unlocked'], `locations.${l.id}.unlocked`) || l.unlockCost === 0 };
  }
  for (const t of config.tools) state.tools[t.id] = flag(toolsIn[t.id], `tools.${t.id}`);
  for (const l of config.locations) state.managers[l.id] = flag(managersIn[l.id], `managers.${l.id}`);
  const partsIn = isObj(raw['parts']) ? raw['parts'] : {};
  const gadgetsIn = isObj(raw['gadgets']) ? raw['gadgets'] : {};
  const progressIn = isObj(raw['salvageProgress']) ? raw['salvageProgress'] : {};
  for (const p of config.salvage.parts) {
    if (partsIn[p.id] !== undefined) state.parts[p.id] = count(partsIn[p.id], `parts.${p.id}`, true);
  }
  for (const g of config.gadgets) state.gadgets[g.id] = flag(gadgetsIn[g.id], `gadgets.${g.id}`);
  const achievementsIn = isObj(raw['achievements']) ? raw['achievements'] : {};
  for (const a of config.achievements) state.achievements[a.id] = flag(achievementsIn[a.id], `achievements.${a.id}`);
  for (const d of config.devices) {
    if (progressIn[d.id] !== undefined) state.salvageProgress[d.id] = count(progressIn[d.id], `salvageProgress.${d.id}`);
  }
  state.goldenScrews = count(raw['goldenScrews'], 'goldenScrews', true);
  const repairsIn = isObj(raw['deviceRepairs']) ? raw['deviceRepairs'] : {};
  for (const d of config.devices) {
    if (repairsIn[d.id] !== undefined) state.deviceRepairs[d.id] = count(repairsIn[d.id], `deviceRepairs.${d.id}`);
  }
  const reachedIn = isObj(raw['runMilestones']) ? raw['runMilestones'] : {};
  const bestIn = isObj(raw['bestRunTimes']) ? raw['bestRunTimes'] : {};
  for (const m of config.runMilestones) {
    state.runMilestones[m.id] = flag(reachedIn[m.id], `runMilestones.${m.id}`);
    if (bestIn[m.id] !== undefined) state.bestRunTimes[m.id] = count(bestIn[m.id], `bestRunTimes.${m.id}`);
  }
  // Never more than the config allows (it may have been lowered since).
  state.incomeBoostSeconds = Math.min(
    raw['incomeBoostSeconds'] === undefined ? 0 : count(raw['incomeBoostSeconds'], 'incomeBoostSeconds'),
    config.boosts.maxActiveHours * 3600,
  );
  const decorIn = isObj(raw['decor']) ? raw['decor'] : {};
  for (const d of config.decor.items) state.decor[d.id] = flag(decorIn[d.id], `decor.${d.id}`);
  const themesIn = isObj(raw['themes']) ? raw['themes'] : {};
  for (const t of config.decor.themes) state.themes[t.id] = flag(themesIn[t.id], `themes.${t.id}`) || t.cost === 0;
  // Wear a theme you own; anything else falls back to the default.
  const wearing = raw['theme'];
  if (typeof wearing === 'string' && state.themes[wearing]) state.theme = wearing;
  state.orders = normalizeOrders(raw['orders'], config);
  state.nextOrderId = Math.max(
    raw['nextOrderId'] === undefined ? 1 : count(raw['nextOrderId'], 'nextOrderId', true),
    ...state.orders.map((o) => o.id + 1),
  );
  // Stand somewhere you've actually opened; anything else falls back to the starting location.
  const here = raw['currentLocation'];
  if (typeof here === 'string' && state.locations[here]?.unlocked) state.currentLocation = here;
  return state;
}

/**
 * Orders that no longer fit the config (a removed device or size, a kind that changed) are
 * dropped; the board refills itself. Extra orders beyond the slots are dropped too.
 */
function normalizeOrders(raw: unknown, config: EconomyConfig): Order[] {
  if (!Array.isArray(raw)) return [];
  const out: Order[] = [];
  const kinds: readonly string[] = ORDER_KINDS;
  for (const [i, o] of raw.entries()) {
    if (!isObj(o)) throw new SaveError(`orders[${i}] is malformed`);
    const kind = o['kind'];
    const size = o['size'];
    const device = o['device'];
    if (typeof kind !== 'string' || !kinds.includes(kind)) continue;
    if (typeof size !== 'string' || !config.orders.sizes.some((s) => s.id === size)) continue;
    if (kind === 'repair-device' && (typeof device !== 'string' || !config.devices.some((d) => d.id === device))) continue;
    const order: Order = {
      id: count(o['id'], `orders[${i}].id`, true),
      kind: kind as OrderKind,
      size,
      target: count(o['target'], `orders[${i}].target`),
      start: count(o['start'], `orders[${i}].start`),
      reward: count(o['reward'], `orders[${i}].reward`, true),
    };
    if (kind === 'repair-device') order.device = device as string;
    if (order.target <= 0 || out.some((x) => x.id === order.id)) continue;
    out.push(order);
  }
  return out.slice(0, config.orders.slots);
}

/** Parse save JSON (any supported version) into a current SaveFile. Throws SaveError. */
export function parseSave(text: string, config: EconomyConfig = economy): { save: SaveFile; migratedFrom: number | null } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new SaveError('not valid JSON');
  }
  if (!isObj(data)) throw new SaveError('not a save');
  const version = data['saveVersion'];
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) throw new SaveError('missing save version');
  if (version > SAVE_VERSION) throw new SaveError(`made by a newer version of the game (save v${version})`);
  let json: Json = data;
  for (let v = version; v < SAVE_VERSION; v++) {
    const migrate = MIGRATIONS[v];
    if (!migrate) throw new SaveError(`no migration from save v${v}`);
    json = migrate(json);
  }
  const lastSavedAt = json['lastSavedAt'];
  if (typeof lastSavedAt !== 'number' || !Number.isFinite(lastSavedAt)) throw new SaveError('missing save time');
  const state = normalizeState(json['state'], config);
  return { save: { saveVersion: SAVE_VERSION, lastSavedAt, state }, migratedFrom: version < SAVE_VERSION ? version : null };
}

export function serializeSave(state: GameState, now: number): string {
  const save: SaveFile = { saveVersion: SAVE_VERSION, lastSavedAt: now, state: { ...state, saveVersion: SAVE_VERSION } };
  return JSON.stringify(save);
}

// ---------- storage ----------

export function writeSave(store: KeyValueStore, state: GameState, now: number): void {
  store.setItem(SAVE_KEY, serializeSave(state, now));
}

/** Read the save. An unreadable one is copied to BACKUP_KEY so it's never lost. */
export function readSave(store: KeyValueStore, config: EconomyConfig = economy, keepBackup = true): LoadResult {
  const raw = store.getItem(SAVE_KEY);
  if (raw === null) return { kind: 'none' };
  try {
    const { save, migratedFrom } = parseSave(raw, config);
    return { kind: 'ok', save, migratedFrom };
  } catch (e) {
    let backupKept = false;
    try {
      if (keepBackup) {
        store.setItem(BACKUP_KEY, raw);
        backupKept = true;
      }
    } catch {
      // The caller must preserve the original save when this copy fails.
    }
    return { kind: 'error', error: e instanceof Error ? e.message : String(e), raw, backupKept };
  }
}

// ---------- save codes ----------

function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function fromBase64(code: string): string {
  const bin = atob(code);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

/** A copy-paste code for moving a shop to another device. */
export function exportCode(state: GameState, now: number): string {
  return CODE_PREFIX + toBase64(serializeSave(state, now));
}

/** Read a save code. Whitespace and line breaks (from chat apps) are ignored. Throws SaveError. */
export function importCode(code: string, config: EconomyConfig = economy): SaveFile {
  const clean = code.replace(/\s+/g, '');
  if (!clean.startsWith(CODE_PREFIX)) throw new SaveError("that doesn't look like a save code");
  let text: string;
  try {
    text = fromBase64(clean.slice(CODE_PREFIX.length));
  } catch {
    throw new SaveError('the code is incomplete or damaged');
  }
  return parseSave(text, config).save;
}
