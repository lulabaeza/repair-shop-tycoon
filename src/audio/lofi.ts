/**
 * The lo-fi loop as data: a slow, swung ii–V–I–vi in C with soft drums and an occasional
 * melody note. Pure (no Web Audio) so it can be tested; music.ts plays it.
 *
 * Every bar is generated from its index alone (seeded), so the loop varies a little each
 * time round but is the same on every phone.
 */

export const BPM = 72;
export const BEATS_PER_BAR = 4;
/** Offbeat eighths land this share of a beat late: the lazy lo-fi swing. */
export const SWING = 0.16;

export type Voice = 'keys' | 'bass' | 'bell' | 'kick' | 'snare' | 'hat';

export interface NoteEvent {
  voice: Voice;
  /** Start, in beats from the start of the bar. */
  beat: number;
  /** MIDI note (ignored by drums). */
  midi: number;
  /** Length in beats. */
  length: number;
  /** 0..1 loudness inside its voice. */
  velocity: number;
}

interface Chord {
  bass: number;
  keys: number[];
  /** Notes the melody may pick over this chord. */
  melody: number[];
}

// Dm9 – G13 – Cmaj9 – Am9 (MIDI: 60 = middle C).
const CHORDS: Chord[] = [
  { bass: 38, keys: [53, 57, 60, 64], melody: [69, 72, 74, 76] },
  { bass: 43, keys: [53, 59, 64], melody: [71, 74, 76, 79] },
  { bass: 36, keys: [52, 55, 59, 62], melody: [67, 71, 72, 76] },
  { bass: 45, keys: [55, 60, 64, 71], melody: [69, 72, 76, 79] },
];

export const LOOP_BARS = CHORDS.length;

/** Small seeded generator (mulberry32): the same bar always sounds the same. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Beat position of an eighth note, with swing on the offbeats. */
export function eighth(i: number): number {
  return i / 2 + (i % 2 === 1 ? SWING : 0);
}

export function midiToHz(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

export function secondsPerBeat(): number {
  return 60 / BPM;
}

/** Everything that plays in bar `bar` (any integer ≥ 0). */
export function barEvents(bar: number): NoteEvent[] {
  const chord = CHORDS[bar % CHORDS.length]!;
  const rnd = seeded(bar * 7919 + 17);
  const out: NoteEvent[] = [];
  // The first bars after starting: keys and bass only, the drums fade in after one loop.
  const drums = bar >= LOOP_BARS;

  // Keys: a soft strum on 1, and sometimes a quieter push on the "and" of 2.
  chord.keys.forEach((midi, i) => {
    out.push({ voice: 'keys', beat: i * 0.03, midi, length: 3.4, velocity: 0.8 - i * 0.05 });
  });
  if (rnd() < 0.5) {
    for (const midi of chord.keys.slice(1)) out.push({ voice: 'keys', beat: eighth(5), midi, length: 1.8, velocity: 0.45 });
  }

  // Bass: root on 1, a passing note before 3 now and then.
  out.push({ voice: 'bass', beat: 0, midi: chord.bass, length: 1.6, velocity: 0.9 });
  out.push({ voice: 'bass', beat: 2, midi: rnd() < 0.3 ? chord.bass + 7 : chord.bass, length: 1.4, velocity: 0.75 });

  if (drums) {
    out.push({ voice: 'kick', beat: 0, midi: 0, length: 0.4, velocity: 1 });
    out.push({ voice: 'kick', beat: eighth(5), midi: 0, length: 0.4, velocity: rnd() < 0.5 ? 0.6 : 0 });
    out.push({ voice: 'kick', beat: 2, midi: 0, length: 0.4, velocity: 0.85 });
    out.push({ voice: 'snare', beat: 1, midi: 0, length: 0.3, velocity: 0.9 });
    out.push({ voice: 'snare', beat: 3, midi: 0, length: 0.3, velocity: 0.9 });
    for (let i = 0; i < 8; i++) {
      out.push({ voice: 'hat', beat: eighth(i), midi: 0, length: 0.1, velocity: i % 2 === 0 ? 0.7 : 0.45 + rnd() * 0.2 });
    }
  }

  // Melody: a few gentle bell notes, never on every beat.
  for (let i = 0; i < 8; i++) {
    if (rnd() < 0.18) {
      const midi = chord.melody[Math.floor(rnd() * chord.melody.length)]!;
      out.push({ voice: 'bell', beat: eighth(i), midi, length: 1.5, velocity: 0.5 + rnd() * 0.4 });
    }
  }
  return out.filter((e) => e.velocity > 0);
}
