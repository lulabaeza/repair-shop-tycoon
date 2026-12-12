/**
 * Plays the lo-fi loop (lofi.ts) with Web Audio synths: no files to download. Quiet, warm
 * (low-passed) and paused while the page is hidden. Plays only when both music and sound
 * are on; audio itself starts on the first tap (SoundManager's unlock).
 */
import { barEvents, BEATS_PER_BAR, midiToHz, secondsPerBeat, type NoteEvent } from './lofi';
import type { SoundManager } from './sound';

const VOLUME = 0.32;
/** How far ahead notes are scheduled, and how often the scheduler wakes. */
const LOOKAHEAD_S = 0.5;
const TIMER_MS = 120;

export class Music {
  private enabled = false;
  private timer: ReturnType<typeof setInterval> | null = null;
  private bus: { ctx: AudioContext; input: GainNode; level: GainNode } | null = null;
  private noise: AudioBuffer | null = null;
  private bar = 0;
  private nextBarAt = 0;

  constructor(private readonly sound: SoundManager) {
    document.addEventListener('visibilitychange', () => this.refresh());
    sound.onMutedChange(() => this.refresh());
  }

  get on(): boolean {
    return this.enabled;
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    this.refresh();
  }

  /** Start or stop to match the settings, the sound toggle and page visibility. */
  refresh(): void {
    const want = this.enabled && !this.sound.muted && !document.hidden;
    if (want && !this.timer) {
      this.timer = setInterval(() => this.schedule(), TIMER_MS);
      this.schedule();
    } else if (!want && this.timer) {
      clearInterval(this.timer);
      this.timer = null;
      this.fade(0);
      this.nextBarAt = 0;
    }
  }

  private fade(to: number): void {
    if (!this.bus) return;
    const { ctx, level } = this.bus;
    level.gain.cancelScheduledValues(ctx.currentTime);
    level.gain.setTargetAtTime(to, ctx.currentTime, to > 0 ? 0.8 : 0.15);
  }

  private ensureBus(): boolean {
    if (this.bus) return true;
    const target = this.sound.musicTarget();
    if (!target) return false; // audio not unlocked yet: try again on the next wake
    const { ctx, out } = target;
    const input = ctx.createGain();
    const warm = ctx.createBiquadFilter();
    warm.type = 'lowpass';
    warm.frequency.value = 2400;
    warm.Q.value = 0.4;
    const level = ctx.createGain();
    level.gain.value = 0;
    input.connect(warm).connect(level).connect(out);
    this.bus = { ctx, input, level };
    const len = Math.floor(ctx.sampleRate * 0.3);
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return true;
  }

  private schedule(): void {
    if (!this.ensureBus() || !this.bus) return;
    const { ctx } = this.bus;
    if (ctx.state !== 'running') return;
    const barSeconds = BEATS_PER_BAR * secondsPerBeat();
    if (this.nextBarAt === 0 || this.nextBarAt < ctx.currentTime - barSeconds) {
      // (Re)starting: begin a fresh loop shortly from now and fade in.
      this.bar = 0;
      this.nextBarAt = ctx.currentTime + 0.15;
      this.fade(VOLUME);
    }
    while (this.nextBarAt < ctx.currentTime + LOOKAHEAD_S) {
      for (const e of barEvents(this.bar)) this.play(e, this.nextBarAt + e.beat * secondsPerBeat());
      this.bar++;
      this.nextBarAt += barSeconds;
    }
  }

  private play(e: NoteEvent, at: number): void {
    const len = e.length * secondsPerBeat();
    switch (e.voice) {
      case 'keys': {
        // Electric-piano-ish: a sine with a soft octave and a slightly detuned shimmer.
        const f = midiToHz(e.midi);
        this.tone(at, f, len, 0.055 * e.velocity, 'sine', 0.012);
        this.tone(at, f * 2, len * 0.5, 0.012 * e.velocity, 'sine', 0.008);
        this.tone(at, f * 1.003, len * 0.8, 0.012 * e.velocity, 'triangle', 0.02);
        break;
      }
      case 'bass':
        this.tone(at, midiToHz(e.midi), len, 0.16 * e.velocity, 'sine', 0.01);
        break;
      case 'bell':
        this.tone(at, midiToHz(e.midi), len, 0.03 * e.velocity, 'sine', 0.004);
        this.tone(at, midiToHz(e.midi) * 3, len * 0.3, 0.004 * e.velocity, 'sine', 0.004);
        break;
      case 'kick':
        this.tone(at, 95, 0.32, 0.3 * e.velocity, 'sine', 0.003, 42);
        break;
      case 'snare':
        this.hiss(at, 0.16, 0.06 * e.velocity, 'bandpass', 1700);
        break;
      case 'hat':
        this.hiss(at, 0.05, 0.022 * e.velocity, 'highpass', 7000);
        break;
    }
  }

  private tone(at: number, freq: number, dur: number, peak: number, type: OscillatorType, attack: number, endFreq?: number): void {
    const { ctx, input } = this.bus!;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, at + dur);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(g).connect(input);
    osc.start(at);
    osc.stop(at + dur + 0.05);
  }

  private hiss(at: number, dur: number, peak: number, type: BiquadFilterType, freq: number): void {
    const { ctx, input } = this.bus!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(filter).connect(g).connect(input);
    src.start(at);
    src.stop(at + dur + 0.05);
  }
}
