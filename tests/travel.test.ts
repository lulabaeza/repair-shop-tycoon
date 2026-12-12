import { describe, expect, it } from 'vitest';
import { travel, unlockLocation } from '../src/core/actions';
import { economy } from '../src/core/config';
import { Game } from '../src/core/game';
import { parseSave, serializeSave } from '../src/core/save';
import { createInitialState, SAVE_VERSION, type GameState } from '../src/core/state';

const T0 = Date.UTC(2026, 11, 12);

function opened(): GameState {
  const s = createInitialState();
  s.coins = 1e12;
  for (const id of Object.keys(s.locations)) s.locations[id] = { unlocked: true };
  for (const d of economy.devices) s.devices[d.id] = { unlocked: true, technicians: 0 };
  return s;
}

describe('current location', () => {
  it('starts at the kitchen table', () => {
    expect(createInitialState().currentLocation).toBe('kitchen-table');
  });

  it('travel only goes to open locations', () => {
    const fresh = createInitialState();
    expect(travel(fresh, 'storefront')).toBe(fresh);
    expect(travel(fresh, 'kitchen-table')).toBe(fresh);
    expect(travel(opened(), 'storefront').currentLocation).toBe('storefront');
  });

  it('customers only bring devices of the current location', () => {
    for (const loc of ['kitchen-table', 'storefront']) {
      for (const r of [0, 0.34, 0.67, 0.999]) {
        const g = new Game(travel(opened(), loc), economy, () => r);
        g.frame(economy.manualRepair.customerArrivalSeconds + 0.1);
        const device = economy.devices.find((d) => d.id === g.flow.deviceId)!;
        expect(device.location, `${loc} ${r}`).toBe(loc);
      }
    }
  });

  it('a new location gets customers with devices from elsewhere until its first device is unlocked', () => {
    const s = createInitialState();
    s.locations['storefront'] = { unlocked: true };
    s.devices['tablet'] = { unlocked: true, technicians: 0 };
    const here = travel(s, 'storefront');
    for (const r of [0, 0.5, 0.999]) {
      const g = new Game(here, economy, () => r);
      g.frame(economy.manualRepair.customerArrivalSeconds + 0.1);
      expect(['smartphone', 'tablet'], `${r}`).toContain(g.flow.deviceId);
    }
    const withLaptop = { ...here, devices: { ...here.devices, laptop: { unlocked: true, technicians: 0 } } };
    const g = new Game(withLaptop, economy, () => 0);
    g.frame(economy.manualRepair.customerArrivalSeconds + 0.1);
    expect(g.flow.deviceId).toBe('laptop');
  });

  it('Game.travel resets the customer and puts down a repair without penalty', () => {
    const g = new Game(opened());
    const events: string[] = [];
    g.on((e) => events.push(e.type));
    g.frame(economy.manualRepair.customerArrivalSeconds + 0.1);
    expect(g.beginRepair()).not.toBeNull();
    const coins = g.state.coins;
    expect(g.travel('storefront')).toBe(true);
    expect(g.session).toBeNull();
    expect(g.flow.phase).toBe('empty');
    expect(g.state.coins).toBe(coins);
    expect(events).toContain('traveled');
    expect(g.travel('storefront')).toBe(false);
  });
});

describe('opening locations', () => {
  it('goes in order: the kiosk waits for the storefront', () => {
    const s = { ...createInitialState(), coins: 1e12 };
    expect(unlockLocation(s, 'mall-kiosk')).toBe(s);
    const store = unlockLocation(s, 'storefront');
    expect(store.locations['storefront']?.unlocked).toBe(true);
    expect(unlockLocation(store, 'mall-kiosk').locations['mall-kiosk']?.unlocked).toBe(true);
  });
});

describe('saving the location', () => {
  it('round-trips the current location', () => {
    const s = travel(opened(), 'mall-kiosk');
    expect(parseSave(serializeSave(s, T0)).save.state.currentLocation).toBe('mall-kiosk');
  });

  it('migrates a v2 save (before locations) to the kitchen table', () => {
    const { currentLocation: _drop, ...v2 } = { ...opened(), saveVersion: 2 };
    void _drop;
    const { save, migratedFrom } = parseSave(JSON.stringify({ saveVersion: 2, lastSavedAt: T0, state: v2 }));
    expect(migratedFrom).toBe(2);
    expect(save.saveVersion).toBe(SAVE_VERSION);
    expect(save.state.currentLocation).toBe('kitchen-table');
  });

  it('falls back to the kitchen table for a locked or unknown location', () => {
    for (const here of ['storefront', 'the-moon', 7]) {
      const s = { ...createInitialState(), currentLocation: here };
      const text = JSON.stringify({ saveVersion: SAVE_VERSION, lastSavedAt: T0, state: s });
      expect(parseSave(text).save.state.currentLocation).toBe('kitchen-table');
    }
  });
});
