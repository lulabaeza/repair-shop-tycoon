import { describe, expect, it } from 'vitest';
import { totalIncomePerSecond } from '../src/core/economy';
import { createInitialState, type GameState } from '../src/core/state';
import { stepFixed, tick, TICK_SECONDS, TICKS_PER_SECOND } from '../src/core/tick';

function withPhones(n: number): GameState {
  const s = createInitialState();
  return { ...s, devices: { ...s.devices, smartphone: { unlocked: true, technicians: n } } };
}

describe('tick', () => {
  it('runs at 10 ticks per second', () => {
    expect(TICKS_PER_SECOND).toBe(10);
    expect(TICK_SECONDS).toBeCloseTo(0.1, 12);
  });

  it('adds income * dt and play time', () => {
    const s = withPhones(3);
    const next = tick(s, 2);
    expect(next.coins).toBeCloseTo(totalIncomePerSecond(s) * 2, 10);
    expect(next.lifetimeEarnings).toBeCloseTo(next.coins, 10);
    expect(next.playTimeSeconds).toBe(2);
  });

  it('one big tick equals many small ticks (so offline can reuse it)', () => {
    const s = withPhones(12);
    let small = s;
    for (let i = 0; i < 600; i++) small = tick(small, TICK_SECONDS);
    const big = tick(s, 60);
    expect(small.coins).toBeCloseTo(big.coins, 6);
    expect(small.playTimeSeconds).toBeCloseTo(60, 6);
  });

  it('applies the tap boost to the tapped bench', () => {
    const s = withPhones(4);
    expect(tick(s, 1, { boostedDeviceId: 'smartphone' }).coins).toBeCloseTo(tick(s, 1).coins * 2, 10);
  });

  it('ignores zero, negative and NaN dt', () => {
    const s = withPhones(1);
    expect(tick(s, 0)).toBe(s);
    expect(tick(s, -1)).toBe(s);
    expect(tick(s, NaN)).toBe(s);
  });
});

describe('stepFixed', () => {
  it('runs whole ticks and carries the remainder', () => {
    const r = stepFixed(withPhones(1), 0, 0.35);
    expect(r.steps).toBe(3);
    expect(r.accumulator).toBeCloseTo(0.05, 10);
    expect(r.alpha).toBeCloseTo(0.5, 6);
  });

  it('accumulates across frames (16 ms frames)', () => {
    let s = withPhones(1);
    let acc = 0;
    let steps = 0;
    for (let i = 0; i < 60; i++) {
      const r = stepFixed(s, acc, 1 / 60);
      s = r.state;
      acc = r.accumulator;
      steps += r.steps;
    }
    expect(steps).toBe(10); // 60 frames at 60 fps = 1 s = 10 ticks, despite float drift
    expect(s.playTimeSeconds).toBeCloseTo(1, 6);
  });

  it('caps catch-up after a long pause', () => {
    const r = stepFixed(withPhones(1), 0, 3600, {}, 50);
    expect(r.steps).toBe(50);
    expect(r.accumulator).toBeLessThanOrEqual(TICK_SECONDS);
  });
});
