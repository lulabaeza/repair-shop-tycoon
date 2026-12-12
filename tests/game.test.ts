import { describe, expect, it } from 'vitest';
import { economy } from '../src/core/config';
import { CLOSEUP_DEVICES, Game, type GameEvent } from '../src/core/game';
import {
  beginBenchRepair,
  cancelBenchRepair,
  chooseCustomerDevice,
  createShopFlow,
  finishBenchRepair,
  updateShopFlow,
} from '../src/core/shopFlow';
import { createInitialState } from '../src/core/state';

const pause = economy.manualRepair.customerArrivalSeconds;
const SMARTPHONE_TAPS = ['screw-left', 'screw-right', 'old-screen', 'new-screen', 'power-button'];

describe('shop flow', () => {
  it('a customer arrives after the configured pause and waits forever', () => {
    const state = createInitialState();
    let f = createShopFlow();
    f = updateShopFlow(f, pause / 2, state, ['smartphone']);
    expect(f.phase).toBe('empty');
    f = updateShopFlow(f, pause, state, ['smartphone']);
    expect(f).toMatchObject({ phase: 'waiting', deviceId: 'smartphone' });
    const later = updateShopFlow(f, 99999, state, ['smartphone']);
    expect(later).toBe(f); // nobody gets impatient
  });

  it('only brings unlocked devices from the candidate list', () => {
    const state = createInitialState();
    expect(chooseCustomerDevice(state, ['tablet'])).toBeNull();
    expect(chooseCustomerDevice(state, ['tablet', 'smartphone'], () => 0.99)).toBe('smartphone');
    const unlocked = { ...state, devices: { ...state.devices, tablet: { unlocked: true, technicians: 0 } } };
    expect(chooseCustomerDevice(unlocked, ['smartphone', 'tablet'], () => 0)).toBe('smartphone');
    expect(chooseCustomerDevice(unlocked, ['smartphone', 'tablet'], () => 0.99)).toBe('tablet');
    // random() returning exactly 1 must not overflow
    expect(chooseCustomerDevice(unlocked, ['smartphone', 'tablet'], () => 1)).toBe('tablet');
  });

  it('repair → finish starts the pause again; cancel keeps the customer waiting', () => {
    const waiting = { ...createShopFlow(), phase: 'waiting' as const, deviceId: 'smartphone', arrivalIn: 0 };
    const repairing = beginBenchRepair(waiting);
    expect(repairing.phase).toBe('repairing');
    expect(cancelBenchRepair(repairing)).toEqual(waiting);
    const done = finishBenchRepair(repairing);
    expect(done).toMatchObject({ phase: 'empty', deviceId: null, arrivalIn: pause, served: 1 });
    // Out-of-order calls do nothing.
    expect(beginBenchRepair(done)).toBe(done);
    expect(finishBenchRepair(waiting)).toBe(waiting);
  });
});

describe('Game runtime', () => {
  function gameWithCustomer(): Game {
    const g = new Game(createInitialState(), economy, () => 0);
    g.frame(pause + 0.2);
    expect(g.flow.phase).toBe('waiting');
    return g;
  }

  it('only offers devices with close-up art (smartphone in M3)', () => {
    expect(CLOSEUP_DEVICES).toContain('smartphone');
  });

  it('plays a whole hand repair and pays the payout exactly once', () => {
    const g = gameWithCustomer();
    const events: GameEvent[] = [];
    g.on((e) => events.push(e));

    expect(g.beginRepair()).not.toBeNull();
    expect(g.flow.phase).toBe('repairing');
    const results = SMARTPHONE_TAPS.map((t) => g.tap(t));
    expect(results.at(-1)).toBe('repair-done');
    expect(g.state.coins).toBe(5);
    expect(events.filter((e) => e.type === 'paid')).toEqual([{ type: 'paid', amount: 5, deviceId: 'smartphone' }]);
    // random() = 0 always wins both salvage rolls: a smartphone part and the rare part.
    expect(events.filter((e) => e.type === 'salvaged')).toHaveLength(1);
    expect(g.state.parts['screen']).toBe(1);
    expect(g.state.parts['vintage-chip']).toBe(1);

    g.tap('power-button'); // extra taps after the end are harmless
    expect(g.state.coins).toBe(5);

    g.finishRepair();
    expect(g.session).toBeNull();
    expect(g.flow).toMatchObject({ phase: 'empty', served: 1 });
    g.frame(pause + 0.2);
    expect(g.flow.phase).toBe('waiting');
  });

  it('cannot start a repair with nobody waiting, and taps without a repair do nothing', () => {
    const g = new Game();
    expect(g.beginRepair()).toBeNull();
    expect(g.tap('screw-left')).toBe('ignored');
    expect(g.state.coins).toBe(0);
  });

  it('cancelling leaves the customer waiting and pays nothing', () => {
    const g = gameWithCustomer();
    g.beginRepair();
    g.tap('screw-left');
    g.cancelRepair();
    expect(g.session).toBeNull();
    expect(g.flow.phase).toBe('waiting');
    expect(g.state.coins).toBe(0);
    // Starting again begins from the first step.
    expect(g.beginRepair()!.stepIndex).toBe(0);
  });

  it('frame() advances time in fixed ticks', () => {
    const g = new Game();
    g.frame(0.25);
    expect(g.state.playTimeSeconds).toBeCloseTo(0.2, 10);
    expect(g.alpha).toBeCloseTo(0.5, 6);
  });
});
