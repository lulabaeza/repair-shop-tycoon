/**
 * A hand repair in progress: an ordered list of steps, each with targets to tap.
 * Pure state machine. Wrong taps return 'ignored' and change nothing (cozy pillar).
 */
import { REPAIR_STEPS } from '../data/devices';
import { economy, getDevice, type EconomyConfig } from './config';

export interface RepairStep {
  id: string;
  hint: string;
  targets: readonly string[];
}

export interface RepairSession {
  deviceId: string;
  steps: readonly RepairStep[];
  /** Index of the current step; equals steps.length when the repair is complete. */
  stepIndex: number;
  /** Targets already tapped in the current step. */
  tapped: readonly string[];
}

export type TapResult = 'ignored' | 'advanced' | 'step-done' | 'repair-done';

export function repairStepsFor(deviceId: string, config: EconomyConfig = economy): RepairStep[] {
  return getDevice(deviceId, config).repairSteps.map((id) => {
    const content = REPAIR_STEPS[id];
    if (!content) throw new Error(`No repair step content for "${id}" (device "${deviceId}")`);
    return { id, hint: content.hint, targets: content.targets };
  });
}

export function startRepair(deviceId: string, config: EconomyConfig = economy): RepairSession {
  return { deviceId, steps: repairStepsFor(deviceId, config), stepIndex: 0, tapped: [] };
}

export function isRepairComplete(session: RepairSession): boolean {
  return session.stepIndex >= session.steps.length;
}

export function currentStep(session: RepairSession): RepairStep | null {
  return session.steps[session.stepIndex] ?? null;
}

/** Targets still to tap in the current step. */
export function remainingTargets(session: RepairSession): string[] {
  const step = currentStep(session);
  if (!step) return [];
  return step.targets.filter((t) => !session.tapped.includes(t));
}

export function tapTarget(session: RepairSession, target: string): { session: RepairSession; result: TapResult } {
  if (!remainingTargets(session).includes(target)) return { session, result: 'ignored' };
  const tapped = [...session.tapped, target];
  const step = currentStep(session)!;
  if (tapped.length < step.targets.length) {
    return { session: { ...session, tapped }, result: 'advanced' };
  }
  const next: RepairSession = { ...session, stepIndex: session.stepIndex + 1, tapped: [] };
  return { session: next, result: isRepairComplete(next) ? 'repair-done' : 'step-done' };
}
