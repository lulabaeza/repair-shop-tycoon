/**
 * Non-balance content for decorations and themes: what each thing is called and a line of
 * flavour. Prices and bonuses live in economy.json (decor); art lives in render/shapes.ts.
 */

/** Slot ids in the order the sheet lists them. */
export const DECOR_SLOTS = ['plant', 'poster', 'pet', 'coffee'] as const;
export type DecorSlot = (typeof DECOR_SLOTS)[number];

export interface DecorText {
  name: string;
  flavor: string;
}

/** By decoration id (`<location>-<slot>`). */
export const DECOR_TEXT: Readonly<Record<string, DecorText>> = {
  'kitchen-table-plant': { name: 'Windowsill fern', flavor: 'Survived three moves and a spilled coffee.' },
  'kitchen-table-poster': { name: 'Retro phone poster', flavor: 'A brick of a phone. 9 days of battery. Allegedly.' },
  'kitchen-table-pet': { name: 'Biscuit the cat', flavor: 'Supervises every repair from a safe distance.' },
  'kitchen-table-coffee': { name: 'Dented moka pot', flavor: 'Makes the screws feel smaller.' },
  'storefront-plant': { name: 'Tall shop palm', flavor: 'Greets customers. Mostly.' },
  'storefront-poster': { name: '“We fix it” poster', flavor: 'Hand-lettered. The “x” is a little crooked.' },
  'storefront-pet': { name: 'Mochi the shop cat', flavor: 'Sleeps on the warm side of the counter.' },
  'storefront-coffee': { name: 'Shiny espresso machine', flavor: 'Loud. Loved.' },
  'mall-kiosk-plant': { name: 'Mall planter', flavor: 'Plastic leaves, real feelings.' },
  'mall-kiosk-poster': { name: 'Glow-in-the-dark banner', flavor: 'Visible from the food court.' },
  'mall-kiosk-pet': { name: 'Pudding the kiosk cat', flavor: 'Has a staff badge. Nobody asked how.' },
  'mall-kiosk-coffee': { name: 'Bubble tea station', flavor: 'The line is now part of the shop.' },
};

export interface ThemeText extends DecorText {
  /** Wall and floor colours for the swatch and the scene. */
  wall: number;
  floor: number;
}

/** By theme id. Colours follow docs/art-style.md (soft pastels, no harsh darks). */
export const THEME_TEXT: Readonly<Record<string, ThemeText>> = {
  cozy: { name: 'Cozy cream', flavor: 'Warm walls and wooden floors. The classic.', wall: 0xf6e9dc, floor: 0xe8cdb5 },
  mint: { name: 'Mint fresh', flavor: 'Smells like a new tube of screen cleaner.', wall: 0xdcefe2, floor: 0xd9d4b8 },
  sunset: { name: 'Sunset peach', flavor: 'Golden hour, all day long.', wall: 0xf9d7c3, floor: 0xe5b79f },
  dusk: { name: 'Lilac dusk', flavor: 'For the late-night repair crowd.', wall: 0xd9cde6, floor: 0xb9aecb },
};

export function decorText(id: string): DecorText {
  return DECOR_TEXT[id] ?? { name: id, flavor: '' };
}

export function themeText(id: string): ThemeText {
  return THEME_TEXT[id] ?? { name: id, flavor: '', wall: 0xf6e9dc, floor: 0xe8cdb5 };
}
