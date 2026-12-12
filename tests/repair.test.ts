import { describe, expect, it } from 'vitest';
import { economy } from '../src/core/config';
import {
  currentStep,
  isRepairComplete,
  remainingTargets,
  repairStepsFor,
  startRepair,
  tapTarget,
  type RepairSession,
} from '../src/core/repair';
import { DEVICE_CONTENT, REPAIR_STEPS, TOOL_CONTENT } from '../src/data/devices';

function tapAll(session: RepairSession, targets: string[]) {
  let s = session;
  const results: string[] = [];
  for (const t of targets) {
    const r = tapTarget(s, t);
    s = r.session;
    results.push(r.result);
  }
  return { session: s, results };
}

describe('device content', () => {
  it('has step content for every repair step in economy.json', () => {
    for (const d of economy.devices) {
      for (const step of d.repairSteps) expect(REPAIR_STEPS[step], `${d.id}: ${step}`).toBeDefined();
    }
  });

  it('has content for every device, and the smartphone has a close-up', () => {
    for (const d of economy.devices) {
      expect(DEVICE_CONTENT[d.id], d.id).toBeDefined();
      expect(DEVICE_CONTENT[d.id]!.customerLines.length).toBeGreaterThan(0);
    }
    expect(DEVICE_CONTENT['smartphone']!.closeupReady).toBe(true);
  });

  it('every step has at least one target and no duplicate targets', () => {
    for (const [id, step] of Object.entries(REPAIR_STEPS)) {
      expect(step.targets.length, id).toBeGreaterThan(0);
      expect(new Set(step.targets).size, id).toBe(step.targets.length);
    }
  });
});

describe('repair session', () => {
  it('builds the smartphone steps from economy.json in order', () => {
    expect(repairStepsFor('smartphone').map((s) => s.id)).toEqual([
      'unscrew',
      'lift-screen',
      'place-screen',
      'power-on',
    ]);
  });

  it('a full smartphone repair: screws in any order, then each step', () => {
    const s0 = startRepair('smartphone');
    expect(currentStep(s0)!.id).toBe('unscrew');
    expect(remainingTargets(s0)).toEqual(['screw-left', 'screw-right']);

    const { session, results } = tapAll(s0, ['screw-right', 'screw-left', 'old-screen', 'new-screen', 'power-button']);
    expect(results).toEqual(['advanced', 'step-done', 'step-done', 'step-done', 'repair-done']);
    expect(isRepairComplete(session)).toBe(true);
    expect(currentStep(session)).toBeNull();
    expect(remainingTargets(session)).toEqual([]);
  });

  it('wrong taps are ignored and change nothing', () => {
    const s0 = startRepair('smartphone');
    for (const wrong of ['old-screen', 'power-button', 'nonsense', '']) {
      const r = tapTarget(s0, wrong);
      expect(r.result).toBe('ignored');
      expect(r.session).toBe(s0);
    }
    // Tapping the same screw twice is ignored the second time.
    const once = tapTarget(s0, 'screw-left').session;
    const twice = tapTarget(once, 'screw-left');
    expect(twice.result).toBe('ignored');
    expect(twice.session).toBe(once);
  });

  it('taps after completion are ignored', () => {
    const done = tapAll(startRepair('smartphone'), ['screw-left', 'screw-right', 'old-screen', 'new-screen', 'power-button']).session;
    expect(tapTarget(done, 'power-button').result).toBe('ignored');
  });

  it('every device can be repaired by tapping its targets in order', () => {
    for (const d of economy.devices) {
      let s = startRepair(d.id);
      let last = '';
      while (!isRepairComplete(s)) {
        const r = tapTarget(s, remainingTargets(s)[0]!);
        s = r.session;
        last = r.result;
      }
      expect(last, d.id).toBe('repair-done');
    }
  });
});

describe('device and tool content (M4)', () => {
  it('every device has close-up art and a colour/blurb for the panel', () => {
    for (const d of economy.devices) {
      const c = DEVICE_CONTENT[d.id]!;
      expect(c.closeupReady, d.id).toBe(true);
      expect(c.color).toMatch(/^#[0-9A-F]{6}$/i);
      expect(c.blurb.length).toBeGreaterThan(0);
    }
  });

  it('every tool has a description', () => {
    for (const t of economy.tools) expect(TOOL_CONTENT[t.id]?.blurb, t.id).toBeTruthy();
  });
});
