import { ownedSlots } from '../core/decor';
import type { GameState } from '../core/state';
import { themeText } from '../data/decor';
import type { LocationLook } from './locations';

/** What the scene at a location should wear: the active theme's colours and the decorations bought there. */
export function decorLook(state: GameState, locationId: string): LocationLook {
  const t = themeText(state.theme);
  return { wall: t.wall, floor: t.floor, decor: ownedSlots(state, locationId) };
}
