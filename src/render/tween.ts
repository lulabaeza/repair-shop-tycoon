/**
 * Tiny tween helper driven by the Pixi ticker. No library needed.
 * Cancelling resolves the promise early; sequences guard with a generation token.
 */

export type Ease = (t: number) => number;

export const ease = {
  linear: (t: number) => t,
  outQuad: (t: number) => 1 - (1 - t) * (1 - t),
  outCubic: (t: number) => 1 - (1 - t) ** 3,
  inCubic: (t: number) => t ** 3,
  inOutSine: (t: number) => -(Math.cos(Math.PI * t) - 1) / 2,
  /** Overshoots slightly then settles: the "pop" ease from the art style. */
  outBack: (t: number) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
  },
} satisfies Record<string, Ease>;

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

interface Tween {
  elapsed: number;
  delay: number;
  duration: number;
  ease: Ease;
  update: (t: number) => void;
  resolve: () => void;
  owner: object | undefined;
}

export interface TweenOptions {
  /** Milliseconds. */
  duration: number;
  delay?: number;
  ease?: Ease;
  /** Called every frame with eased progress 0..1 (and once with 1 at the end). */
  update: (t: number) => void;
  /** Group key for cancelAll(owner). */
  owner?: object;
}

export class Tweener {
  private tweens: Tween[] = [];

  to(o: TweenOptions): Promise<void> {
    return new Promise((resolve) => {
      this.tweens.push({
        elapsed: 0,
        delay: o.delay ?? 0,
        duration: Math.max(1, o.duration),
        ease: o.ease ?? ease.outCubic,
        update: o.update,
        resolve,
        owner: o.owner,
      });
    });
  }

  wait(ms: number, owner?: object): Promise<void> {
    return this.to({ duration: ms, update: () => {}, owner });
  }

  /** Stop tweens (all, or one owner's) without finishing them. Their promises resolve. */
  cancelAll(owner?: object): void {
    const keep: Tween[] = [];
    for (const tw of this.tweens) {
      if (owner === undefined || tw.owner === owner) tw.resolve();
      else keep.push(tw);
    }
    this.tweens = keep;
  }

  tick(dtMs: number): void {
    if (this.tweens.length === 0) return;
    const done: Tween[] = [];
    for (const tw of [...this.tweens]) {
      tw.elapsed += dtMs;
      if (tw.elapsed < tw.delay) continue;
      const raw = Math.min(1, (tw.elapsed - tw.delay) / tw.duration);
      try {
        tw.update(tw.ease(raw));
      } catch (err) {
        // One broken animation (e.g. its sprite was destroyed) must never stall the game loop.
        console.error('Tween dropped:', err);
        done.push(tw);
        continue;
      }
      if (raw >= 1) done.push(tw);
    }
    if (done.length) {
      this.tweens = this.tweens.filter((t) => !done.includes(t));
      for (const t of done) t.resolve();
    }
  }
}
