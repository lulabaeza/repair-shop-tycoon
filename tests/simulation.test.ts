import { describe, expect, it } from 'vitest';
import { defaultSimOptions, simulate } from '../scripts/simulation';
import { economy } from '../src/core/config';

describe('balance simulation', () => {
  const hour = defaultSimOptions({ maxSeconds: 2 * 3600 });

  it('is deterministic', () => {
    const a = simulate(hour);
    const b = simulate(hour);
    expect(a.firsts).toEqual(b.firsts);
    expect(a.final).toEqual(b.final);
  });

  it('goal-follower (the reference player) hits the storefront and mall kiosk targets', () => {
    const r = simulate(defaultSimOptions({ player: 'goal', maxSeconds: 4 * 3600 }));
    const [sLo, sHi] = economy.pacingTargets.storefrontMinutes;
    const [kLo, kHi] = economy.pacingTargets.mallKioskMinutes;
    expect(r.firsts['location:storefront']! / 60).toBeGreaterThanOrEqual(sLo);
    expect(r.firsts['location:storefront']! / 60).toBeLessThanOrEqual(sHi);
    expect(r.firsts['location:mall-kiosk']! / 60).toBeGreaterThanOrEqual(kLo);
    expect(r.firsts['location:mall-kiosk']! / 60).toBeLessThanOrEqual(kHi);
    for (const d of economy.devices) if (d.unlockCost > 0) expect(r.firsts[`device:${d.id}`], d.id).toBeDefined();
  });

  it('every player style reaches the storefront within 3 hours, opening it before its devices', () => {
    for (const player of ['goal', 'active', 'no-boost', 'idle'] as const) {
      const r = simulate(defaultSimOptions({ player, maxSeconds: 3 * 3600 }));
      expect(r.firsts['device:tablet']!, player).toBeLessThan(r.firsts['device:flip-phone']!);
      expect(r.firsts['location:storefront'], player).toBeDefined();
      expect(r.firsts['location:storefront']!).toBeLessThanOrEqual(r.firsts['device:laptop'] ?? Infinity);
      expect(r.firsts['location:storefront']!).toBeLessThanOrEqual(r.firsts['device:game-console'] ?? Infinity);
    }
  });

  it('buys every tool', () => {
    const r = simulate(defaultSimOptions({ player: 'goal', maxSeconds: 3 * 3600 }));
    for (const id of ['electric-screwdriver', 'magnifying-lamp', 'ultrasonic-cleaner', 'soldering-station']) {
      expect(r.firsts[`tool:${id}`], id).toBeDefined();
    }
  });

  it('goal-follower reaches the tablet close to the sheet (3 min)', () => {
    const r = simulate({ ...hour, player: 'goal' });
    expect(r.firsts['device:tablet']! / 60).toBeGreaterThan(2);
    expect(r.firsts['device:tablet']! / 60).toBeLessThan(5);
  });

  it('meets the early targets: first purchase within 30 s, first technician within 3 min', () => {
    const r = simulate(hour);
    expect(r.firsts['first-purchase']).toBeLessThanOrEqual(30);
    expect(r.firsts['first-technician']).toBeLessThanOrEqual(180);
  });

  it('never ends with negative coins and records snapshots in time order', () => {
    const r = simulate(hour);
    expect(r.final.coins).toBeGreaterThanOrEqual(0);
    const times = r.snapshots.map((s) => s.t);
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(r.snapshots.at(-1)!.t).toBe(2 * 3600);
  });
});
