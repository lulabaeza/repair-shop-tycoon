import { describe, expect, it } from 'vitest';
import { hireManager } from '../src/core/actions';
import { economy } from '../src/core/config';
import { applyOffline, computeOffline } from '../src/core/offline';
import {
  BACKUP_KEY,
  CODE_PREFIX,
  exportCode,
  importCode,
  parseSave,
  readSave,
  SAVE_KEY,
  SaveError,
  serializeSave,
  writeSave,
  type KeyValueStore,
} from '../src/core/save';
import { createInitialState, SAVE_VERSION, type GameState } from '../src/core/state';
import { locationIncomePerSecond, manualRepairPayout } from '../src/core/economy';

function memoryStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

function midGame(): GameState {
  const s = createInitialState();
  s.coins = 12345.678;
  s.lifetimeEarnings = 99999;
  s.totalEarnings = 99999;
  s.playTimeSeconds = 1234.5;
  s.devices['smartphone'] = { unlocked: true, technicians: 30 };
  s.devices['tablet'] = { unlocked: true, technicians: 12 };
  s.devices['laptop'] = { unlocked: true, technicians: 4 };
  s.locations['storefront'] = { unlocked: true };
  s.tools['electric-screwdriver'] = true;
  s.managers['kitchen-table'] = true;
  return s;
}

const HOUR = 3600 * 1000;
const T0 = Date.UTC(2026, 11, 12, 12, 0, 0);

describe('managers', () => {
  it('hireManager needs an open location and the coins, and only happens once', () => {
    const cost = economy.managers.costPerLocation['kitchen-table']!;
    const s = { ...createInitialState(), coins: cost + 5 };
    const hired = hireManager(s, 'kitchen-table');
    expect(hired.managers['kitchen-table']).toBe(true);
    expect(hired.coins).toBe(5);
    expect(hireManager(hired, 'kitchen-table')).toBe(hired);
    const rich = { ...createInitialState(), coins: 1e12 };
    expect(hireManager(rich, 'storefront')).toBe(rich); // storefront not open yet
    const poor = createInitialState();
    expect(hireManager(poor, 'kitchen-table')).toBe(poor);
  });
});

describe('offline earnings', () => {
  it('earns income/s × time away, only for managed locations', () => {
    const s = midGame();
    const r = computeOffline(s, T0, T0 + HOUR);
    const kitchenRate = locationIncomePerSecond(s, 'kitchen-table');
    expect(locationIncomePerSecond(s, 'storefront')).toBeGreaterThan(0); // laptops earn online…
    expect(r.earned).toBeCloseTo(kitchenRate * 3600, 6); // …but the storefront has no manager
    expect(r.seconds).toBe(3600);
    expect(r.capped).toBe(false);
    expect(r.anyManager).toBe(true);
    expect(r.repairs).toBeGreaterThan(0);
  });

  it('matches what the open game would have earned in the same time (managed locations)', () => {
    const s = midGame();
    s.devices['laptop'] = { unlocked: true, technicians: 0 }; // only kitchen-table income
    const r = computeOffline(s, T0, T0 + 600 * 1000);
    const after = applyOffline(s, r);
    expect(after.coins - s.coins).toBeCloseTo(locationIncomePerSecond(s, 'kitchen-table') * 600, 6);
    expect(after.lifetimeEarnings - s.lifetimeEarnings).toBeCloseTo(r.earned, 6);
    expect(after.playTimeSeconds).toBeCloseTo(s.playTimeSeconds + 600, 6);
  });

  it('is capped at offlineCapHours', () => {
    const s = midGame();
    const r = computeOffline(s, T0, T0 + 30 * HOUR);
    expect(r.seconds).toBe(economy.global.offlineCapHours * 3600);
    expect(r.capped).toBe(true);
    expect(r.awaySeconds).toBe(30 * 3600);
  });

  it('earns nothing without a manager (and says so)', () => {
    const s = midGame();
    s.managers['kitchen-table'] = false;
    const r = computeOffline(s, T0, T0 + HOUR);
    expect(r.earned).toBe(0);
    expect(r.anyManager).toBe(false);
  });

  it('earns nothing if the clock went backwards', () => {
    const r = computeOffline(midGame(), T0, T0 - HOUR);
    expect(r).toMatchObject({ earned: 0, seconds: 0, clockWentBack: true });
    expect(applyOffline(midGame(), r).coins).toBe(midGame().coins);
  });
});

describe('save file', () => {
  it('round-trips the full state', () => {
    const s = midGame();
    const { save, migratedFrom } = parseSave(serializeSave(s, T0));
    expect(save.state).toEqual(s);
    expect(save.lastSavedAt).toBe(T0);
    expect(save.saveVersion).toBe(SAVE_VERSION);
    expect(migratedFrom).toBeNull();
  });

  it('migrates a v1 save (before managers)', () => {
    const s = midGame();
    const { managers: _drop, ...v1State } = { ...s, saveVersion: 1 };
    void _drop;
    const v1 = JSON.stringify({ saveVersion: 1, lastSavedAt: T0, state: v1State });
    const { save, migratedFrom } = parseSave(v1);
    expect(migratedFrom).toBe(1);
    expect(save.state.managers).toEqual({ 'kitchen-table': false, storefront: false, 'mall-kiosk': false });
    expect(save.state.devices).toEqual(s.devices);
    expect(save.state.coins).toBe(s.coins);
  });

  it('migrates a v3 save (before salvage): empty shelf, no gadgets', () => {
    const s = midGame();
    const { parts: _p, gadgets: _g, salvageProgress: _sp, ...v3State } = { ...s, saveVersion: 3 };
    void [_p, _g, _sp];
    const { save, migratedFrom } = parseSave(JSON.stringify({ saveVersion: 3, lastSavedAt: T0, state: v3State }));
    expect(migratedFrom).toBe(3);
    expect(save.state).toEqual(s);
    expect(Object.values(save.state.parts).every((n) => n === 0)).toBe(true);
    expect(Object.values(save.state.gadgets).every((g) => g === false)).toBe(true);
  });

  it('round-trips parts, gadgets and bench progress, and rejects a broken part count', () => {
    const s = midGame();
    s.parts['screw'] = 7;
    s.parts['vintage-chip'] = 1;
    s.gadgets['custom-charger'] = true;
    s.salvageProgress['smartphone'] = 3.25;
    expect(parseSave(serializeSave(s, T0)).save.state).toEqual(s);
    const broken = { ...s, parts: { ...s.parts, screw: -2 } };
    expect(() => parseSave(JSON.stringify({ saveVersion: SAVE_VERSION, lastSavedAt: T0, state: broken }))).toThrow(/parts\.screw/);
  });

  it('fills in things added to the config since the save and drops unknown ids', () => {
    const s = midGame() as unknown as { devices: Record<string, unknown>; tools: Record<string, unknown> };
    delete s.devices['game-console'];
    s.devices['pager'] = { unlocked: true, technicians: 3 };
    delete s.tools['soldering-station'];
    const { save } = parseSave(JSON.stringify({ saveVersion: SAVE_VERSION, lastSavedAt: T0, state: s }));
    expect(save.state.devices['game-console']).toEqual({ unlocked: false, technicians: 0 });
    expect(save.state.devices['pager']).toBeUndefined();
    expect(save.state.tools['soldering-station']).toBe(false);
  });

  it('rejects broken or hostile saves with a readable reason', () => {
    const bad = (state: unknown, extra: object = {}) =>
      JSON.stringify({ saveVersion: SAVE_VERSION, lastSavedAt: T0, state, ...extra });
    expect(() => parseSave('{oops')).toThrow(SaveError);
    expect(() => parseSave(JSON.stringify({ hello: 1 }))).toThrow(/version/);
    expect(() => parseSave(bad(midGame(), { saveVersion: 99 }))).toThrow(/newer version/);
    expect(() => parseSave(bad({ ...midGame(), coins: -5 }))).toThrow(/coins/);
    expect(() => parseSave(bad({ ...midGame(), coins: 'lots' }))).toThrow(/coins/);
    expect(() => parseSave(bad({ ...midGame(), devices: { smartphone: { unlocked: true, technicians: 1.5 } } }))).toThrow(/technicians/);
    expect(() => parseSave(bad(midGame(), { lastSavedAt: 'yesterday' }))).toThrow(/save time/);
  });

  it('readSave: nothing saved, a good save, and an unreadable one kept as a backup', () => {
    const store = memoryStore();
    expect(readSave(store).kind).toBe('none');
    writeSave(store, midGame(), T0);
    const ok = readSave(store);
    expect(ok.kind).toBe('ok');
    store.setItem(SAVE_KEY, '{"broken');
    const err = readSave(store);
    expect(err.kind).toBe('error');
    expect(store.getItem(BACKUP_KEY)).toBe('{"broken');
  });
});

describe('save codes', () => {
  it('export → import restores the same shop', () => {
    const s = midGame();
    const code = exportCode(s, T0);
    expect(code.startsWith(CODE_PREFIX)).toBe(true);
    expect(importCode(code).state).toEqual(s);
  });

  it('survives line breaks and spaces from chat apps', () => {
    const code = exportCode(midGame(), T0);
    const mangled = `  ${code.slice(0, 20)}\n${code.slice(20, 50)} \r\n${code.slice(50)}  `;
    expect(importCode(mangled).state).toEqual(midGame());
  });

  it('rejects wrong or damaged codes', () => {
    expect(() => importCode('hello')).toThrow(/save code/);
    expect(() => importCode(CODE_PREFIX + '!!!notbase64')).toThrow(SaveError);
    const code = exportCode(midGame(), T0);
    expect(() => importCode(code.slice(0, code.length - 30))).toThrow(SaveError);
  });
});

describe('manager perks', () => {
  it('a manager adds incomeBonus to technicians and hand repairs at its own location only', () => {
    const s = midGame();
    s.managers['kitchen-table'] = false;
    const phone0 = locationIncomePerSecond(s, 'kitchen-table');
    const store0 = locationIncomePerSecond(s, 'storefront');
    const hand0 = manualRepairPayout(s, 'smartphone');
    s.managers['kitchen-table'] = true;
    const bonus = 1 + economy.managers.incomeBonus['kitchen-table']!;
    expect(locationIncomePerSecond(s, 'kitchen-table')).toBeCloseTo(phone0 * bonus, 9);
    expect(manualRepairPayout(s, 'smartphone')).toBeCloseTo(hand0 * bonus, 9);
    expect(locationIncomePerSecond(s, 'storefront')).toBeCloseTo(store0, 9);
  });
});
