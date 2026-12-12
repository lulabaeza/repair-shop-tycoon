/**
 * Non-balance device content: what to tap in each repair step, hint text and customer lines.
 * Step ids come from `repairSteps` in economy.json; every id used there must exist here
 * (checked by tests/devices.test.ts).
 */

export interface StepContent {
  /** Short instruction shown during the step. */
  hint: string;
  /** Tap targets in this step. Each must be tapped once, in any order. */
  targets: readonly string[];
}

export const REPAIR_STEPS: Readonly<Record<string, StepContent>> = {
  unscrew: { hint: 'Unscrew the two screws', targets: ['screw-left', 'screw-right'] },
  'lift-screen': { hint: 'Lift off the cracked screen', targets: ['old-screen'] },
  'place-screen': { hint: 'Snap in the new screen', targets: ['new-screen'] },
  'power-on': { hint: 'Press the power button', targets: ['power-button'] },
  'open-back': { hint: 'Pop open the back cover', targets: ['back-cover'] },
  'swap-battery': { hint: 'Swap in a fresh battery', targets: ['battery'] },
  'close-back': { hint: 'Click the back cover shut', targets: ['back-cover'] },
  'open-shell': { hint: 'Open the shell', targets: ['shell'] },
  'replace-keypad': { hint: 'Press in the new keypad', targets: ['keypad'] },
  'close-shell': { hint: 'Close the shell', targets: ['shell'] },
  'remove-bottom': { hint: 'Take off the bottom panel', targets: ['bottom-panel'] },
  'clean-fan': { hint: 'Blow the dust out of the fan', targets: ['fan'] },
  'apply-thermal-paste': { hint: 'Add a pea of thermal paste', targets: ['cpu'] },
  close: { hint: 'Close it all up', targets: ['case'] },
  'open-controller': { hint: 'Open the controller', targets: ['controller'] },
  'replace-joystick': { hint: 'Swap the drifting joystick', targets: ['joystick'] },
};

export interface DeviceContent {
  /** True once the repair close-up has art for this device. Customers only bring these. */
  closeupReady: boolean;
  /** What the customer says when handing it over. */
  customerLines: readonly string[];
}

export const DEVICE_CONTENT: Readonly<Record<string, DeviceContent>> = {
  smartphone: {
    closeupReady: true,
    customerLines: [
      'It slipped out of my pocket. Onto concrete. Twice.',
      'My cat knocked it off the shelf. She looked proud.',
      'I was taking a selfie with a goose. The goose won.',
      'It still works if you squint really hard.',
      'I used it as a coaster. In my defence, it was flat.',
    ],
  },
  tablet: {
    closeupReady: false,
    customerLines: ['The battery lasts about as long as my attention span.'],
  },
  'flip-phone': {
    closeupReady: false,
    customerLines: ['Found it in a drawer. It has all my texts from 2007.'],
  },
  laptop: {
    closeupReady: false,
    customerLines: ['It sounds like a jet engine when I open a spreadsheet.'],
  },
  'game-console': {
    closeupReady: false,
    customerLines: ['My character keeps walking left on his own.'],
  },
};
