import { describe, expect, it } from 'vitest';
import { defaultSimOptions, simulate } from '../scripts/simulation';

describe('balance simulation', () => {
  const hour = defaultSimOptions({ maxSeconds: 2 * 3600 });

  it('is deterministic', () => {
    const a = simulate(hour);
    const b = simulate(hour);
    expect(a.firsts).toEqual(b.firsts);
    expect(a.final).toEqual(b.final);
  });

  it('unlocks every v1 device in order within two hours for every player style', () => {
    for (const player of ['active', 'no-boost', 'idle'] as const) {
      const r = simulate({ ...hour, player });
      const order = ['tablet', 'flip-phone', 'laptop', 'game-console'].map((id) => r.firsts[`device:${id}`]);
      for (const t of order) expect(t).toBeDefined();
      for (let i = 1; i < order.length; i++) expect(order[i]!).toBeGreaterThan(order[i - 1]!);
      expect(r.firsts['location:storefront']).toBeLessThanOrEqual(r.firsts['device:laptop']!);
    }
  });

  it('idle player reaches the tablet close to the sheet (3 min)', () => {
    const r = simulate({ ...hour, player: 'idle' });
    expect(r.firsts['device:tablet']! / 60).toBeGreaterThan(2);
    expect(r.firsts['device:tablet']! / 60).toBeLessThan(4);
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
