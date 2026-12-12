/**
 * Game runtime: owns the state and advances it. No DOM or Pixi: renderers and UI read
 * from it and call its methods; they never own game state.
 */
import { DEVICE_CONTENT } from '../data/devices';
import { completeManualRepair } from './actions';
import { economy, type EconomyConfig } from './config';
import { startRepair, tapTarget, type RepairSession, type TapResult } from './repair';
import {
  beginBenchRepair,
  cancelBenchRepair,
  createShopFlow,
  finishBenchRepair,
  updateShopFlow,
  type ShopFlow,
} from './shopFlow';
import { createInitialState, type GameState } from './state';
import { stepFixed, TICK_SECONDS, type TickOptions } from './tick';

export type GameEvent = { type: 'paid'; amount: number; deviceId: string };

/** Devices customers can bring right now: those with close-up art. */
export const CLOSEUP_DEVICES: readonly string[] = Object.entries(DEVICE_CONTENT)
  .filter(([, c]) => c.closeupReady)
  .map(([id]) => id);

export class Game {
  state: GameState;
  flow: ShopFlow;
  session: RepairSession | null = null;
  private accumulator = 0;
  private readonly listeners = new Set<(e: GameEvent) => void>();

  constructor(
    state: GameState = createInitialState(),
    private readonly config: EconomyConfig = economy,
    private readonly random: () => number = Math.random,
  ) {
    this.state = state;
    this.flow = createShopFlow(config);
  }

  on(listener: (e: GameEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(e: GameEvent): void {
    for (const l of this.listeners) l(e);
  }

  /** Advance by real elapsed seconds (called once per display frame). */
  frame(elapsedSeconds: number, options: TickOptions = {}): void {
    const r = stepFixed(this.state, this.accumulator, elapsedSeconds, options, undefined, this.config);
    this.state = r.state;
    this.accumulator = r.accumulator;
    if (r.steps > 0) {
      this.flow = updateShopFlow(this.flow, r.steps * TICK_SECONDS, this.state, CLOSEUP_DEVICES, this.random);
    }
  }

  /** Render interpolation factor (0..1) into the next tick. */
  get alpha(): number {
    return Math.min(1, this.accumulator / TICK_SECONDS);
  }

  /** Player tapped the bench while a customer waits. Returns the new session or null. */
  beginRepair(): RepairSession | null {
    if (this.flow.phase !== 'waiting' || !this.flow.deviceId) return null;
    this.flow = beginBenchRepair(this.flow);
    this.session = startRepair(this.flow.deviceId!, this.config);
    return this.session;
  }

  /** Player tapped a target in the close-up. Pays out the moment the repair completes. */
  tap(target: string): TapResult {
    if (!this.session) return 'ignored';
    const { session, result } = tapTarget(this.session, target);
    this.session = session;
    if (result === 'repair-done') {
      const before = this.state.coins;
      this.state = completeManualRepair(this.state, session.deviceId, this.config);
      this.emit({ type: 'paid', amount: this.state.coins - before, deviceId: session.deviceId });
    }
    return result;
  }

  /** Close-up finished its celebration: customer leaves, next one is on the way. */
  finishRepair(): void {
    if (!this.session) return;
    this.session = null;
    this.flow = finishBenchRepair(this.flow, this.config);
  }

  /** Player left the close-up before finishing. The customer keeps waiting; no penalty. */
  cancelRepair(): void {
    if (!this.session) return;
    this.session = null;
    this.flow = cancelBenchRepair(this.flow);
  }
}
