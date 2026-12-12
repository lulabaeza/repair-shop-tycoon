/**
 * Non-balance content for salvage and crafting: how parts look and what gadgets say.
 * Ids come from `salvage.parts` and `gadgets` in economy.json (checked by tests/workshop.test.ts).
 */

export type PartShape = 'screw' | 'screen' | 'battery' | 'chip';

export interface PartContent {
  /** One of them, for "+1 screw" pops. */
  singular: string;
  shape: PartShape;
  /** Fill colour (palette hex). */
  color: string;
}

export const PART_CONTENT: Readonly<Record<string, PartContent>> = {
  screw: { singular: 'screw', shape: 'screw', color: '#7C8FB0' },
  screen: { singular: 'screen', shape: 'screen', color: '#A7E0D0' },
  battery: { singular: 'battery', shape: 'battery', color: '#9BBF9B' },
  chip: { singular: 'chip', shape: 'chip', color: '#4F5B73' },
  'vintage-chip': { singular: 'vintage chip', shape: 'chip', color: '#F2C14E' },
};

export interface GadgetContent {
  /** Light, funny one-liner in the workshop. */
  blurb: string;
  /** Colour of its icon tile (palette hex). */
  color: string;
}

export const GADGET_CONTENT: Readonly<Record<string, GadgetContent>> = {
  'custom-charger': { blurb: 'Charges phones twice as fast. Hums a little.', color: '#4F5B73' },
  'power-bank': { blurb: 'Tablets stop dying halfway through cartoons.', color: '#7C8FB0' },
  'shop-radio': { blurb: 'Lo-fi tunes. Customers linger and tip.', color: '#E59A7A' },
  'ringtone-speaker': { blurb: 'Plays every ringtone from 2007. Flip-phone fans love it.', color: '#C8A2C8' },
  'cooling-pad': { blurb: 'Laptops stay cool. So does your cat.', color: '#9BBF9B' },
  'homemade-robot': { blurb: 'Taps your best bench so you don’t have to. Beeps happily.', color: '#F2C14E' },
  'arcade-stick': { blurb: 'Test consoles properly. For science.', color: '#E59A7A' },
  'rgb-light-strip': { blurb: 'Everyone knows RGB makes a PC faster.', color: '#F2B880' },
};
