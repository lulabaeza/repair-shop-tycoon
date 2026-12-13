/**
 * Non-balance content for the order board: who's asking, and how devices read in a sentence.
 * A line is picked by order id, so an order keeps its customer.
 */
import type { OrderKind } from '../core/config';

export const ORDER_CUSTOMERS: Readonly<Record<OrderKind, readonly string[]>> = {
  'repair-device': [
    'A school needs its whole class set back before the field trip.',
    'An office manager dropped off a box. “They all broke on the same Monday.”',
    'A film crew needs props that actually turn on.',
    'The retirement home’s tech club has been busy.',
    'A rental company wants their returns fixed before summer.',
    'A very organised dad brought labels for every single one.',
  ],
  'hand-repairs': [
    'A regular only trusts your own two hands.',
    'The town paper wants a photo of you mid-repair.',
    'A repair-café asks you to show the newcomers how it’s done.',
    'Your grandma wants to watch you work. She brought biscuits.',
  ],
  'earn': [
    'The bank would love to see a nice round number.',
    'Your landlord hinted that a better shop sign wouldn’t hurt.',
    'The repair guild has a jar for donations. And for bragging.',
    'A local investor is “just looking around”.',
  ],
};

/** "smartphones", "flip phones", "desktop PCs". */
export function devicePlural(name: string, count: number): string {
  const lower = name.toLowerCase().replace(/\bpc\b/, 'PC');
  return count === 1 ? lower : `${lower}s`;
}
