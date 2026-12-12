/**
 * Device preferences that are not part of the game save (like the sound setting): they stay
 * with this phone, not with a save code. Stored in localStorage; blocked storage just means
 * the defaults each visit.
 */
import type { NumberStyle } from '../core/format';

const MUSIC_KEY = 'repair-shop-tycoon.music';
const NUMBERS_KEY = 'repair-shop-tycoon.numbers';

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage blocked: the setting lasts for this visit.
  }
}

/** Music is on unless the player turned it off. */
export function readMusicOn(): boolean {
  return read(MUSIC_KEY) !== '0';
}

export function writeMusicOn(on: boolean): void {
  write(MUSIC_KEY, on ? '1' : '0');
}

export function readNumberStyle(): NumberStyle {
  return read(NUMBERS_KEY) === 'scientific' ? 'scientific' : 'short';
}

export function writeNumberStyle(style: NumberStyle): void {
  write(NUMBERS_KEY, style);
}
