/**
 * The order board (M10): customers with big jobs that pay golden screws. No deadlines, nothing
 * lost by ignoring one, and any order can be swapped for another for free.
 *
 *   repair-device:  fix N of one device (hands and technicians both count)
 *   hand-repairs:   finish N repairs by hand (any device)
 *   earn:           earn N coins
 *
 * Targets are sized from the shop's speed right now (economy.json `orders.sizes[].minutes`),
 * so an order means about the same effort at minute 5 and on day 3. Progress is counted on
 * all-time counters from the moment the order arrived.
 */
import { economy, type EconomyConfig, type OrderKind, type OrderSizeConfig } from './config';
import { technicianRepairsPerSecond, totalIncomePerSecond } from './economy';
import type { GameState, Order } from './state';

export interface OrderProgress {
  have: number;
  need: number;
}

/** The all-time counter an order kind reads. */
export function orderCounter(state: GameState, kind: OrderKind, device?: string): number {
  switch (kind) {
    case 'repair-device':
      return state.deviceRepairs[device ?? ''] ?? 0;
    case 'hand-repairs':
      return state.handRepairs;
    case 'earn':
      return state.totalEarnings;
  }
}

export function orderProgress(state: GameState, order: Order): OrderProgress {
  const have = Math.max(0, orderCounter(state, order.kind, order.device) - order.start);
  return { have: Math.min(have, order.target), need: order.target };
}

export function isOrderDone(state: GameState, order: Order): boolean {
  return orderCounter(state, order.kind, order.device) - order.start >= order.target;
}

/** Orders ready to claim. */
export function readyOrders(state: GameState): Order[] {
  return state.orders.filter((o) => isOrderDone(state, o));
}

/** Round up to a friendly number: 7, 40, 350, 1.2M (two significant digits from 10 up). */
export function niceTarget(x: number): number {
  if (!(x > 0)) return 1;
  if (x < 10) return Math.ceil(x);
  const step = 10 ** (Math.floor(Math.log10(x)) - 1);
  return Math.ceil(x / step) * step;
}

const key = (kind: OrderKind, device?: string) => (kind === 'repair-device' ? `${kind}:${device}` : kind);

interface Option {
  kind: OrderKind;
  device?: string;
}

/** What could be ordered right now that isn't on the board (or in `exclude`) already. */
export function orderOptions(state: GameState, exclude: Order[] = [], config: EconomyConfig = economy): Option[] {
  const taken = new Set([...state.orders, ...exclude].map((o) => key(o.kind, o.device)));
  const options: Option[] = [];
  for (const d of config.devices) {
    if (technicianRepairsPerSecond(state, d.id, false, config) > 0 && !taken.has(key('repair-device', d.id))) {
      options.push({ kind: 'repair-device', device: d.id });
    }
  }
  if (!taken.has('hand-repairs')) options.push({ kind: 'hand-repairs' });
  if (totalIncomePerSecond(state, null, config) > 0 && !taken.has('earn')) options.push({ kind: 'earn' });
  return options.filter((o) => config.orders.kindWeights[o.kind] > 0);
}

function pickWeighted<T>(items: T[], weight: (t: T) => number, random: () => number): T {
  const total = items.reduce((a, t) => a + weight(t), 0);
  let r = random() * total;
  for (const t of items) {
    r -= weight(t);
    if (r < 0) return t;
  }
  return items[items.length - 1]!;
}

/** How big an order of this kind and size is right now. */
export function orderTarget(state: GameState, option: Option, size: OrderSizeConfig, config: EconomyConfig = economy): number {
  const seconds = size.minutes * 60;
  switch (option.kind) {
    case 'repair-device': {
      const rate = technicianRepairsPerSecond(state, option.device ?? '', false, config);
      return Math.max(size.minCount, niceTarget(rate * seconds));
    }
    case 'hand-repairs':
      return size.handRepairs;
    case 'earn':
      return niceTarget(totalIncomePerSecond(state, null, config) * seconds);
  }
}

/**
 * A new order, or null when nothing new can be ordered. A device order picks the kind first
 * (by weight), then one of the devices that have technicians, so devices don't crowd out the rest.
 */
export function createOrder(
  state: GameState,
  random: () => number,
  config: EconomyConfig = economy,
  exclude: Order[] = [],
): Order | null {
  const options = orderOptions(state, exclude, config);
  if (options.length === 0) return null;
  const kinds = [...new Set(options.map((o) => o.kind))];
  const kind = pickWeighted(kinds, (k) => config.orders.kindWeights[k], random);
  const ofKind = options.filter((o) => o.kind === kind);
  const option = ofKind[Math.min(ofKind.length - 1, Math.floor(random() * ofKind.length))]!;
  // The very first order of a save is the smallest, so a new player's first job is a quick one.
  const size = state.nextOrderId === 1 ? config.orders.sizes[0]! : pickWeighted(config.orders.sizes, (s) => s.weight, random);
  const order: Order = {
    id: state.nextOrderId,
    kind,
    size: size.id,
    target: orderTarget(state, option, size, config),
    start: orderCounter(state, kind, option.device),
    reward: size.reward,
  };
  if (option.device) order.device = option.device;
  return order;
}

/** Fill empty slots on the board with whatever makes sense right now. Same state if nothing changed. */
export function fillOrders(state: GameState, random: () => number, config: EconomyConfig = economy): GameState {
  let s = state;
  while (s.orders.length < config.orders.slots) {
    const order = createOrder(s, random, config);
    if (!order) break;
    s = { ...s, orders: [...s.orders, order], nextOrderId: s.nextOrderId + 1 };
  }
  return s;
}

/** Hand in a finished order: its golden screws, and a new order in its place. */
export function claimOrder(state: GameState, id: number, random: () => number, config: EconomyConfig = economy): GameState {
  const order = state.orders.find((o) => o.id === id);
  if (!order || !isOrderDone(state, order)) return state;
  const claimed: GameState = {
    ...state,
    goldenScrews: state.goldenScrews + order.reward,
    orders: state.orders.filter((o) => o.id !== id),
  };
  return fillOrders(claimed, random, config);
}

/**
 * Swap an unfinished order for a different one (free). Same state when there's nothing else to
 * offer right now. The new order takes the old one's place on the board.
 */
export function swapOrder(state: GameState, id: number, random: () => number, config: EconomyConfig = economy): GameState {
  const index = state.orders.findIndex((o) => o.id === id);
  const old = state.orders[index];
  if (!old || isOrderDone(state, old)) return state;
  const fresh = createOrder(state, random, config);
  if (!fresh) return state;
  const orders = [...state.orders];
  orders[index] = fresh;
  return { ...state, orders, nextOrderId: state.nextOrderId + 1 };
}

/** Selling: finished orders pay out, the rest are dropped (the new shop gets fresh ones). */
export function settleOrdersForSale(state: GameState): GameState {
  const screws = readyOrders(state).reduce((a, o) => a + o.reward, 0);
  return { ...state, goldenScrews: state.goldenScrews + screws, orders: [] };
}
