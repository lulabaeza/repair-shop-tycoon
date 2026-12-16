/**
 * Placeholder art factory. Every visual in the shop scene is built here so real
 * sprites can replace these rounded shapes later in one place (docs/art-style.md).
 *
 * Each factory returns a Container whose origin is the object's bottom-centre
 * (where it touches the floor/bench), sized from a single `s` scale unit.
 */
import { Container, Graphics } from 'pixi.js';
import { palette, shadow } from './palette';

function groundShadow(width: number, height: number): Graphics {
  return new Graphics().ellipse(0, 0, width / 2, height / 2).fill({ color: shadow.color, alpha: shadow.alpha });
}

/** Window with sky, a soft cloud and a wooden frame, centred on (0,0). */
export function makeWindow(w: number, h: number): Container {
  const c = new Container();
  const frame = Math.max(6, w * 0.06);
  const r = Math.min(16, w * 0.08);
  c.addChild(new Graphics().roundRect(-w / 2, -h / 2, w, h, r).fill(palette.woodDark));
  c.addChild(
    new Graphics()
      .roundRect(-w / 2 + frame, -h / 2 + frame, w - frame * 2, h - frame * 2, Math.max(6, r - frame / 2))
      .fill(palette.sky),
  );
  // Cloud.
  const cloud = new Graphics();
  const cw = w * 0.22;
  cloud.circle(-w * 0.12, -h * 0.12, cw * 0.45).fill({ color: palette.uiPanel, alpha: 0.85 });
  cloud.circle(-w * 0.02, -h * 0.17, cw * 0.55).fill({ color: palette.uiPanel, alpha: 0.85 });
  cloud.roundRect(-w * 0.24, -h * 0.13, cw * 1.25, cw * 0.5, cw * 0.25).fill({ color: palette.uiPanel, alpha: 0.85 });
  c.addChild(cloud);
  // Cross bars.
  const bar = frame * 0.7;
  c.addChild(new Graphics().roundRect(-bar / 2, -h / 2 + frame, bar, h - frame * 2, bar / 2).fill(palette.woodDark));
  c.addChild(new Graphics().roundRect(-w / 2 + frame, -bar / 2, w - frame * 2, bar, bar / 2).fill(palette.woodDark));
  // Sill.
  c.addChild(new Graphics().roundRect(-w / 2 - frame, h / 2 - frame * 0.4, w + frame * 2, frame * 1.2, frame * 0.6).fill(palette.wood));
  return c;
}

/** Kitchen table (the first workbench). Origin: bottom-centre on the floor. Returns the table top height via `topY`. */
export function makeKitchenTable(w: number, h: number): Container & { topY: number } {
  const c = new Container() as Container & { topY: number };
  const topH = Math.max(12, h * 0.16);
  const legW = Math.max(10, w * 0.05);
  const inset = w * 0.08;
  c.addChild(groundShadow(w * 1.05, h * 0.14));
  const legs = new Graphics();
  legs.roundRect(-w / 2 + inset, -h + topH, legW, h - topH, legW / 2).fill(palette.woodDark);
  legs.roundRect(w / 2 - inset - legW, -h + topH, legW, h - topH, legW / 2).fill(palette.woodDark);
  c.addChild(legs);
  // Apron under the top for chunkiness.
  c.addChild(new Graphics().roundRect(-w / 2 + inset * 0.6, -h + topH * 0.6, w - inset * 1.2, topH * 0.9, 8).fill(palette.woodDark));
  c.addChild(new Graphics().roundRect(-w / 2, -h, w, topH, Math.min(12, topH / 2)).fill(palette.wood));
  c.topY = -h;
  return c;
}

/** Desk lamp sitting on a surface. Origin: bottom-centre of its base. */
export function makeLamp(s: number): Container {
  const c = new Container();
  // Warm glow pool.
  c.addChild(new Graphics().ellipse(s * 0.3, -s * 0.02, s * 0.45, s * 0.1).fill({ color: palette.lampWarm, alpha: 0.35 }));
  const g = new Graphics();
  g.roundRect(-s * 0.3, -s * 0.12, s * 0.6, s * 0.12, s * 0.06).fill(palette.deviceDark); // base
  g.roundRect(-s * 0.05, -s * 0.95, s * 0.1, s * 0.85, s * 0.05).fill(palette.deviceBlueGray); // arm
  c.addChild(g);
  const shade = new Graphics().roundRect(-s * 0.05, -s * 1.15, s * 0.7, s * 0.35, s * 0.15).fill(palette.terracotta);
  c.addChild(shade);
  c.addChild(new Graphics().roundRect(s * 0.08, -s * 0.84, s * 0.44, s * 0.08, s * 0.04).fill(palette.lampWarm));
  return c;
}

/** Potted plant. Origin: bottom-centre of the pot. */
export function makePlant(s: number): Container {
  const c = new Container();
  c.addChild(groundShadow(s * 0.8, s * 0.12));
  const leaves = new Graphics();
  leaves.ellipse(-s * 0.2, -s * 0.85, s * 0.2, s * 0.42).fill(palette.plant);
  leaves.ellipse(s * 0.2, -s * 0.85, s * 0.2, s * 0.42).fill(palette.plant);
  leaves.ellipse(0, -s * 1.05, s * 0.2, s * 0.48).fill(palette.mint);
  c.addChild(leaves);
  c.addChild(new Graphics().roundRect(-s * 0.32, -s * 0.55, s * 0.64, s * 0.55, s * 0.12).fill(palette.terracotta));
  c.addChild(new Graphics().roundRect(-s * 0.38, -s * 0.6, s * 0.76, s * 0.14, s * 0.07).fill(palette.terracotta));
  return c;
}

/** Wall shelf with a couple of little props. Origin: centre of the shelf board. */
export function makeShelf(w: number): Container {
  const c = new Container();
  const t = Math.max(8, w * 0.07);
  const g = new Graphics();
  g.roundRect(-w / 2, -t / 2, w, t, t / 2).fill(palette.wood);
  g.roundRect(-w * 0.38, t / 2, t * 0.7, t * 1.6, t * 0.3).fill(palette.woodDark);
  g.roundRect(w * 0.38 - t * 0.7, t / 2, t * 0.7, t * 1.6, t * 0.3).fill(palette.woodDark);
  // Props: a jar of screws (lilac) and a small mint box.
  g.roundRect(-w * 0.35, -t / 2 - w * 0.26, w * 0.18, w * 0.26, 6).fill(palette.lilac);
  g.roundRect(-w * 0.1, -t / 2 - w * 0.16, w * 0.3, w * 0.16, 6).fill(palette.mint);
  g.circle(w * 0.32, -t / 2 - w * 0.09, w * 0.09).fill(palette.coin);
  c.addChild(g);
  return c;
}

/** Simple floor: a flat block with a skirting board. Drawn in absolute coords. */
export function makeFloor(width: number, top: number, bottom: number, color: number = palette.floor): Graphics {
  const g = new Graphics();
  g.rect(0, top, width, bottom - top).fill(color);
  g.rect(0, top - 6, width, 8).fill(palette.woodDark);
  return g;
}

/** A friendly faceless-ish customer. Origin: between the feet. `color` is the jumper. */
export function makeCustomer(s: number, color: number): Container {
  const c = new Container();
  c.addChild(groundShadow(s * 0.5, s * 0.07));
  const legs = new Graphics();
  legs.roundRect(-s * 0.12, -s * 0.24, s * 0.09, s * 0.24, s * 0.04).fill(palette.deviceDark);
  legs.roundRect(s * 0.03, -s * 0.24, s * 0.09, s * 0.24, s * 0.04).fill(palette.deviceDark);
  c.addChild(legs);
  c.addChild(new Graphics().roundRect(-s * 0.2, -s * 0.72, s * 0.4, s * 0.52, s * 0.16).fill(color));
  const head = new Graphics();
  head.circle(0, -s * 0.86, s * 0.15).fill(palette.lampWarm);
  head.circle(-s * 0.05, -s * 0.88, s * 0.016).fill(palette.uiText);
  head.circle(s * 0.05, -s * 0.88, s * 0.016).fill(palette.uiText);
  // moveTo first: an arc otherwise continues from the last point and draws a stray line.
  const smileR = s * 0.045;
  head
    .moveTo(Math.cos(0.15 * Math.PI) * smileR, -s * 0.85 + Math.sin(0.15 * Math.PI) * smileR)
    .arc(0, -s * 0.85, smileR, 0.15 * Math.PI, 0.85 * Math.PI)
    .stroke({ width: Math.max(1.5, s * 0.012), color: palette.uiText });
  c.addChild(head);
  return c;
}

/** Small phone for the shop scene, standing on the table. Origin: bottom-centre. */
export function makeTablePhone(s: number, cracked: boolean): Container {
  const c = new Container();
  const w = s * 0.5;
  const h = s;
  const g = new Graphics();
  g.roundRect(-w / 2, -h, w, h, w * 0.2).fill(palette.deviceDark);
  g.roundRect(-w / 2 + w * 0.12, -h + w * 0.18, w * 0.76, h - w * 0.36, w * 0.08).fill(cracked ? palette.deviceBlueGray : palette.screenMint);
  if (cracked) {
    const ix = w * 0.1;
    const iy = -h * 0.6;
    const stroke = { width: Math.max(1, s * 0.03), color: palette.uiPanel, alpha: 0.85 };
    g.moveTo(ix, iy).lineTo(ix - w * 0.3, iy - h * 0.2).stroke(stroke);
    g.moveTo(ix, iy).lineTo(ix + w * 0.25, iy + h * 0.25).stroke(stroke);
    g.moveTo(ix, iy).lineTo(ix - w * 0.2, iy + h * 0.3).stroke(stroke);
  }
  c.addChild(g);
  return c;
}

/** Speech-bubble style hint ("Tap to repair"). Origin: tip of the bubble's tail. */
export function makeBubble(label: Container, padX: number, padY: number): Container {
  const c = new Container();
  const w = label.width + padX * 2;
  const h = label.height + padY * 2;
  const tail = Math.max(6, h * 0.22);
  const g = new Graphics();
  g.roundRect(-w / 2, -h - tail, w, h, Math.min(16, h / 2)).fill(palette.uiPanel);
  g.poly([-tail, -tail - 1, tail, -tail - 1, 0, 0]).fill(palette.uiPanel);
  c.addChild(g);
  label.position.set(-label.width / 2, -h - tail + padY);
  c.addChild(label);
  return c;
}

/** A coin, centred. */
export function makeCoin(r: number): Graphics {
  const g = new Graphics();
  g.circle(0, 0, r).fill(palette.coin);
  g.circle(0, 0, r * 0.62).fill({ color: palette.coinText, alpha: 0.18 });
  g.roundRect(-r * 0.12, -r * 0.38, r * 0.24, r * 0.76, r * 0.12).fill({ color: palette.coinText, alpha: 0.35 });
  return g;
}

/**
 * Small device for the shop scene (on a table, a counter, or in a customer's hand).
 * Origin: bottom-centre. `s` is roughly the device's height for a phone.
 */
export function makeMiniDevice(deviceId: string, s: number, broken: boolean): Container {
  if (deviceId === 'smartphone') return makeTablePhone(s, broken);
  const c = new Container();
  const g = new Graphics();
  const screen = broken ? palette.deviceBlueGray : palette.screenMint;
  const crack = { width: Math.max(1, s * 0.03), color: palette.uiPanel, alpha: 0.85 };
  switch (deviceId) {
    case 'tablet': {
      const w = s * 0.95;
      const h = s * 0.75;
      g.roundRect(-w / 2, -h, w, h, s * 0.1).fill(palette.deviceDark);
      g.roundRect(-w / 2 + s * 0.08, -h + s * 0.08, w - s * 0.16, h - s * 0.16, s * 0.05).fill(screen);
      if (broken) g.roundRect(w * 0.1, -h * 0.55, w * 0.22, h * 0.32, 3).fill({ color: palette.terracotta, alpha: 0.9 });
      break;
    }
    case 'flip-phone': {
      const w = s * 0.42;
      g.roundRect(-w / 2, -s, w, s * 0.5, w * 0.2).fill(palette.deviceDark);
      g.roundRect(-w / 2 + w * 0.15, -s + w * 0.15, w * 0.7, s * 0.3, w * 0.08).fill(screen);
      g.roundRect(-w / 2, -s * 0.48, w, s * 0.48, w * 0.2).fill(palette.lilac);
      for (let r = 0; r < 3; r++) g.roundRect(-w * 0.3, -s * 0.4 + r * s * 0.11, w * 0.6, s * 0.07, 2).fill(palette.uiPanel);
      if (broken) g.moveTo(-w * 0.3, -s * 0.3).lineTo(w * 0.2, -s * 0.12).stroke(crack);
      break;
    }
    case 'laptop': {
      const w = s * 1.2;
      const h = s * 0.62;
      g.roundRect(-w * 0.42, -h - s * 0.08, w * 0.84, h, s * 0.06).fill(palette.deviceDark);
      g.roundRect(-w * 0.36, -h - s * 0.02, w * 0.72, h - s * 0.12, s * 0.04).fill(screen);
      g.poly([-w / 2, 0, w / 2, 0, w * 0.42, -s * 0.1, -w * 0.42, -s * 0.1]).fill(palette.deviceBlueGray);
      if (broken) {
        for (let i = 0; i < 3; i++) g.circle(-w * 0.15 + i * w * 0.12, -h - s * 0.2 - i * s * 0.08, s * 0.05).fill({ color: palette.floor, alpha: 0.9 });
      }
      break;
    }
    case 'game-console': {
      const w = s * 1.1;
      const h = s * 0.5;
      g.roundRect(-w * 0.32, -h, w * 0.64, h * 0.75, h * 0.3).fill(palette.deviceDark);
      g.circle(-w * 0.32, -h * 0.4, h * 0.42).fill(palette.deviceDark);
      g.circle(w * 0.32, -h * 0.4, h * 0.42).fill(palette.deviceDark);
      g.circle(-w * 0.3, -h * 0.5, h * 0.16).fill(palette.deviceBlueGray);
      g.circle(w * 0.27, -h * 0.58, h * 0.08).fill(palette.coin);
      g.circle(w * 0.36, -h * 0.45, h * 0.08).fill(palette.terracotta);
      g.circle(w * 0.18, -h * 0.45, h * 0.08).fill(palette.mint);
      if (broken) g.moveTo(-w * 0.3, -h * 0.5).lineTo(-w * 0.46, -h * 0.9).stroke({ ...crack, color: palette.terracotta });
      break;
    }
    case 'desktop-pc': {
      const w = s * 0.6;
      g.roundRect(-w / 2, -s, w, s, s * 0.08).fill(palette.deviceDark);
      // A tower, not a screen: drive slot, power button (lit when fixed) and vent slats.
      g.roundRect(-w * 0.32, -s * 0.86, w * 0.64, s * 0.1, s * 0.03).fill(palette.deviceBlueGray);
      g.circle(0, -s * 0.62, s * 0.07).fill(broken ? palette.deviceBlueGray : palette.screenMint);
      for (let i = 0; i < 3; i++) g.roundRect(-w * 0.3, -s * 0.34 + i * s * 0.09, w * 0.6, s * 0.04, s * 0.02).fill(palette.deviceBlueGray);
      // A wisp of smoke while broken.
      if (broken) for (let i = 0; i < 3; i++) g.circle(w * 0.15 + i * s * 0.05, -s * 1.08 - i * s * 0.12, s * (0.06 + i * 0.015)).fill({ color: palette.floor, alpha: 0.9 });
      break;
    }
    default:
      g.roundRect(-s * 0.3, -s, s * 0.6, s, s * 0.1).fill(palette.deviceDark);
  }
  c.addChild(g);
  return c;
}

/** A technician: a customer-style figure with an apron. Origin: between the feet. */
export function makeTechnician(s: number, color: number): Container {
  const c = makeCustomer(s, color);
  const apron = new Graphics();
  apron.roundRect(-s * 0.15, -s * 0.6, s * 0.3, s * 0.38, s * 0.06).fill(palette.uiPanel);
  apron.roundRect(-s * 0.08, -s * 0.48, s * 0.16, s * 0.08, s * 0.03).fill({ color: palette.woodDark, alpha: 0.5 });
  c.addChild(apron);
  return c;
}

/** The long repair counter along the back wall. Origin: top-left of the counter top. */
export function makeCounter(w: number, h: number): Container {
  const c = new Container();
  const top = Math.max(10, h * 0.22);
  c.addChild(new Graphics().roundRect(0, top * 0.6, w, h - top * 0.6, 8).fill(palette.woodDark));
  const panels = new Graphics();
  const n = Math.max(1, Math.round(w / 90));
  const pw = w / n;
  for (let i = 0; i < n; i++) panels.roundRect(i * pw + 8, top + 8, pw - 16, h - top - 16, 8).fill({ color: palette.wood, alpha: 0.45 });
  c.addChild(panels);
  c.addChild(new Graphics().roundRect(-4, 0, w + 8, top, top / 2).fill(palette.wood));
  return c;
}

/** "Manager on duty" portrait for the wall: a framed head-and-shoulders. Origin: centre. */
export function makeManagerPortrait(s: number, jumper: number): Container {
  const c = new Container();
  const g = new Graphics();
  g.roundRect(-s / 2, -s * 0.62, s, s * 1.24, s * 0.12).fill(palette.woodDark);
  g.roundRect(-s / 2 + s * 0.09, -s * 0.53, s - s * 0.18, s * 1.06, s * 0.08).fill(palette.uiPanel);
  // Shoulders, tie and head.
  g.roundRect(-s * 0.3, s * 0.05, s * 0.6, s * 0.42, s * 0.18).fill(jumper);
  g.poly([-s * 0.05, s * 0.07, s * 0.05, s * 0.07, s * 0.03, s * 0.3, 0, s * 0.36, -s * 0.03, s * 0.3]).fill(palette.coin);
  g.circle(0, -s * 0.13, s * 0.2).fill(palette.lampWarm);
  g.circle(-s * 0.07, -s * 0.15, s * 0.025).fill(palette.uiText);
  g.circle(s * 0.07, -s * 0.15, s * 0.025).fill(palette.uiText);
  const r = s * 0.07;
  g.moveTo(Math.cos(0.15 * Math.PI) * r, -s * 0.09 + Math.sin(0.15 * Math.PI) * r)
    .arc(0, -s * 0.09, r, 0.15 * Math.PI, 0.85 * Math.PI)
    .stroke({ width: Math.max(1.5, s * 0.03), color: palette.uiText, cap: 'round' });
  // Little gold star: "on duty".
  const st = s * 0.12;
  const pts: number[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? st : st * 0.45;
    pts.push(s * 0.3 + Math.cos(a) * rr, -s * 0.42 + Math.sin(a) * rr);
  }
  g.poly(pts).fill(palette.coin);
  c.addChild(g);
  return c;
}

/** A salvaged part, centred on (0,0), about `s` wide. Shape and colour from src/data/workshop.ts. */
export function makePartIcon(shape: 'screw' | 'screen' | 'battery' | 'chip', color: number, s: number): Container {
  const c = new Container();
  const g = new Graphics();
  const line = Math.max(1.5, s * 0.08);
  switch (shape) {
    case 'screw':
      g.circle(0, 0, s * 0.42).fill(color).stroke({ width: line, color: palette.deviceDark });
      g.roundRect(-s * 0.26, -line / 2, s * 0.52, line, line / 2).fill(palette.deviceDark);
      g.roundRect(-line / 2, -s * 0.26, line, s * 0.52, line / 2).fill(palette.deviceDark);
      break;
    case 'screen':
      g.roundRect(-s * 0.32, -s * 0.46, s * 0.64, s * 0.92, s * 0.1).fill(palette.deviceDark);
      g.roundRect(-s * 0.24, -s * 0.37, s * 0.48, s * 0.7, s * 0.05).fill(color);
      g.poly([-s * 0.2, -s * 0.1, -s * 0.05, -s * 0.33, s * 0.02, -s * 0.33, -s * 0.2, 0.02 * s]).fill({ color: palette.uiPanel, alpha: 0.6 });
      break;
    case 'battery':
      g.roundRect(-s * 0.12, -s * 0.5, s * 0.24, s * 0.12, s * 0.04).fill(palette.deviceDark);
      g.roundRect(-s * 0.28, -s * 0.4, s * 0.56, s * 0.86, s * 0.1).fill(color).stroke({ width: line, color: palette.deviceDark });
      g.poly([s * 0.04, -s * 0.24, -s * 0.12, s * 0.06, 0, s * 0.06, -s * 0.04, s * 0.3, s * 0.12, -s * 0.02, 0, -s * 0.02]).fill(palette.uiPanel);
      break;
    case 'chip': {
      const leg = s * 0.1;
      for (let i = -1; i <= 1; i++) {
        const o = i * s * 0.2;
        g.roundRect(-s * 0.46, o - leg / 3, s * 0.92, (leg * 2) / 3, leg / 3).fill(palette.woodDark);
        g.roundRect(o - leg / 3, -s * 0.46, (leg * 2) / 3, s * 0.92, leg / 3).fill(palette.woodDark);
      }
      g.roundRect(-s * 0.32, -s * 0.32, s * 0.64, s * 0.64, s * 0.08).fill(color);
      g.circle(-s * 0.16, -s * 0.16, s * 0.06).fill({ color: palette.uiPanel, alpha: 0.7 });
      break;
    }
  }
  c.addChild(g);
  return c;
}

/** The homemade robot that taps a bench: a boxy head on a spring. Origin: bottom-centre. */
export function makeRobot(s: number): Container {
  const c = new Container();
  const g = new Graphics();
  g.roundRect(-s * 0.05, -s * 0.3, s * 0.1, s * 0.3, s * 0.05).fill(palette.deviceBlueGray);
  g.roundRect(-s * 0.4, -s * 0.85, s * 0.8, s * 0.6, s * 0.16).fill(palette.coin).stroke({ width: Math.max(1.5, s * 0.06), color: palette.coinText });
  g.circle(-s * 0.15, -s * 0.57, s * 0.08).fill(palette.uiText);
  g.circle(s * 0.15, -s * 0.57, s * 0.08).fill(palette.uiText);
  g.roundRect(-s * 0.03, -s * 1.05, s * 0.06, s * 0.2, s * 0.03).fill(palette.deviceDark);
  g.circle(0, -s * 1.08, s * 0.08).fill(palette.terracotta);
  c.addChild(g);
  return c;
}

// ---------- decorations (M12) ----------

/** A framed wall poster with a little phone on it. Origin: centre. */
export function makePoster(w: number): Container {
  const c = new Container();
  const h = w * 1.3;
  const g = new Graphics();
  g.roundRect(-w / 2, -h / 2, w, h, w * 0.08).fill(palette.woodDark);
  g.roundRect(-w * 0.42, -h * 0.42, w * 0.84, h * 0.84, w * 0.05).fill(palette.uiPanel);
  g.roundRect(-w * 0.17, -h * 0.3, w * 0.34, h * 0.46, w * 0.05).fill(palette.deviceBlueGray);
  g.roundRect(-w * 0.13, -h * 0.26, w * 0.26, h * 0.32, w * 0.03).fill(palette.screenMint);
  g.roundRect(-w * 0.3, h * 0.22, w * 0.6, h * 0.05, w * 0.025).fill(palette.terracotta);
  g.roundRect(-w * 0.22, h * 0.31, w * 0.44, h * 0.04, w * 0.02).fill(palette.lilac);
  c.addChild(g);
  return c;
}

/** A sitting cat, tail curled. Origin: bottom-centre. */
export function makeCat(s: number): Container {
  const c = new Container();
  c.addChild(groundShadow(s * 0.9, s * 0.12));
  const g = new Graphics();
  const fur = palette.deviceBlueGray;
  g.ellipse(s * 0.05, -s * 0.28, s * 0.3, s * 0.28).fill(fur); // body
  g.roundRect(s * 0.28, -s * 0.12, s * 0.38, s * 0.1, s * 0.05).fill(fur); // tail
  g.circle(-s * 0.1, -s * 0.62, s * 0.2).fill(fur); // head
  g.poly([-s * 0.28, -s * 0.74, -s * 0.24, -s * 0.94, -s * 0.12, -s * 0.78]).fill(fur); // ears
  g.poly([s * 0.08, -s * 0.78, s * 0.04, -s * 0.94, -s * 0.12, -s * 0.78]).fill(fur);
  g.ellipse(-s * 0.1, -s * 0.5, s * 0.1, s * 0.07).fill(palette.uiPanel); // muzzle
  g.circle(-s * 0.17, -s * 0.64, s * 0.025).fill(palette.uiText);
  g.circle(-s * 0.03, -s * 0.64, s * 0.025).fill(palette.uiText);
  c.addChild(g);
  return c;
}

/** A small coffee machine with a steaming cup. Origin: bottom-centre. */
export function makeCoffeeMachine(s: number): Container {
  const c = new Container();
  const g = new Graphics();
  g.roundRect(-s * 0.32, -s * 0.78, s * 0.64, s * 0.78, s * 0.1).fill(palette.deviceDark);
  g.roundRect(-s * 0.26, -s * 0.7, s * 0.52, s * 0.22, s * 0.06).fill(palette.deviceBlueGray);
  g.circle(-s * 0.12, -s * 0.59, s * 0.04).fill(palette.coin);
  g.circle(s * 0.04, -s * 0.59, s * 0.04).fill(palette.screenMint);
  g.roundRect(-s * 0.2, -s * 0.12, s * 0.4, s * 0.08, s * 0.03).fill(palette.woodDark); // drip tray
  g.roundRect(-s * 0.1, -s * 0.28, s * 0.2, s * 0.17, s * 0.04).fill(palette.uiPanel); // cup
  g.roundRect(-s * 0.04, -s * 0.46, s * 0.08, s * 0.1, s * 0.03).fill(palette.woodDark); // nozzle
  c.addChild(g);
  return c;
}
