/**
 * The customer at the bench: nobody → customer waiting with a device → being repaired → nobody…
 * Customers wait forever; there is no timer that punishes (cozy pillar).
 * Pure: randomness is passed in.
 */
import { economy, type EconomyConfig } from './config';
import type { GameState } from './state';

export type ShopPhase = 'empty' | 'waiting' | 'repairing';

export interface ShopFlow {
  phase: ShopPhase;
  /** Device the current customer brought (null when empty). */
  deviceId: string | null;
  /** Seconds until the next customer arrives (only counts down while empty). */
  arrivalIn: number;
  /** Customers served so far this session. */
  served: number;
}

export function createShopFlow(config: EconomyConfig = economy): ShopFlow {
  return { phase: 'empty', deviceId: null, arrivalIn: config.manualRepair.customerArrivalSeconds, served: 0 };
}

/** Pick which device the next customer brings: any unlocked device from `candidates`. */
export function chooseCustomerDevice(
  state: GameState,
  candidates: readonly string[],
  random: () => number = Math.random,
): string | null {
  const options = candidates.filter((id) => state.devices[id]?.unlocked);
  if (options.length === 0) return null;
  return options[Math.min(options.length - 1, Math.floor(random() * options.length))]!;
}

export function updateShopFlow(
  flow: ShopFlow,
  dtSeconds: number,
  state: GameState,
  candidates: readonly string[],
  random: () => number = Math.random,
): ShopFlow {
  if (flow.phase !== 'empty' || !(dtSeconds > 0)) return flow;
  const arrivalIn = flow.arrivalIn - dtSeconds;
  if (arrivalIn > 0) return { ...flow, arrivalIn };
  const deviceId = chooseCustomerDevice(state, candidates, random);
  if (!deviceId) return { ...flow, arrivalIn: 0 };
  return { ...flow, phase: 'waiting', deviceId, arrivalIn: 0 };
}

export function beginBenchRepair(flow: ShopFlow): ShopFlow {
  return flow.phase === 'waiting' ? { ...flow, phase: 'repairing' } : flow;
}

/** Repair finished: the customer leaves; the next one comes after the configured pause. */
export function finishBenchRepair(flow: ShopFlow, config: EconomyConfig = economy): ShopFlow {
  if (flow.phase !== 'repairing') return flow;
  return {
    phase: 'empty',
    deviceId: null,
    arrivalIn: config.manualRepair.customerArrivalSeconds,
    served: flow.served + 1,
  };
}

/** Player left the close-up early: the customer just keeps waiting. Nothing is lost. */
export function cancelBenchRepair(flow: ShopFlow): ShopFlow {
  return flow.phase === 'repairing' ? { ...flow, phase: 'waiting' } : flow;
}
