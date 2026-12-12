import { describe, expect, it } from 'vitest';
import { barEvents, BEATS_PER_BAR, eighth, LOOP_BARS, midiToHz } from '../src/audio/lofi';

describe('lo-fi loop', () => {
  it('is the same every time for the same bar (no surprises between phones)', () => {
    for (let bar = 0; bar < 12; bar++) expect(barEvents(bar)).toEqual(barEvents(bar));
  });

  it('starts gently: no drums in the first loop, drums after', () => {
    for (let bar = 0; bar < LOOP_BARS; bar++) expect(barEvents(bar).some((e) => e.voice === 'kick')).toBe(false);
    expect(barEvents(LOOP_BARS).some((e) => e.voice === 'kick')).toBe(true);
  });

  it('keeps every note inside its bar and at a sane loudness and pitch', () => {
    for (let bar = 0; bar < 40; bar++) {
      for (const e of barEvents(bar)) {
        expect(e.beat).toBeGreaterThanOrEqual(0);
        expect(e.beat).toBeLessThan(BEATS_PER_BAR);
        expect(e.velocity).toBeGreaterThan(0);
        expect(e.velocity).toBeLessThanOrEqual(1);
        if (!['kick', 'snare', 'hat'].includes(e.voice)) {
          expect(midiToHz(e.midi)).toBeGreaterThan(60);
          expect(midiToHz(e.midi)).toBeLessThan(1000);
        }
      }
    }
  });

  it('the melody stays sparse', () => {
    let bells = 0;
    for (let bar = 0; bar < 100; bar++) bells += barEvents(bar).filter((e) => e.voice === 'bell').length;
    expect(bells / 100).toBeLessThan(3);
  });

  it('swings the offbeats late, not the downbeats', () => {
    expect(eighth(0)).toBe(0);
    expect(eighth(2)).toBe(1);
    expect(eighth(1)).toBeGreaterThan(0.5);
    expect(midiToHz(69)).toBe(440);
  });
});
