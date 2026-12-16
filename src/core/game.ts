/**
 * Game runtime: owns the state and advances it. No DOM or Pixi: renderers and UI read
 * from it and call its methods; they never own game state.
 */
import { DEVICE_CONTENT } from '../data/devices';
import {
  buyTechnicians,
  buyTool,
  completeManualRepair,
  hireManager,
  travel,
  unlockDevice,
  unlockLocation,
  type BuyAmount,
} from './actions';
import { economy, type EconomyConfig } from './config';
import { applyOffline, type OfflineResult } from './offline';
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
import { claimAchievements } from './achievements';
import { sellToChain } from './prestige';
import { buyBoost } from './boosts';
import { buyDecor, buyTheme, setTheme } from './decor';
import { claimOrder, fillOrders, isOrderDone, readyOrders, swapOrder } from './orders';
import { claimRunMilestones, welcomeGift } from './runMilestones';
import { stepFixed, tick, TICK_SECONDS } from './tick';
import { addParts, autoTapDevice, countFinds, craftGadget, rollHandSalvage, type SalvageFind } from './workshop';

export type GameEvent =
  | { type: 'paid'; amount: number; deviceId: string }
  | { type: 'bought'; what: Purchase; id: string }
  | { type: 'offline'; result: OfflineResult }
  | { type: 'traveled'; id: string }
  /** Parts found: by a hand repair (`hand`) or set aside by a technician's bench (`bench`). */
  | { type: 'salvaged'; source: 'hand' | 'bench'; finds: SalvageFind[] }
  /** Sold to a chain: a new run started with `gained` more reputation. */
  | { type: 'sold'; gained: number; reputation: number }
  /** An achievement was just earned (its permanent bonus now applies). */
  | { type: 'achievement'; id: string }
  /** An order on the board is finished and waits to be claimed. */
  | { type: 'order-done'; orderId: number }
  /** An order was handed in for golden screws. */
  | { type: 'order-claimed'; orderId: number; reward: number }
  /** A run milestone paid out (golden screws); `previousBest` is the record before this run. */
  | { type: 'run-milestone'; id: string; reward: number; seconds: number; previousBest: number | undefined }
  /** Golden screws from the welcome-back gift. */
  | { type: 'gift'; screws: number }
  /** A boost was bought; `coins` is what a time warp paid (0 for an income boost). */
  | { type: 'boost'; id: string; coins: number }
  /** A decoration or theme was bought (a theme is put on at once), or an owned theme put on. */
  | { type: 'decorated'; what: 'decor' | 'theme'; id: string };

export type Purchase = 'technicians' | 'device' | 'location' | 'tool' | 'manager' | 'gadget';

/** Devices customers can bring right now: those with close-up art. */
export const CLOSEUP_DEVICES: readonly string[] = Object.entries(DEVICE_CONTENT)
  .filter(([, c]) => c.closeupReady)
  .map(([id]) => id);

export class Game {
  state: GameState;
  flow: ShopFlow;
  session: RepairSession | null = null;
  /** Technician bench being boosted by taps, and for how much longer (seconds). */
  boost: { deviceId: string; remaining: number } | null = null;
  private accumulator = 0;
  /** Orders already announced as finished (so each gets one toast). */
  private readonly announcedOrders = new Set<number>();
  private readonly listeners = new Set<(e: GameEvent) => void>();

  constructor(
    state: GameState = createInitialState(),
    private readonly config: EconomyConfig = economy,
    private readonly random: () => number = Math.random,
  ) {
    // Achievements and run milestones already deserved (an old save, or one from before they
    // existed) are awarded quietly; milestones then set no record (the real time is unknown).
    let s = claimAchievements(state, config).state;
    s = claimRunMilestones(s, config, false).state;
    this.state = fillOrders(s, random, config);
    for (const o of readyOrders(this.state)) this.announcedOrders.add(o.id);
    this.flow = createShopFlow(config);
  }

  /**
   * After anything that can move progress: award achievements and run milestones, refill the
   * order board, and announce orders that just finished.
   */
  private checkProgress(): void {
    const r = claimAchievements(this.state, this.config);
    if (r.earned.length > 0) {
      this.state = r.state;
      for (const id of r.earned) this.emit({ type: 'achievement', id });
    }
    const m = claimRunMilestones(this.state, this.config);
    if (m.reached.length > 0) {
      this.state = m.state;
      for (const x of m.reached) this.emit({ type: 'run-milestone', ...x });
    }
    if (this.state.orders.length < this.config.orders.slots) this.state = fillOrders(this.state, this.random, this.config);
    for (const o of this.state.orders) {
      if (this.announcedOrders.has(o.id) || !isOrderDone(this.state, o)) continue;
      this.announcedOrders.add(o.id);
      this.emit({ type: 'order-done', orderId: o.id });
    }
  }

  on(listener: (e: GameEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(e: GameEvent): void {
    for (const l of this.listeners) l(e);
  }

  /** Advance by real elapsed seconds (called once per display frame). */
  frame(elapsedSeconds: number): void {
    const r = stepFixed(
      this.state,
      this.accumulator,
      elapsedSeconds,
      { boostedDeviceId: this.boostedDeviceId() },
      undefined,
      this.config,
    );
    this.state = r.state;
    this.accumulator = r.accumulator;
    if (r.finds.length > 0) this.emit({ type: 'salvaged', source: 'bench', finds: r.finds });
    if (r.steps > 0) {
      this.checkProgress();
      const dt = r.steps * TICK_SECONDS;
      this.flow = updateShopFlow(this.flow, dt, this.state, this.candidates(), this.random);
      if (this.boost) {
        this.boost.remaining -= dt;
        if (this.boost.remaining <= 0) this.boost = null;
      }
    }
  }

  /**
   * Devices customers can bring to the location the player is in. Until that location has an
   * unlocked device of its own, they bring anything unlocked elsewhere, so a new shop is never empty.
   */
  private candidates(): string[] {
    const repairable = this.config.devices.filter((d) => CLOSEUP_DEVICES.includes(d.id));
    const here = repairable.filter((d) => d.location === this.state.currentLocation);
    const pool = here.some((d) => this.state.devices[d.id]?.unlocked) ? here : repairable;
    return pool.map((d) => d.id);
  }

  /**
   * Go to another open location. A repair in progress is put down (nothing is lost) and
   * that location's next customer is on the way.
   */
  travel(locationId: string): boolean {
    const next = travel(this.state, locationId);
    if (next === this.state) return false;
    this.state = next;
    this.session = null;
    this.boost = null;
    this.flow = createShopFlow(this.config);
    this.emit({ type: 'traveled', id: locationId });
    return true;
  }

  /** Player tapped a technician's bench: 2x on that bench for a moment. Returns false if nobody works there. */
  tapBench(deviceId: string): boolean {
    const ds = this.state.devices[deviceId];
    if (!ds?.unlocked || ds.technicians <= 0) return false;
    this.boost = { deviceId, remaining: this.config.global.boostSecondsPerTap };
    return true;
  }

  /** The bench running at 2x right now: the one the player taps, else the robot's pick. */
  boostedDeviceId(): string | null {
    if (this.boost && this.boost.remaining > 0) return this.boost.deviceId;
    return autoTapDevice(this.state, this.config);
  }

  isBoosted(deviceId: string): boolean {
    return this.boostedDeviceId() === deviceId;
  }

  /** The robot is tapping this bench (and the player isn't tapping another). */
  isRobotTapping(deviceId: string): boolean {
    return !(this.boost && this.boost.remaining > 0) && autoTapDevice(this.state, this.config) === deviceId;
  }

  // ---------- purchases: each returns true if it happened ----------

  hire(deviceId: string, amount: BuyAmount): boolean {
    return this.apply(buyTechnicians(this.state, deviceId, amount, this.config), 'technicians', deviceId);
  }

  unlockDevice(deviceId: string): boolean {
    return this.apply(unlockDevice(this.state, deviceId, this.config), 'device', deviceId);
  }

  unlockLocation(locationId: string): boolean {
    return this.apply(unlockLocation(this.state, locationId, this.config), 'location', locationId);
  }

  buyTool(toolId: string): boolean {
    return this.apply(buyTool(this.state, toolId, this.config), 'tool', toolId);
  }

  hireManager(locationId: string): boolean {
    return this.apply(hireManager(this.state, locationId, this.config), 'manager', locationId);
  }

  /** Sell to a chain: a fresh run at the kitchen table, with the reputation (and gadgets) kept. */
  sell(): boolean {
    const before = this.state.reputation;
    const next = sellToChain(this.state, this.config);
    if (next === this.state) return false;
    this.state = next;
    this.session = null;
    this.boost = null;
    this.accumulator = 0;
    this.flow = createShopFlow(this.config);
    this.emit({ type: 'sold', gained: next.reputation - before, reputation: next.reputation });
    this.checkProgress();
    return true;
  }

  /** Hand in a finished order for its golden screws; a new order takes its place. */
  claimOrder(orderId: number): boolean {
    const order = this.state.orders.find((o) => o.id === orderId);
    const next = claimOrder(this.state, orderId, this.random, this.config);
    if (!order || next === this.state) return false;
    this.state = next;
    this.emit({ type: 'order-claimed', orderId, reward: order.reward });
    this.checkProgress();
    return true;
  }

  /** Swap an unfinished order for another one (free). False when there's nothing else to offer. */
  swapOrder(orderId: number): boolean {
    const next = swapOrder(this.state, orderId, this.random, this.config);
    if (next === this.state) return false;
    this.state = next;
    return true;
  }

  /** Spend golden screws on a boost (see core/boosts.ts). */
  buyBoost(id: string): boolean {
    const next = buyBoost(this.state, id, this.config);
    if (next === this.state) return false;
    const coins = next.coins - this.state.coins;
    this.state = next;
    this.emit({ type: 'boost', id, coins });
    this.checkProgress();
    return true;
  }

  /** Spend golden screws on a decoration (see core/decor.ts). */
  buyDecor(id: string): boolean {
    return this.decorate(buyDecor(this.state, id, this.config), 'decor', id);
  }

  /** Spend golden screws on a theme; it goes on at once. */
  buyTheme(id: string): boolean {
    return this.decorate(buyTheme(this.state, id, this.config), 'theme', id);
  }

  /** Put on a theme you own. */
  wearTheme(id: string): boolean {
    return this.decorate(setTheme(this.state, id, this.config), 'theme', id);
  }

  private decorate(next: GameState, what: 'decor' | 'theme', id: string): boolean {
    if (next === this.state) return false;
    this.state = next;
    this.emit({ type: 'decorated', what, id });
    return true;
  }

  /** Build a gadget from parts on the shelf. */
  craft(gadgetId: string): boolean {
    return this.apply(craftGadget(this.state, gadgetId, this.config), 'gadget', gadgetId);
  }

  private apply(next: GameState, what: Purchase, id: string): boolean {
    if (next === this.state) return false;
    this.state = next;
    this.emit({ type: 'bought', what, id });
    this.checkProgress();
    return true;
  }

  /**
   * Credit time away (computed by core/offline.ts), plus the welcome-back gift after a real
   * break. Emits 'offline' so the UI can welcome the player back. Returns the gift's screws.
   */
  addOffline(result: OfflineResult): number {
    this.state = applyOffline(this.state, result, this.config);
    const gift = welcomeGift(result.awaySeconds, this.config);
    if (gift > 0) this.state = { ...this.state, goldenScrews: this.state.goldenScrews + gift };
    this.emit({ type: 'offline', result });
    if (gift > 0) this.emit({ type: 'gift', screws: gift });
    this.checkProgress();
    return gift;
  }

  /** Debug only: jump ahead in time using the same tick as normal play. */
  debugAdvance(seconds: number): void {
    this.state = tick(this.state, seconds, {}, this.config);
    this.flow = updateShopFlow(this.flow, seconds, this.state, this.candidates(), this.random);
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
      const found = rollHandSalvage(session.deviceId, this.random, this.config);
      if (found.length > 0) {
        const finds = found.map((part) => ({ deviceId: session.deviceId, part, count: 1 }));
        this.state = addParts(this.state, countFinds(finds));
        this.emit({ type: 'salvaged', source: 'hand', finds });
      }
      this.checkProgress();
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
