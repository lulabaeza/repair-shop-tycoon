/**
 * "Always something to look forward to": the single next goal shown on screen.
 * Order: next device (or the location it needs first), then any tool not yet owned.
 */
import { economy, type EconomyConfig } from './config';
import type { GameState } from './state';

export type Goal =
  | { kind: 'device'; id: string; label: string; cost: number }
  | { kind: 'location'; id: string; label: string; cost: number }
  | { kind: 'tool'; id: string; label: string; cost: number }
  | { kind: 'done'; label: string };

export function nextGoal(state: GameState, config: EconomyConfig = economy): Goal {
  const device = config.devices.find((d) => !state.devices[d.id]?.unlocked);
  if (device) {
    if (!state.locations[device.location]?.unlocked) {
      const loc = config.locations.find((l) => l.id === device.location)!;
      return { kind: 'location', id: loc.id, label: `Open the ${loc.name.toLowerCase()}`, cost: loc.unlockCost };
    }
    return { kind: 'device', id: device.id, label: `Unlock the ${device.name.toLowerCase()}`, cost: device.unlockCost };
  }
  const tool = [...config.tools].sort((a, b) => a.cost - b.cost).find((t) => !state.tools[t.id]);
  if (tool) return { kind: 'tool', id: tool.id, label: `Buy the ${tool.name.toLowerCase()}`, cost: tool.cost };
  return { kind: 'done', label: 'Every device unlocked!' };
}
