/**
 * Non-balance content: what to tap in each repair step, how it animates, hint text,
 * customer lines and tool descriptions. Step ids come from `repairSteps` in economy.json;
 * every id used there must exist here (checked by tests/repair.test.ts).
 */

/**
 * How a step animates in the close-up (render only; the core ignores it):
 * - unscrew:   screws spin out and pop away
 * - remove:    the part lifts off and flies away for good
 * - place:     a new part slides in beside the device; tap to snap it in
 * - set-aside: the part lifts off and rests beside the device (it comes back later)
 * - put-back:  a set-aside part snaps back into place
 * - swap:      the old part pops out, a fresh one flies in and clicks home
 * - clean:     a puff of dust and a fast spin
 * - apply:     a blob of paste squishes on
 * - power:     press the button: flicker, smiley, chime, coins
 */
export type StepKind = 'unscrew' | 'remove' | 'place' | 'set-aside' | 'put-back' | 'swap' | 'clean' | 'apply' | 'power';

export interface StepContent {
  /** Short instruction shown during the step. */
  hint: string;
  /** Tap targets in this step. Each must be tapped once, in any order. */
  targets: readonly string[];
  kind: StepKind;
}

export const REPAIR_STEPS: Readonly<Record<string, StepContent>> = {
  unscrew: { hint: 'Unscrew the two screws', targets: ['screw-left', 'screw-right'], kind: 'unscrew' },
  'lift-screen': { hint: 'Lift off the cracked screen', targets: ['old-screen'], kind: 'remove' },
  'place-screen': { hint: 'Snap in the new screen', targets: ['new-screen'], kind: 'place' },
  'power-on': { hint: 'Press the power button', targets: ['power-button'], kind: 'power' },
  'open-back': { hint: 'Pop open the back cover', targets: ['back-cover'], kind: 'set-aside' },
  'swap-battery': { hint: 'Swap in a fresh battery', targets: ['battery'], kind: 'swap' },
  'close-back': { hint: 'Click the back cover shut', targets: ['back-cover'], kind: 'put-back' },
  'open-shell': { hint: 'Open the shell', targets: ['shell'], kind: 'set-aside' },
  'replace-keypad': { hint: 'Press in the new keypad', targets: ['keypad'], kind: 'swap' },
  'close-shell': { hint: 'Close the shell', targets: ['shell'], kind: 'put-back' },
  'remove-bottom': { hint: 'Take off the bottom panel', targets: ['bottom-panel'], kind: 'set-aside' },
  'clean-fan': { hint: 'Blow the dust out of the fan', targets: ['fan'], kind: 'clean' },
  'apply-thermal-paste': { hint: 'Add a pea of thermal paste', targets: ['cpu'], kind: 'apply' },
  close: { hint: 'Close it all up', targets: ['case'], kind: 'put-back' },
  'open-controller': { hint: 'Open the controller', targets: ['controller'], kind: 'set-aside' },
  'replace-joystick': { hint: 'Swap the drifting joystick', targets: ['joystick'], kind: 'swap' },
  'open-side-panel': { hint: 'Slide off the side panel', targets: ['side-panel'], kind: 'set-aside' },
  'reseat-gpu': { hint: 'Reseat the graphics card', targets: ['gpu'], kind: 'swap' },
  'swap-psu': { hint: 'Swap in a fresh power supply', targets: ['psu'], kind: 'swap' },
  'close-side-panel': { hint: 'Slide the side panel back on', targets: ['side-panel'], kind: 'put-back' },
};

export interface DeviceContent {
  /** True once the repair close-up has art for this device. Customers only bring these. */
  closeupReady: boolean;
  /** Colour of the device's icon in the upgrade panel (palette hex). */
  color: string;
  /** One-line description in the upgrade panel. */
  blurb: string;
  /** What the customer says when handing it over. */
  customerLines: readonly string[];
}

export const DEVICE_CONTENT: Readonly<Record<string, DeviceContent>> = {
  smartphone: {
    closeupReady: true,
    color: '#4F5B73',
    blurb: 'Cracked screens, mostly. So many cracked screens.',
    customerLines: [
      'It slipped out of my pocket. Onto concrete. Twice.',
      'My cat knocked it off the shelf. She looked proud.',
      'I was taking a selfie with a goose. The goose won.',
      'It still works if you squint really hard.',
      'I used it as a coaster. In my defence, it was flat.',
    ],
  },
  tablet: {
    closeupReady: true,
    color: '#7C8FB0',
    blurb: 'Batteries that give up halfway through a cartoon.',
    customerLines: [
      'The battery lasts about as long as my attention span.',
      'My kid watched one episode and it died. The tablet, not the kid.',
      'It gets warm enough to toast bread. I tried.',
    ],
  },
  'flip-phone': {
    closeupReady: true,
    color: '#C8A2C8',
    blurb: 'Retro keypads. Very satisfying to snap shut.',
    customerLines: [
      'Found it in a drawer. It has all my texts from 2007.',
      'The 5 key is gone. I really need the 5 key.',
      'I just like snapping it shut when I hang up.',
    ],
  },
  laptop: {
    closeupReady: true,
    color: '#9BBF9B',
    blurb: 'Dusty fans and dried-out thermal paste.',
    customerLines: [
      'It sounds like a jet engine when I open a spreadsheet.',
      'There might be a sandwich crumb in there. Or a sandwich.',
      'It gets so hot my cat sleeps on it.',
    ],
  },
  'game-console': {
    closeupReady: true,
    color: '#E59A7A',
    blurb: 'Joystick drift and fans full of fluff.',
    customerLines: [
      'My character keeps walking left on his own.',
      'I may have thrown it. Gently. During a boss fight.',
      'It hums a little tune when it overheats. Not a good tune.',
    ],
  },
  'desktop-pc': {
    closeupReady: true,
    color: '#F2B880',
    blurb: 'RGB everything. Graphics cards that wiggled loose.',
    customerLines: [
      'It has more lights than my car. None of them are on.',
      'I built it myself from a video. The video was 4 minutes long.',
      'It makes a sad beep, three times, then nothing.',
    ],
  },
};

export const TOOL_CONTENT: Readonly<Record<string, { blurb: string }>> = {
  'electric-screwdriver': { blurb: 'Bzzzt. Screws practically leap out.' },
  'magnifying-lamp': { blurb: 'See every tiny crack. Warm light, too.' },
  'ultrasonic-cleaner': { blurb: 'Gunk-free parts with a soothing hum.' },
  'soldering-station': { blurb: 'Fix the unfixable. Smells like science.' },
};

/** What the map says about a location that isn't open yet. */
export const LOCATION_CONTENT: Record<string, { blurb: string }> = {
  'kitchen-table': { blurb: 'Where it all started.' },
  storefront: { blurb: 'Room for laptops and game consoles.' },
  'mall-kiosk': { blurb: 'Desktop towers and lots of passers-by.' },
};
