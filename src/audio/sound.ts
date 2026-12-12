/**
 * Small sound manager. Every sound is synthesised with Web Audio: no audio files, nothing
 * to download. Tactile repair sounds are the priority; the coin is soft and never shrill.
 */

export type SoundName = 'click' | 'pop' | 'snap' | 'whoosh' | 'chime' | 'coin' | 'tock' | 'buy' | 'unlock' | 'boost';

interface ToneOpts {
  type?: OscillatorType;
  gain?: number;
  attack?: number;
  endFreq?: number;
}

interface NoiseOpts {
  filter?: BiquadFilterType;
  freq?: number;
  endFreq?: number;
  q?: number;
  gain?: number;
}

const MASTER_VOLUME = 0.6;
/** Minimum milliseconds between coin pings so a burst of coins stays gentle. */
const COIN_MIN_GAP_MS = 45;

/** The sound setting is a device preference, kept outside the game save. */
const MUTED_KEY = 'repair-shop-tycoon.muted';

function readMutedPreference(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(MUTED_KEY) === '1';
  } catch {
    return false;
  }
}

export class SoundManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  /** Where music plays: beside the effects (its own volume), through the same compressor. */
  private musicOut: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private lastCoinAt = 0;
  private _muted = readMutedPreference();

  get muted(): boolean {
    return this._muted;
  }

  setMuted(muted: boolean): void {
    this._muted = muted;
    try {
      localStorage.setItem(MUTED_KEY, muted ? '1' : '0');
    } catch {
      // Storage blocked: the setting just lasts for this visit.
    }
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(muted ? 0 : MASTER_VOLUME, this.ctx.currentTime, 0.02);
    for (const fn of this.mutedListeners) fn();
  }

  private readonly mutedListeners = new Set<() => void>();

  /** Called whenever sound is turned on or off (from the HUD or settings). */
  onMutedChange(fn: () => void): void {
    this.mutedListeners.add(fn);
  }

  /**
   * Create/wake the audio context. Must run inside a user gesture. `canCreate` is false for
   * touch-down events: iPhone Safari doesn't count those as a gesture, and a context created
   * there can stay stuck. Safe to call often.
   */
  unlock(source = 'manual', canCreate = true): void {
    try {
      if (!this.ctx) {
        if (!canCreate) return;
        const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) {
          this.note(`${source}: Web Audio not supported`);
          return;
        }
        this.ctx = new Ctor();
        const compressor = this.ctx.createDynamicsCompressor();
        compressor.connect(this.ctx.destination);
        this.master = this.ctx.createGain();
        this.master.gain.value = this._muted ? 0 : MASTER_VOLUME;
        this.master.connect(compressor);
        this.musicOut = this.ctx.createGain();
        this.musicOut.connect(compressor);
        const len = Math.floor(this.ctx.sampleRate * 0.5);
        this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        this.ctx.addEventListener('statechange', () => this.note(`state → ${this.ctx?.state}`));
        this.note(`${source}: created (${this.ctx.state}, ${this.ctx.sampleRate} Hz)`);
      }
      if (this.ctx.state !== 'running') {
        // iOS Safari: resume() only counts inside a gesture, and playing a silent
        // one-sample buffer in that same gesture is what actually wakes the audio up.
        const ctx = this.ctx;
        ctx.resume().then(
          () => this.note(`${source}: resume ok (${ctx.state})`),
          (e: unknown) => this.note(`${source}: resume failed: ${String(e)}`),
        );
        const silent = ctx.createBufferSource();
        silent.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
        silent.connect(ctx.destination);
        silent.start(0);
      }
    } catch (e) {
      this.note(`${source}: error ${String(e)}`);
    }
  }

  /**
   * Unlock audio on every kind of user gesture. iPhone Safari only allows audio to start
   * when a touch *ends* (touchend / pointerup / click), not on touch-down; desktop browsers
   * accept pointerdown too. Also re-wakes audio after iOS interrupts it (call, app switch).
   */
  installUnlock(target: EventTarget = window): void {
    const opts = { capture: true, passive: true } as const;
    for (const type of ['touchend', 'pointerup', 'click', 'keydown']) {
      target.addEventListener(type, () => this.unlock(type, true), opts);
    }
    // Touch-down may only wake an existing context, never create one.
    target.addEventListener('pointerdown', () => this.unlock('pointerdown', false), opts);
  }

  /** The running audio context and the music output, once audio is unlocked; else null. */
  musicTarget(): { ctx: AudioContext; out: GainNode } | null {
    if (!this.ctx || !this.musicOut || this.ctx.state !== 'running') return null;
    return { ctx: this.ctx, out: this.musicOut };
  }

  // ---------- diagnostics (shown by the ?debug panel) ----------

  private readonly log: string[] = [];
  private played = 0;
  private skipped = 0;

  private note(line: string): void {
    this.log.push(line);
    if (this.log.length > 12) this.log.shift();
  }

  diagnostics(): { state: string; sampleRate: number; muted: boolean; played: number; skipped: number; log: readonly string[] } {
    return {
      state: this.ctx ? this.ctx.state : 'not created',
      sampleRate: this.ctx?.sampleRate ?? 0,
      muted: this._muted,
      played: this.played,
      skipped: this.skipped,
      log: this.log,
    };
  }

  /** A plain loud beep straight to the speakers, bypassing the mix. For the debug panel. */
  testBeep(): void {
    this.unlock('test', true);
    const ctx = this.ctx;
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.frequency.value = 660;
      g.gain.value = 0.5;
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.4);
      this.note(`test beep scheduled (${ctx.state})`);
    } catch (e) {
      this.note(`test beep error ${String(e)}`);
    }
  }

  play(name: SoundName): void {
    if (this._muted || !this.ctx || this.ctx.state !== 'running') {
      this.skipped++;
      return;
    }
    try {
      this.playNow(name);
      this.played++;
    } catch (e) {
      this.note(`play ${name}: ${String(e)}`);
    }
  }

  private playNow(name: SoundName): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.005;
    switch (name) {
      case 'click': // screw turning out: a dry tick
        this.noise(t, 0.025, { filter: 'bandpass', freq: 3800, q: 2, gain: 0.35 });
        this.tone(t, 2200, 0.035, { type: 'square', gain: 0.05, endFreq: 1100 });
        break;
      case 'pop': // soft bubble pop
        this.tone(t, 560, 0.1, { type: 'sine', gain: 0.4, endFreq: 190 });
        break;
      case 'snap': // part clicking into place: two quick clicks
        this.noise(t, 0.02, { filter: 'highpass', freq: 2500, gain: 0.4 });
        this.tone(t, 1500, 0.05, { type: 'triangle', gain: 0.18, endFreq: 650 });
        this.noise(t + 0.035, 0.015, { filter: 'highpass', freq: 3200, gain: 0.25 });
        break;
      case 'whoosh':
        this.noise(t, 0.26, { filter: 'bandpass', freq: 500, endFreq: 2200, q: 1.2, gain: 0.22 });
        break;
      case 'chime': {
        // Power-on: a warm rising arpeggio (E5, G#5, B5, E6).
        const notes = [659.25, 830.61, 987.77, 1318.51];
        notes.forEach((f, i) => {
          const at = t + i * 0.085;
          this.tone(at, f, 0.9, { type: 'sine', gain: i === 3 ? 0.16 : 0.22, attack: 0.008 });
          this.tone(at, f * 2, 0.4, { type: 'triangle', gain: 0.03, attack: 0.008 });
        });
        break;
      }
      case 'coin': {
        const now = performance.now();
        if (now - this.lastCoinAt < COIN_MIN_GAP_MS) return;
        this.lastCoinAt = now;
        const f = 1568 * (1 + (Math.random() - 0.5) * 0.06);
        this.tone(t, f, 0.12, { type: 'sine', gain: 0.11 });
        this.tone(t + 0.045, f * 1.5, 0.18, { type: 'sine', gain: 0.08 });
        break;
      }
      case 'tock': // neutral, soft: "that's not it" without being negative
        this.tone(t, 320, 0.07, { type: 'sine', gain: 0.12, endFreq: 240 });
        break;
      case 'buy': // purchase: a bright two-note "ka-ching"
        this.noise(t, 0.03, { filter: 'highpass', freq: 3000, gain: 0.2 });
        this.tone(t, 1046.5, 0.12, { type: 'triangle', gain: 0.16 });
        this.tone(t + 0.07, 1568, 0.22, { type: 'sine', gain: 0.14 });
        break;
      case 'unlock': {
        // A bigger moment: rising major arpeggio (C5 E5 G5 C6 E6).
        const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
        notes.forEach((f, i) => this.tone(t + i * 0.07, f, 0.7, { type: 'sine', gain: 0.18, attack: 0.008 }));
        break;
      }
      case 'boost': // tapping a technician's bench: a quick soft blip
        this.tone(t, 880, 0.06, { type: 'sine', gain: 0.12, endFreq: 1320 });
        break;
    }
  }

  private tone(at: number, freq: number, dur: number, o: ToneOpts): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(freq, at);
    if (o.endFreq) osc.frequency.exponentialRampToValueAtTime(o.endFreq, at + dur);
    const peak = o.gain ?? 0.2;
    const attack = o.attack ?? 0.003;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(g).connect(this.master!);
    osc.start(at);
    osc.stop(at + dur + 0.02);
  }

  private noise(at: number, dur: number, o: NoiseOpts): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = o.filter ?? 'bandpass';
    filter.frequency.setValueAtTime(o.freq ?? 2000, at);
    if (o.endFreq) filter.frequency.exponentialRampToValueAtTime(o.endFreq, at + dur);
    filter.Q.value = o.q ?? 1;
    const g = ctx.createGain();
    const peak = o.gain ?? 0.2;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + Math.min(0.01, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(filter).connect(g).connect(this.master!);
    src.start(at);
    src.stop(at + dur + 0.02);
  }
}

/** A tiny buzz on Android for tactile taps. iPhone browsers don't support it, so it's skipped there. */
export function haptic(ms = 8): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(ms);
}
