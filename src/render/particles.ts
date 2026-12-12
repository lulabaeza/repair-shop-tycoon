/** Small flat particle pops (circles and chips) in palette colours. */
import { Container, Graphics } from 'pixi.js';

interface Particle {
  g: Graphics;
  vx: number;
  vy: number;
  spin: number;
  life: number;
  maxLife: number;
  gravity: number;
  startScale: number;
}

export interface BurstOptions {
  count?: number;
  colors: readonly number[];
  /** Pixels per second. */
  speed?: number;
  size?: number;
  gravity?: number;
  /** Seconds. */
  life?: number;
  /** Launch angle range in radians; default full circle. */
  angle?: [number, number];
  shape?: 'circle' | 'chip';
}

export class Particles {
  readonly layer = new Container();
  private list: Particle[] = [];

  burst(x: number, y: number, o: BurstOptions): void {
    const count = o.count ?? 10;
    const speed = o.speed ?? 260;
    const size = o.size ?? 6;
    const [a0, a1] = o.angle ?? [0, Math.PI * 2];
    for (let i = 0; i < count; i++) {
      const color = o.colors[i % o.colors.length]!;
      const s = size * (0.6 + Math.random() * 0.8);
      const g = new Graphics();
      if (o.shape === 'chip') g.roundRect(-s, -s * 0.6, s * 2, s * 1.2, s * 0.4).fill(color);
      else g.circle(0, 0, s).fill(color);
      g.position.set(x, y);
      g.rotation = Math.random() * Math.PI;
      const a = a0 + Math.random() * (a1 - a0);
      const v = speed * (0.5 + Math.random() * 0.7);
      const life = (o.life ?? 0.6) * (0.75 + Math.random() * 0.5);
      this.layer.addChild(g);
      this.list.push({
        g,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        spin: (Math.random() - 0.5) * 10,
        life,
        maxLife: life,
        gravity: o.gravity ?? 600,
        startScale: 1,
      });
    }
  }

  /** Expanding soft ring where the finger touched. */
  ripple(x: number, y: number, color: number, radius = 26): void {
    const g = new Graphics().circle(0, 0, radius).fill({ color, alpha: 0.35 });
    g.position.set(x, y);
    g.scale.set(0.3);
    this.layer.addChild(g);
    this.list.push({ g, vx: 0, vy: 0, spin: 0, life: 0.35, maxLife: 0.35, gravity: 0, startScale: -1 });
  }

  tick(dtSeconds: number): void {
    const dt = Math.min(dtSeconds, 0.05);
    for (const p of this.list) {
      p.life -= dt;
      const k = Math.max(0, p.life / p.maxLife);
      if (p.startScale < 0) {
        // ripple: grow and fade
        p.g.scale.set(0.3 + (1 - k) * 1.2);
        p.g.alpha = k;
        continue;
      }
      p.vy += p.gravity * dt;
      p.g.x += p.vx * dt;
      p.g.y += p.vy * dt;
      p.g.rotation += p.spin * dt;
      p.g.alpha = Math.min(1, k * 2);
      p.g.scale.set(0.4 + 0.6 * k);
    }
    const dead = this.list.filter((p) => p.life <= 0);
    if (dead.length) {
      for (const p of dead) p.g.destroy();
      this.list = this.list.filter((p) => p.life > 0);
    }
  }

  clear(): void {
    for (const p of this.list) p.g.destroy();
    this.list = [];
  }
}
