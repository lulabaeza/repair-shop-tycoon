/**
 * Close-up device art (placeholder shapes). One builder per device; swapping in real art
 * means replacing a builder, nothing else. Everything is centred on the device (0,0).
 */
import { Circle, Container, Graphics, Rectangle } from 'pixi.js';
import { palette } from './palette';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SmartphoneParts {
  width: number;
  height: number;
  /** Screen area in device coordinates. */
  screen: Rect;
  body: Container;
  board: Container;
  screws: Record<'screw-left' | 'screw-right', Container>;
  oldScreen: Container;
  newScreen: Container;
  /** Yellow pull tab on the new screen's protective film; peeled off when it snaps in. */
  newScreenTab: Graphics;
  glow: Graphics;
  face: Container;
  powerButton: Container;
}

/** Tiny deterministic jitter so the crack looks hand-drawn but stays the same every time. */
function jitter(i: number): number {
  const x = Math.sin(i * 12.9898) * 43758.5453;
  return x - Math.floor(x) - 0.5;
}

function screenSlab(r: Rect, color: number): Graphics {
  return new Graphics().roundRect(-r.w / 2, -r.h / 2, r.w, r.h, Math.min(14, r.w * 0.06)).fill(color);
}

export function buildSmartphone(W: number): SmartphoneParts {
  const H = W * 2;
  const m = W * 0.07;
  const screen: Rect = { x: -W / 2 + m, y: -H / 2 + m * 1.8, w: W - 2 * m, h: H - m * 1.8 - m * 2.4 };
  const scx = screen.x + screen.w / 2;
  const scy = screen.y + screen.h / 2;

  // Body with camera dot and speaker slit.
  const body = new Container();
  const bg = new Graphics();
  bg.roundRect(-W / 2, -H / 2, W, H, W * 0.16).fill(palette.deviceDark);
  bg.circle(-W * 0.12, -H / 2 + m * 0.95, W * 0.025).fill(palette.deviceBlueGray);
  bg.roundRect(-W * 0.06, -H / 2 + m * 0.8, W * 0.16, W * 0.03, W * 0.015).fill(palette.deviceBlueGray);
  bg.roundRect(-W * 0.07, H / 2 - m * 1.3, W * 0.14, W * 0.035, W * 0.017).fill({ color: palette.uiText, alpha: 0.6 }); // port
  body.addChild(bg);

  // Internals revealed when the screen comes off.
  const board = new Container();
  const b = new Graphics();
  b.roundRect(screen.x, screen.y, screen.w, screen.h, Math.min(14, screen.w * 0.06)).fill(palette.mint);
  const battery = { x: screen.x + screen.w * 0.12, y: screen.y + screen.h * 0.42, w: screen.w * 0.76, h: screen.h * 0.46 };
  b.roundRect(battery.x, battery.y, battery.w, battery.h, 10).fill(palette.lilac);
  b.roundRect(battery.x + battery.w * 0.35, battery.y + battery.h * 0.4, battery.w * 0.3, battery.h * 0.2, 6).fill({ color: palette.uiPanel, alpha: 0.5 });
  b.roundRect(screen.x + screen.w * 0.12, screen.y + screen.h * 0.08, screen.w * 0.3, screen.h * 0.12, 6).fill(palette.deviceDark);
  b.roundRect(screen.x + screen.w * 0.5, screen.y + screen.h * 0.08, screen.w * 0.38, screen.h * 0.07, 6).fill(palette.deviceDark);
  b.roundRect(screen.x + screen.w * 0.5, screen.y + screen.h * 0.18, screen.w * 0.16, screen.h * 0.12, 5).fill(palette.coin);
  b.roundRect(screen.x + screen.w * 0.7, screen.y + screen.h * 0.18, screen.w * 0.18, screen.h * 0.18, 5).fill(palette.plant);
  board.addChild(b);

  // Screws on the bottom bezel. Generous circular hit areas (>= 44 px touch targets).
  const makeScrew = (x: number) => {
    const c = new Container();
    const r = W * 0.05;
    const g = new Graphics();
    g.circle(0, 0, r).fill(palette.deviceBlueGray);
    g.roundRect(-r * 0.6, -r * 0.14, r * 1.2, r * 0.28, r * 0.1).fill(palette.deviceDark);
    g.roundRect(-r * 0.14, -r * 0.6, r * 0.28, r * 1.2, r * 0.1).fill(palette.deviceDark);
    c.addChild(g);
    c.position.set(x, H / 2 - m * 1.2);
    c.hitArea = new Circle(0, 0, Math.max(26, r * 2.4));
    return c;
  };
  const screws = { 'screw-left': makeScrew(-W * 0.26), 'screw-right': makeScrew(W * 0.26) };

  // Cracked screen.
  const oldScreen = new Container();
  const os = screenSlab(screen, palette.deviceBlueGray);
  const ix = screen.w * 0.18;
  const iy = -screen.h * 0.18;
  const crack = { width: Math.max(1.5, W * 0.012), color: palette.uiPanel, alpha: 0.85 };
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + jitter(i) * 0.5;
    let x = ix;
    let y = iy;
    os.moveTo(x, y);
    const len = screen.w * (0.28 + Math.abs(jitter(i + 20)) * 0.5);
    for (let seg = 1; seg <= 3; seg++) {
      const d = (len / 3) * seg;
      x = ix + Math.cos(a + jitter(i * 3 + seg) * 0.6) * d;
      y = iy + Math.sin(a + jitter(i * 3 + seg) * 0.6) * d;
      x = Math.max(-screen.w / 2 + 2, Math.min(screen.w / 2 - 2, x));
      y = Math.max(-screen.h / 2 + 2, Math.min(screen.h / 2 - 2, y));
      os.lineTo(x, y);
    }
    os.stroke(crack);
  }
  os.circle(ix, iy, W * 0.035).fill({ color: palette.uiPanel, alpha: 0.5 });
  oldScreen.addChild(os);
  oldScreen.position.set(scx, scy);
  oldScreen.hitArea = new Rectangle(-screen.w / 2, -screen.h / 2, screen.w, screen.h);

  // Fresh replacement screen with a glint and a yellow pull tab.
  const newScreen = new Container();
  const ns = screenSlab(screen, palette.deviceBlueGray);
  ns.poly([
    -screen.w * 0.35, -screen.h / 2 + 4,
    -screen.w * 0.12, -screen.h / 2 + 4,
    -screen.w * 0.45, screen.h * 0.1,
    -screen.w / 2 + 4, screen.h * 0.1,
  ]).fill({ color: palette.uiPanel, alpha: 0.22 });
  const newScreenTab = new Graphics().roundRect(screen.w / 2 - 6, -screen.h * 0.42, W * 0.12, W * 0.09, 5).fill(palette.coin);
  newScreen.addChild(ns, newScreenTab);
  newScreen.position.set(scx, scy);
  newScreen.hitArea = new Rectangle(-screen.w / 2 - 8, -screen.h / 2 - 8, screen.w + W * 0.14 + 16, screen.h + 16);

  // Power-on glow and happy face.
  const glow = new Graphics().roundRect(-screen.w / 2, -screen.h / 2, screen.w, screen.h, Math.min(14, screen.w * 0.06)).fill(palette.screenMint);
  glow.position.set(scx, scy);
  glow.alpha = 0;

  const face = new Container();
  const fg = new Graphics();
  const fr = screen.w * 0.22;
  fg.circle(-fr * 0.5, -fr * 0.25, fr * 0.13).fill(palette.deviceDark);
  fg.circle(fr * 0.5, -fr * 0.25, fr * 0.13).fill(palette.deviceDark);
  const smileR = fr * 0.55;
  fg.moveTo(Math.cos(0.15 * Math.PI) * smileR, fr * 0.05 + Math.sin(0.15 * Math.PI) * smileR)
    .arc(0, fr * 0.05, smileR, 0.15 * Math.PI, 0.85 * Math.PI)
    .stroke({ width: Math.max(3, W * 0.025), color: palette.deviceDark, cap: 'round' });
  face.addChild(fg);
  face.position.set(scx, scy);
  face.alpha = 0;

  // Side power button.
  const powerButton = new Container();
  powerButton.addChild(new Graphics().roundRect(-W * 0.01, -H * 0.055, W * 0.055, H * 0.11, W * 0.025).fill(palette.deviceBlueGray));
  powerButton.position.set(W / 2, -H * 0.2);
  powerButton.hitArea = new Circle(W * 0.02, 0, Math.max(28, H * 0.08));

  return { width: W, height: H, screen, body, board, screws, oldScreen, newScreen, newScreenTab, glow, face, powerButton };
}
