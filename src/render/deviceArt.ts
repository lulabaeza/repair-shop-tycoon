/**
 * Close-up device art (placeholder shapes in the palette). One builder per device; swapping
 * in real art means replacing a builder, nothing else. Coordinates are centred on the device.
 *
 * A builder returns its parts bottom-to-top, the tap targets (several step targets may share
 * one part, e.g. the laptop's 'bottom-panel' and 'case'), and a few poses the close-up uses.
 */
import { Circle, Container, Graphics, Rectangle } from 'pixi.js';
import { palette } from './palette';

export type HaloShape = { kind: 'circle'; r: number; dx?: number; dy?: number } | { kind: 'rect'; w: number; h: number; r?: number };

export interface ArtTarget {
  display: Container;
  halo: HaloShape;
}

export interface Pose {
  x: number;
  y: number;
  rotation: number;
  scale: number;
}

export interface DeviceArt {
  width: number;
  height: number;
  /** All parts, bottom first. Target displays are among them. */
  layers: Container[];
  targets: Record<string, ArtTarget>;
  /** Where set-aside parts and new parts wait beside the device. */
  aside: Pose;
  /** Mint glow shown at power-on (alpha 0 until then). */
  glow: Container;
  /** Smiley shown at power-on. */
  face: Container;
}

// ---------- shared bits ----------

function slab(w: number, h: number, r: number, color: number): Graphics {
  return new Graphics().roundRect(-w / 2, -h / 2, w, h, r).fill(color);
}

function at<T extends Container>(c: T, x: number, y: number): T {
  c.position.set(x, y);
  return c;
}

function screw(r: number): Container {
  const c = new Container();
  const g = new Graphics();
  g.circle(0, 0, r).fill(palette.deviceBlueGray);
  g.roundRect(-r * 0.6, -r * 0.14, r * 1.2, r * 0.28, r * 0.1).fill(palette.deviceDark);
  g.roundRect(-r * 0.14, -r * 0.6, r * 0.28, r * 1.2, r * 0.1).fill(palette.deviceDark);
  c.addChild(g);
  c.hitArea = new Circle(0, 0, Math.max(26, r * 2.4));
  return c;
}

function screwPair(r: number, x: number, y: number): [Container, Container] {
  return [at(screw(r), -x, y), at(screw(r), x, y)];
}

function glowRect(w: number, h: number, r: number): Graphics {
  const g = slab(w, h, r, palette.screenMint);
  g.alpha = 0;
  return g;
}

function smiley(size: number): Container {
  const c = new Container();
  const g = new Graphics();
  g.circle(-size * 0.5, -size * 0.25, size * 0.13).fill(palette.deviceDark);
  g.circle(size * 0.5, -size * 0.25, size * 0.13).fill(palette.deviceDark);
  const r = size * 0.55;
  const a0 = 0.15 * Math.PI;
  // moveTo first: an arc otherwise continues from the last point and draws a stray line.
  g.moveTo(Math.cos(a0) * r, size * 0.05 + Math.sin(a0) * r)
    .arc(0, size * 0.05, r, a0, 0.85 * Math.PI)
    .stroke({ width: Math.max(3, size * 0.12), color: palette.deviceDark, cap: 'round' });
  c.addChild(g);
  c.alpha = 0;
  return c;
}

function rectHit(c: Container, w: number, h: number, pad = 8): Container {
  c.hitArea = new Rectangle(-w / 2 - pad, -h / 2 - pad, w + pad * 2, h + pad * 2);
  return c;
}

function circleHit(c: Container, r: number): Container {
  c.hitArea = new Circle(0, 0, Math.max(28, r));
  return c;
}

function wrap(...gs: Graphics[]): Container {
  const c = new Container();
  c.addChild(...gs);
  return c;
}

/** Tiny deterministic jitter so cracks look hand-drawn but stay the same every time. */
function jitter(i: number): number {
  const x = Math.sin(i * 12.9898) * 43758.5453;
  return x - Math.floor(x) - 0.5;
}

/** A small chip board with a few components, filling w × h. */
function board(w: number, h: number): Container {
  const g = new Graphics();
  g.roundRect(-w / 2, -h / 2, w, h, 12).fill(palette.mint);
  g.roundRect(-w * 0.4, -h * 0.42, w * 0.28, h * 0.14, 5).fill(palette.deviceDark);
  g.roundRect(w * 0.05, -h * 0.42, w * 0.35, h * 0.08, 5).fill(palette.deviceDark);
  g.roundRect(w * 0.05, -h * 0.3, w * 0.14, h * 0.1, 4).fill(palette.coin);
  g.roundRect(w * 0.24, -h * 0.3, w * 0.16, h * 0.14, 4).fill(palette.plant);
  return wrap(g);
}

/** A part with a coloured pull tab that peels away after it snaps in. */
function addTab(c: Container, x: number, y: number, s: number): void {
  const tab = new Graphics().roundRect(0, 0, s, s * 0.75, 5).fill(palette.coin);
  tab.label = 'tab';
  tab.position.set(x, y);
  c.addChild(tab);
}

function battery(w: number, h: number): Container {
  const g = new Graphics();
  g.roundRect(-w / 2, -h / 2, w, h, 10).fill(palette.lilac);
  g.roundRect(-w * 0.18, -h * 0.12, w * 0.36, h * 0.24, 6).fill({ color: palette.uiPanel, alpha: 0.55 });
  g.roundRect(-w * 0.08, -h / 2 - h * 0.06, w * 0.16, h * 0.08, 3).fill(palette.coin);
  return rectHit(wrap(g), w, h);
}

function fan(r: number): Container {
  const c = new Container();
  const blades = new Graphics();
  blades.circle(0, 0, r).fill(palette.deviceDark);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    blades
      .poly([0, 0, Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9, Math.cos(a + 0.5) * r * 0.9, Math.sin(a + 0.5) * r * 0.9])
      .fill(palette.deviceBlueGray);
  }
  blades.circle(0, 0, r * 0.22).fill(palette.uiText);
  const dust = new Graphics();
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4;
    const d = r * (0.2 + Math.abs(jitter(i)) * 1.4);
    dust.circle(Math.cos(a) * d * 0.7, Math.sin(a) * d * 0.7, r * (0.08 + Math.abs(jitter(i + 7)) * 0.1)).fill({ color: palette.floor, alpha: 0.95 });
  }
  dust.label = 'dust';
  c.addChild(blades, dust);
  return circleHit(c, r * 1.1);
}

function cpu(s: number): Container {
  const g = new Graphics();
  g.roundRect(-s / 2, -s / 2, s, s, 6).fill(palette.deviceDark);
  g.roundRect(-s * 0.32, -s * 0.32, s * 0.64, s * 0.64, 4).fill(palette.deviceBlueGray);
  return rectHit(wrap(g), s, s, 14);
}

function sideButton(w: number, h: number): Container {
  return wrap(new Graphics().roundRect(-w / 2, -h / 2, w, h, Math.min(w, h) / 2).fill(palette.deviceBlueGray));
}

// ---------- devices ----------

function buildSmartphone(): DeviceArt {
  const W = 200;
  const H = 400;
  const m = W * 0.07;
  const sw = W - 2 * m;
  const sh = H - m * 1.8 - m * 2.4;
  const scy = -H / 2 + m * 1.8 + sh / 2;

  const body = new Graphics();
  body.roundRect(-W / 2, -H / 2, W, H, W * 0.16).fill(palette.deviceDark);
  body.circle(-W * 0.12, -H / 2 + m * 0.95, W * 0.025).fill(palette.deviceBlueGray);
  body.roundRect(-W * 0.06, -H / 2 + m * 0.8, W * 0.16, W * 0.03, W * 0.015).fill(palette.deviceBlueGray);
  body.roundRect(-W * 0.07, H / 2 - m * 1.3, W * 0.14, W * 0.035, W * 0.017).fill({ color: palette.uiText, alpha: 0.6 });

  const inside = at(board(sw, sh), 0, scy);
  const big = new Graphics().roundRect(-sw * 0.38, sh * 0.0, sw * 0.76, sh * 0.42, 10).fill(palette.lilac);
  inside.addChild(big);

  const [sl, sr] = screwPair(W * 0.05, W * 0.26, H / 2 - m * 1.2);

  // Cracked screen.
  const os = slab(sw, sh, 12, palette.deviceBlueGray);
  const ix = sw * 0.18;
  const iy = -sh * 0.18;
  const crack = { width: 2.4, color: palette.uiPanel, alpha: 0.85 };
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + jitter(i) * 0.5;
    let x = ix;
    let y = iy;
    os.moveTo(x, y);
    const len = sw * (0.28 + Math.abs(jitter(i + 20)) * 0.5);
    for (let seg = 1; seg <= 3; seg++) {
      const d = (len / 3) * seg;
      x = Math.max(-sw / 2 + 2, Math.min(sw / 2 - 2, ix + Math.cos(a + jitter(i * 3 + seg) * 0.6) * d));
      y = Math.max(-sh / 2 + 2, Math.min(sh / 2 - 2, iy + Math.sin(a + jitter(i * 3 + seg) * 0.6) * d));
      os.lineTo(x, y);
    }
    os.stroke(crack);
  }
  os.circle(ix, iy, W * 0.035).fill({ color: palette.uiPanel, alpha: 0.5 });
  const oldScreen = rectHit(at(wrap(os), 0, scy), sw, sh, 0);

  // Fresh screen with a glint and a pull tab.
  const ns = slab(sw, sh, 12, palette.deviceBlueGray);
  ns.poly([-sw * 0.35, -sh / 2 + 4, -sw * 0.12, -sh / 2 + 4, -sw * 0.45, sh * 0.1, -sw / 2 + 4, sh * 0.1]).fill({ color: palette.uiPanel, alpha: 0.22 });
  const newScreen = rectHit(at(wrap(ns), 0, scy), sw, sh);
  addTab(newScreen, sw / 2 - 6, -sh * 0.42, W * 0.12);

  const power = circleHit(at(sideButton(W * 0.05, H * 0.11), W / 2 + W * 0.015, -H * 0.2), H * 0.08);

  return {
    width: W,
    height: H,
    layers: [wrap(body), inside, sl, sr, oldScreen, power, newScreen],
    targets: {
      'screw-left': { display: sl, halo: { kind: 'circle', r: W * 0.09 } },
      'screw-right': { display: sr, halo: { kind: 'circle', r: W * 0.09 } },
      'old-screen': { display: oldScreen, halo: { kind: 'rect', w: sw + 20, h: sh + 20 } },
      'new-screen': { display: newScreen, halo: { kind: 'rect', w: sw + 20, h: sh + 20 } },
      'power-button': { display: power, halo: { kind: 'circle', r: W * 0.1 } },
    },
    aside: { x: W * 0.62, y: H * 0.06, rotation: 0.18, scale: 0.92 },
    glow: at(glowRect(sw, sh, 12), 0, scy),
    face: at(smiley(sw * 0.22), 0, scy),
  };
}

function buildTablet(): DeviceArt {
  const W = 260;
  const H = 340;
  const frame = new Graphics().roundRect(-W / 2, -H / 2, W, H, 26).fill(palette.deviceDark);
  const cw = W - 28;
  const ch = H - 56;
  const cy = -6;
  const inside = at(board(cw, ch), 0, cy);
  const bat = at(battery(cw * 0.7, ch * 0.42), 0, cy + ch * 0.18);
  const [sl, sr] = screwPair(10, W * 0.32, H / 2 - 16);
  const cover = new Graphics().roundRect(-cw / 2, -ch / 2, cw, ch, 18).fill(palette.deviceBlueGray);
  cover.roundRect(-cw / 2 + 16, -ch / 2 + 16, 34, 34, 10).fill(palette.deviceDark);
  cover.circle(-cw / 2 + 33, -ch / 2 + 33, 8).fill(palette.uiText);
  cover.roundRect(-cw * 0.1, ch * 0.1, cw * 0.2, cw * 0.2, 12).fill({ color: palette.uiPanel, alpha: 0.18 });
  const backCover = rectHit(at(wrap(cover), 0, cy), cw, ch);
  const power = circleHit(at(sideButton(W * 0.16, 10), W * 0.25, -H / 2 - 2), 26);
  return {
    width: W,
    height: H,
    layers: [wrap(frame), inside, bat, sl, sr, power, backCover],
    targets: {
      'screw-left': { display: sl, halo: { kind: 'circle', r: 18 } },
      'screw-right': { display: sr, halo: { kind: 'circle', r: 18 } },
      'back-cover': { display: backCover, halo: { kind: 'rect', w: cw + 20, h: ch + 20 } },
      battery: { display: bat, halo: { kind: 'rect', w: cw * 0.7 + 20, h: ch * 0.42 + 20 } },
      'power-button': { display: power, halo: { kind: 'circle', r: 22 } },
    },
    aside: { x: 0, y: H * 0.88, rotation: Math.PI / 2 + 0.08, scale: 0.5 },
    glow: at(glowRect(cw, ch, 18), 0, cy),
    face: at(smiley(cw * 0.2), 0, cy),
  };
}

function buildFlipPhone(): DeviceArt {
  const W = 160;
  const H = 380;
  const top = new Graphics();
  top.roundRect(-W / 2, -H / 2, W, H * 0.47, 22).fill(palette.deviceDark);
  const scrW = W * 0.72;
  const scrH = H * 0.3;
  const scrY = -H / 2 + H * 0.235;
  top.roundRect(-scrW / 2, scrY - scrH / 2, scrW, scrH, 10).fill(palette.deviceBlueGray);
  const hinge = new Graphics().roundRect(-W * 0.42, -H * 0.04, W * 0.84, H * 0.07, 10).fill(palette.deviceBlueGray);
  const bottom = new Graphics().roundRect(-W / 2, H * 0.02, W, H * 0.48, 22).fill(palette.deviceDark);

  const padW = W * 0.78;
  const padH = H * 0.34;
  const padY = H * 0.25;
  const kp = new Graphics().roundRect(-padW / 2, -padH / 2, padW, padH, 10).fill(palette.deviceBlueGray);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 3; c++) {
      kp.roundRect(-padW / 2 + 10 + c * ((padW - 20) / 3), -padH / 2 + 8 + r * ((padH - 16) / 4), (padW - 20) / 3 - 6, (padH - 16) / 4 - 6, 6).fill(palette.uiPanel);
    }
  }
  const keypad = rectHit(at(wrap(kp), 0, padY), padW, padH);
  const [sl, sr] = screwPair(8, W * 0.3, H / 2 - 14);
  const sh = new Graphics().roundRect(-W / 2 + 6, -padH / 2 - 10, W - 12, padH + 20, 18).fill(palette.lilac);
  sh.roundRect(-W * 0.2, -padH / 2 + 4, W * 0.4, 8, 4).fill({ color: palette.uiPanel, alpha: 0.4 });
  const shell = rectHit(at(wrap(sh), 0, padY), W - 12, padH + 20);
  const power = circleHit(at(sideButton(8, H * 0.08), W / 2 + 2, H * 0.12), 26);
  return {
    width: W,
    height: H,
    layers: [wrap(top), wrap(bottom), wrap(hinge), keypad, power, shell, sl, sr],
    targets: {
      'screw-left': { display: sl, halo: { kind: 'circle', r: 16 } },
      'screw-right': { display: sr, halo: { kind: 'circle', r: 16 } },
      shell: { display: shell, halo: { kind: 'rect', w: W + 8, h: padH + 40 } },
      keypad: { display: keypad, halo: { kind: 'rect', w: padW + 20, h: padH + 20 } },
      'power-button': { display: power, halo: { kind: 'circle', r: 20 } },
    },
    aside: { x: W * 0.95, y: H * 0.1, rotation: 0.22, scale: 0.9 },
    glow: at(glowRect(scrW, scrH, 10), 0, scrY),
    face: at(smiley(scrW * 0.24), 0, scrY),
  };
}

function buildLaptop(): DeviceArt {
  const W = 320;
  const H = 230;
  const body = new Graphics().roundRect(-W / 2, -H / 2, W, H, 22).fill(palette.deviceDark);
  const iw = W - 30;
  const ih = H - 34;
  const inside = board(iw, ih);
  const f = at(fan(ih * 0.3), -iw * 0.22, ih * 0.08);
  const chip = at(cpu(ih * 0.3), iw * 0.2, ih * 0.08);
  const pnl = new Graphics().roundRect(-iw / 2, -ih / 2, iw, ih, 16).fill(palette.deviceBlueGray);
  for (let i = 0; i < 6; i++) pnl.roundRect(-iw * 0.36 + i * 14, -ih * 0.3, 7, ih * 0.6, 3).fill({ color: palette.deviceDark, alpha: 0.45 });
  pnl.roundRect(iw * 0.18, -ih * 0.36, iw * 0.2, 10, 5).fill({ color: palette.uiPanel, alpha: 0.25 });
  const panel = rectHit(wrap(pnl), iw, ih);
  const [sl, sr] = screwPair(10, iw / 2 - 16, ih / 2 - 16);
  const power = circleHit(at(sideButton(10, H * 0.16), W / 2 + 2, -H * 0.2), 26);
  return {
    width: W,
    height: H,
    layers: [wrap(body), inside, f, chip, power, panel, sl, sr],
    targets: {
      'screw-left': { display: sl, halo: { kind: 'circle', r: 18 } },
      'screw-right': { display: sr, halo: { kind: 'circle', r: 18 } },
      'bottom-panel': { display: panel, halo: { kind: 'rect', w: iw + 20, h: ih + 20 } },
      case: { display: panel, halo: { kind: 'rect', w: iw + 20, h: ih + 20 } },
      fan: { display: f, halo: { kind: 'circle', r: ih * 0.38 } },
      cpu: { display: chip, halo: { kind: 'rect', w: ih * 0.3 + 22, h: ih * 0.3 + 22 } },
      'power-button': { display: power, halo: { kind: 'circle', r: 22 } },
    },
    aside: { x: 0, y: H * 0.95, rotation: 0.06, scale: 0.6 },
    glow: glowRect(iw, ih, 16),
    face: smiley(ih * 0.3),
  };
}

function buildGameConsole(): DeviceArt {
  const W = 320;
  const H = 210;
  const body = new Graphics();
  body.roundRect(-W / 2 + 20, -H / 2, W - 40, H * 0.72, 40).fill(palette.deviceDark);
  body.circle(-W / 2 + 62, H * 0.18, 58).fill(palette.deviceDark);
  body.circle(W / 2 - 62, H * 0.18, 58).fill(palette.deviceDark);
  const iw = W - 80;
  const ih = H * 0.58;
  const iy = -H * 0.12;
  const inside = at(board(iw, ih), 0, iy);
  const stick = new Graphics();
  stick.circle(0, 0, 26).fill(palette.deviceBlueGray);
  stick.circle(0, 0, 15).fill(palette.uiText);
  const joystick = circleHit(at(wrap(stick), -iw * 0.26, iy + ih * 0.1), 34);
  const f = at(fan(24), iw * 0.26, iy + ih * 0.1);
  const sh = new Graphics().roundRect(-iw / 2 - 6, -ih / 2 - 6, iw + 12, ih + 12, 26).fill(palette.terracotta);
  sh.circle(-iw * 0.26, ih * 0.1, 20).fill({ color: palette.deviceDark, alpha: 0.5 });
  sh.circle(iw * 0.26, ih * 0.1 - 8, 7).fill(palette.coin);
  sh.circle(iw * 0.26 + 14, ih * 0.1 + 4, 7).fill(palette.mint);
  sh.circle(iw * 0.26 - 14, ih * 0.1 + 4, 7).fill(palette.lilac);
  const shell = rectHit(at(wrap(sh), 0, iy), iw + 12, ih + 12);
  const [sl, sr] = screwPair(10, W / 2 - 62, H * 0.3);
  const power = circleHit(at(wrap(new Graphics().circle(0, 0, 13).fill(palette.deviceBlueGray)), 0, -H / 2 - 4), 28);
  const bar = { w: iw * 0.5, h: 12, y: iy - ih / 2 + 16 };
  return {
    width: W,
    height: H,
    layers: [wrap(body), inside, joystick, f, shell, power, sl, sr],
    targets: {
      'screw-left': { display: sl, halo: { kind: 'circle', r: 18 } },
      'screw-right': { display: sr, halo: { kind: 'circle', r: 18 } },
      controller: { display: shell, halo: { kind: 'rect', w: iw + 32, h: ih + 32 } },
      case: { display: shell, halo: { kind: 'rect', w: iw + 32, h: ih + 32 } },
      joystick: { display: joystick, halo: { kind: 'circle', r: 36 } },
      fan: { display: f, halo: { kind: 'circle', r: 34 } },
      'power-button': { display: power, halo: { kind: 'circle', r: 22 } },
    },
    aside: { x: 0, y: H * 1.05, rotation: -0.05, scale: 0.62 },
    glow: at(glowRect(bar.w, bar.h, 6), 0, bar.y),
    face: at(smiley(26), 0, iy + 6),
  };
}

function buildDesktopPc(): DeviceArt {
  const W = 240;
  const H = 340;
  const tower = new Graphics().roundRect(-W / 2, -H / 2, W, H, 22).fill(palette.deviceDark);
  const iw = W - 36;
  const ih = H - 50;
  const inside = board(iw, ih);
  const card = new Graphics();
  card.roundRect(-iw * 0.4, -20, iw * 0.8, 40, 8).fill(palette.lilac);
  card.circle(-iw * 0.18, 0, 14).fill(palette.deviceDark);
  card.circle(iw * 0.18, 0, 14).fill(palette.deviceDark);
  const gpu = rectHit(at(wrap(card), 0, -ih * 0.04), iw * 0.8, 40, 12);
  const box = new Graphics().roundRect(-iw * 0.34, -34, iw * 0.68, 68, 10).fill(palette.deviceBlueGray);
  box.circle(-iw * 0.14, 0, 22).fill(palette.deviceDark);
  box.roundRect(iw * 0.08, -16, iw * 0.18, 32, 5).fill(palette.coin);
  const psu = rectHit(at(wrap(box), 0, ih * 0.32), iw * 0.68, 68);
  const side = new Graphics().roundRect(-iw / 2, -ih / 2, iw, ih, 14).fill(palette.deviceBlueGray);
  side.roundRect(-iw * 0.32, -ih * 0.38, iw * 0.64, ih * 0.5, 12).fill({ color: palette.screenMint, alpha: 0.45 });
  const panel = rectHit(wrap(side), iw, ih);
  const [sl, sr] = screwPair(10, iw / 2 - 16, ih / 2 - 16);
  const power = circleHit(at(sideButton(W * 0.18, 12), W * 0.22, -H / 2 - 3), 28);
  return {
    width: W,
    height: H,
    layers: [wrap(tower), inside, gpu, psu, power, panel, sl, sr],
    targets: {
      'screw-left': { display: sl, halo: { kind: 'circle', r: 18 } },
      'screw-right': { display: sr, halo: { kind: 'circle', r: 18 } },
      'side-panel': { display: panel, halo: { kind: 'rect', w: iw + 20, h: ih + 20 } },
      gpu: { display: gpu, halo: { kind: 'rect', w: iw * 0.8 + 20, h: 60 } },
      psu: { display: psu, halo: { kind: 'rect', w: iw * 0.68 + 20, h: 88 } },
      'power-button': { display: power, halo: { kind: 'circle', r: 24 } },
    },
    aside: { x: 0, y: H * 0.88, rotation: Math.PI / 2 - 0.08, scale: 0.5 },
    glow: at(glowRect(iw * 0.5, 14, 7), 0, -ih * 0.36),
    face: at(smiley(34), 0, -ih * 0.22),
  };
}

const BUILDERS: Record<string, () => DeviceArt> = {
  'desktop-pc': buildDesktopPc,
  smartphone: buildSmartphone,
  tablet: buildTablet,
  'flip-phone': buildFlipPhone,
  laptop: buildLaptop,
  'game-console': buildGameConsole,
};

export function buildDeviceArt(deviceId: string): DeviceArt {
  const builder = BUILDERS[deviceId];
  if (!builder) throw new Error(`No close-up art for device "${deviceId}"`);
  return builder();
}

export function hasDeviceArt(deviceId: string): boolean {
  return deviceId in BUILDERS;
}
