/**
 * Full-screen repair close-up: the signature mechanic. Tap each step on a big chunky device;
 * every tap gets motion, sound and a small particle pop. Wrong taps only make the hint pulse.
 *
 * Reads the repair session from Game and calls game.tap(); the game pays out, this only
 * celebrates (coins fly to the HUD counter, which releases the held amount as they land).
 */
import { Container, FederatedPointerEvent, Graphics, Text, type PointData } from 'pixi.js';
import { haptic, type SoundManager } from '../audio/sound';
import type { Game } from '../core/game';
import { currentStep, remainingTargets } from '../core/repair';
import { DEVICE_CONTENT } from '../data/devices';
import { buildSmartphone, type SmartphoneParts } from './deviceParts';
import { palette } from './palette';
import type { Particles } from './particles';
import { makeCoin } from './shapes';
import { ease, lerp, type Tweener } from './tween';

/** Where flying coins go, and how the HUD learns they've landed. */
export interface CoinSink {
  /** Screen point (canvas pixels) of the coin counter icon. */
  coinTarget(): PointData;
  /** A coin landed: show its share of what's still held back (held / coinsLeft). */
  releaseShare(coinsLeft: number): void;
  releaseAll(): void;
  bump(): void;
}

export interface CloseupDeps {
  game: Game;
  tweener: Tweener;
  particles: Particles;
  sound: SoundManager;
  coins: CoinSink;
  safeArea: () => { top: number; bottom: number };
  onClosed: () => void;
}

/** Seconds without progress before the hint pulse gets stronger. */
const HINT_STRONG_AFTER = 1.5;
const FLYING_COINS = 5;

export class RepairCloseup {
  readonly root = new Container();
  private readonly bg = new Graphics();
  private readonly phone = new Container();
  private readonly halos = new Graphics();
  /** Halo for the screen targets; follows the screen's rotation and scale. */
  private readonly rectHalo = new Graphics();
  private readonly fx = new Container();
  private readonly stepLabel: Text;
  private readonly hintText: Text;
  private readonly quote = new Container();
  private readonly backButton = new Container();
  private parts: SmartphoneParts | null = null;

  private w = 1;
  private h = 1;
  private gen = 0;
  private time = 0;
  private idle = 0;
  private haloPop = 0;
  private finishing = false;
  private line = '';
  private readonly busy = new Set<string>();

  constructor(private readonly deps: CloseupDeps) {
    this.root.visible = false;
    this.bg.eventMode = 'static';
    this.bg.on('pointerdown', (e: FederatedPointerEvent) => this.wrongTap(e.global));
    this.stepLabel = new Text({
      text: '',
      style: { fontFamily: 'Nunito', fontWeight: '800', fontSize: 13, fill: palette.uiText, letterSpacing: 1.5 },
    });
    this.stepLabel.alpha = 0.6;
    this.stepLabel.anchor.set(0.5, 0);
    this.hintText = new Text({
      text: '',
      style: { fontFamily: 'Nunito', fontWeight: '800', fontSize: 24, fill: palette.uiText, align: 'center' },
    });
    this.hintText.anchor.set(0.5, 0);
    this.backButton.eventMode = 'static';
    this.backButton.cursor = 'pointer';
    this.backButton.on('pointerdown', () => this.cancel());
    this.root.addChild(this.bg, this.phone, this.stepLabel, this.hintText, this.quote, this.backButton, this.fx);
  }

  get isOpen(): boolean {
    return this.root.visible;
  }

  open(): void {
    const session = this.deps.game.session;
    if (!session) return;
    const lines = DEVICE_CONTENT[session.deviceId]?.customerLines ?? [];
    this.line = lines[Math.floor(Math.random() * lines.length)] ?? '';
    this.finishing = false;
    this.idle = 0;
    this.root.visible = true;
    this.build();
    const gen = ++this.gen;
    this.root.alpha = 0;
    this.phone.scale.set(0.6);
    this.deps.sound.play('pop');
    void this.deps.tweener.to({ owner: this, duration: 180, update: (t) => (this.root.alpha = t) });
    void this.deps.tweener.to({
      owner: this,
      duration: 420,
      ease: ease.outBack,
      update: (t) => {
        if (gen === this.gen) this.phone.scale.set(lerp(0.6, 1, t));
      },
    });
  }

  resize(w: number, h: number): void {
    this.w = w;
    this.h = h;
    if (!this.root.visible || this.finishing) return;
    this.deps.tweener.cancelAll(this);
    this.gen++;
    this.busy.clear();
    this.root.alpha = 1;
    this.build();
  }

  // ---------- building ----------

  private get W(): number {
    return Math.min(this.w * 0.5, this.h * 0.25, 260);
  }

  /** (Re)build the scene to match the current session progress. */
  private build(): void {
    const session = this.deps.game.session;
    if (!session) return;
    const { w, h } = this;
    const safe = this.deps.safeArea();

    this.bg.clear();
    this.bg.rect(0, 0, w, h).fill(palette.wood);
    const matW = Math.min(w - 24, this.W * 2.4);
    const matH = this.W * 2.6;
    this.bg.roundRect((w - matW) / 2, h * 0.5 - matH / 2, matW, matH, 24).fill(palette.mint);

    for (const c of this.phone.removeChildren()) {
      if (c !== this.halos && c !== this.rectHalo) c.destroy({ children: true });
    }
    const p = buildSmartphone(this.W);
    this.parts = p;
    this.phone.position.set(w / 2, h * 0.5);
    this.phone.scale.set(1);
    this.phone.addChild(p.body, p.board, this.halos, this.rectHalo, ...Object.values(p.screws), p.oldScreen, p.powerButton, p.newScreen, p.glow, p.face);

    const targets: Record<string, Container> = {
      'screw-left': p.screws['screw-left'],
      'screw-right': p.screws['screw-right'],
      'old-screen': p.oldScreen,
      'new-screen': p.newScreen,
      'power-button': p.powerButton,
    };
    for (const [id, display] of Object.entries(targets)) {
      display.eventMode = 'static';
      display.cursor = 'pointer';
      display.on('pointerdown', (e: FederatedPointerEvent) => this.onTargetTap(id, e));
    }

    // Match progress (after a resize the repair continues where it was).
    const si = session.stepIndex;
    for (const id of ['screw-left', 'screw-right'] as const) {
      p.screws[id].visible = si === 0 && !session.tapped.includes(id);
    }
    p.oldScreen.visible = si <= 1;
    p.newScreen.visible = si >= 2;
    if (si === 2) this.placeAtRest(p.newScreen);
    if (si >= 3) {
      p.newScreen.eventMode = 'none';
      p.newScreenTab.visible = false;
    }
    if (si >= 4) {
      p.glow.alpha = 1;
      p.face.alpha = 1;
    }

    this.stepLabel.position.set(w / 2, safe.top + 72);
    this.hintText.style.wordWrap = true;
    this.hintText.style.wordWrapWidth = w - 40;
    this.hintText.position.set(w / 2, safe.top + 92);

    this.buildQuote(safe.bottom);
    this.buildBackButton(safe.bottom);
    this.updateTexts();
  }

  private restPose() {
    const p = this.parts!;
    const scx = p.screen.x + p.screen.w / 2;
    const scy = p.screen.y + p.screen.h / 2;
    return { x: scx + p.width * 0.62, y: scy + p.height * 0.06, rotation: 0.18, scale: 0.92 };
  }

  private placeAtRest(c: Container): void {
    const r = this.restPose();
    c.position.set(r.x, r.y);
    c.rotation = r.rotation;
    c.scale.set(r.scale);
  }

  private buildQuote(safeBottom: number): void {
    for (const c of this.quote.removeChildren()) c.destroy({ children: true });
    if (!this.line) return;
    const text = new Text({
      text: `“${this.line}”`,
      style: {
        fontFamily: 'Nunito',
        fontWeight: '700',
        fontSize: 15,
        fill: palette.uiText,
        align: 'center',
        wordWrap: true,
        wordWrapWidth: Math.min(this.w - 64, 320),
      },
    });
    text.anchor.set(0.5, 0);
    const padX = 14;
    const padY = 9;
    const bw = text.width + padX * 2;
    const bh = text.height + padY * 2;
    const box = new Graphics().roundRect(-bw / 2, 0, bw, bh, 14).fill({ color: palette.uiPanel, alpha: 0.92 });
    text.position.set(0, padY);
    this.quote.addChild(box, text);
    const phoneBottom = this.h * 0.5 + this.W;
    const backTop = this.h - safeBottom - 24 - 44;
    this.quote.position.set(this.w / 2, Math.min(phoneBottom + 18, backTop - bh - 12));
  }

  private buildBackButton(safeBottom: number): void {
    for (const c of this.backButton.removeChildren()) c.destroy({ children: true });
    const label = new Text({
      text: 'Back to shop',
      style: { fontFamily: 'Nunito', fontWeight: '800', fontSize: 15, fill: palette.uiText },
    });
    const bw = Math.max(150, label.width + 36);
    const bh = 44;
    this.backButton.addChild(new Graphics().roundRect(-bw / 2, -bh / 2, bw, bh, bh / 2).fill(palette.uiPanel));
    label.anchor.set(0.5);
    this.backButton.addChild(label);
    this.backButton.position.set(this.w / 2, this.h - safeBottom - 24 - bh / 2);
    this.backButton.visible = true;
  }

  private updateTexts(): void {
    const session = this.deps.game.session;
    if (!session) return;
    const step = currentStep(session);
    if (!step) {
      this.stepLabel.text = 'REPAIRED';
      this.hintText.text = 'Good as new!';
      return;
    }
    this.stepLabel.text = `STEP ${session.stepIndex + 1} OF ${session.steps.length}`;
    this.hintText.text = step.hint;
  }

  // ---------- per-frame ----------

  update(dtSeconds: number): void {
    if (!this.root.visible) return;
    this.time += dtSeconds;
    this.idle += dtSeconds;
    this.haloPop = Math.max(0, this.haloPop - dtSeconds * 3);
    this.drawHalos();
  }

  /** Soft golden glow behind every target that is still to be tapped. */
  private drawHalos(): void {
    const g = this.halos;
    g.clear();
    this.rectHalo.clear();
    const p = this.parts;
    const session = this.deps.game.session;
    if (!p || !session || this.finishing) return;
    const wave = Math.sin(this.time * 4);
    const strong = this.idle > HINT_STRONG_AFTER;
    const alpha = Math.min(0.9, (strong ? 0.55 : 0.3) + 0.12 * wave + this.haloPop * 0.35);
    const grow = 1 + 0.06 * wave + this.haloPop * 0.25;
    const W = p.width;
    for (const id of remainingTargets(session)) {
      if (this.busy.has(id)) continue;
      if (id === 'screw-left' || id === 'screw-right') {
        const s = p.screws[id];
        g.circle(s.x, s.y, W * 0.09 * grow).fill({ color: palette.coin, alpha });
      } else if (id === 'power-button') {
        const b = p.powerButton;
        g.circle(b.x + W * 0.02, b.y, W * 0.1 * grow).fill({ color: palette.coin, alpha });
      } else {
        const s = id === 'old-screen' ? p.oldScreen : p.newScreen;
        const pad = 10 * grow;
        const r = this.rectHalo;
        r.position.copyFrom(s.position);
        r.rotation = s.rotation;
        r.scale.copyFrom(s.scale);
        r.roundRect(-p.screen.w / 2 - pad, -p.screen.h / 2 - pad, p.screen.w + pad * 2, p.screen.h + pad * 2, 18).fill({ color: palette.coin, alpha });
      }
    }
  }

  // ---------- input ----------

  private onTargetTap(id: string, e: FederatedPointerEvent): void {
    if (this.finishing || this.busy.has(id)) return;
    const result = this.deps.game.tap(id);
    if (result === 'ignored') {
      this.wrongTap(e.global);
      return;
    }
    // A finished part never blocks taps meant for parts underneath it.
    if (!this.deps.game.session || !remainingTargets(this.deps.game.session).includes(id)) {
      const display = this.targetDisplay(id);
      if (display) display.eventMode = 'none';
    }
    this.idle = 0;
    this.deps.particles.ripple(e.global.x, e.global.y, palette.uiPanel, 22);
    if (!this.deps.sound.muted) haptic(8);
    this.squash(0.035);
    const gen = this.gen;
    switch (id) {
      case 'screw-left':
      case 'screw-right':
        void this.screwOut(id, gen);
        break;
      case 'old-screen':
        void this.liftScreen(gen);
        break;
      case 'new-screen':
        void this.snapScreen(gen);
        break;
      case 'power-button':
        void this.powerOn(gen);
        break;
    }
    this.updateTexts();
  }

  /** Nothing bad happens: a soft ripple, a neutral tock, and the right spot pulses. */
  private wrongTap(at: PointData): void {
    if (this.finishing) return;
    this.deps.particles.ripple(at.x, at.y, palette.uiPanel, 26);
    this.deps.sound.play('tock');
    this.haloPop = 1;
    this.idle = Math.max(this.idle, HINT_STRONG_AFTER);
  }

  private squash(amount: number): void {
    const ph = this.phone;
    void this.deps.tweener.to({
      owner: this,
      duration: 240,
      ease: ease.outBack,
      update: (t) => {
        const k = amount * (1 - t);
        ph.scale.set(1 + k, 1 - k);
      },
    });
  }

  private targetDisplay(id: string): Container | null {
    const p = this.parts;
    if (!p) return null;
    if (id === 'screw-left' || id === 'screw-right') return p.screws[id];
    if (id === 'old-screen') return p.oldScreen;
    if (id === 'new-screen') return p.newScreen;
    if (id === 'power-button') return p.powerButton;
    return null;
  }

  private global(c: Container): PointData {
    return this.phone.toGlobal(c.position);
  }

  // ---------- step animations ----------

  private async screwOut(id: 'screw-left' | 'screw-right', gen: number): Promise<void> {
    const p = this.parts!;
    const screw = p.screws[id];
    const tw = this.deps.tweener;
    this.busy.add(id);
    const s = this.deps.sound;
    s.play('click');
    setTimeout(() => s.play('click'), 75);
    setTimeout(() => s.play('click'), 150);
    const r0 = screw.rotation;
    await tw.to({
      owner: this,
      duration: 260,
      ease: ease.outCubic,
      update: (t) => {
        screw.rotation = r0 + t * Math.PI * 3;
        screw.scale.set(1 + 0.3 * t);
      },
    });
    if (gen !== this.gen) return;
    s.play('pop');
    const at = this.global(screw);
    this.deps.particles.burst(at.x, at.y, { count: 6, colors: [palette.deviceBlueGray, palette.uiPanel], speed: 170, size: 3 });
    const x0 = screw.x;
    const y0 = screw.y;
    const dir = id === 'screw-left' ? -1 : 1;
    await tw.to({
      owner: this,
      duration: 380,
      ease: ease.linear,
      update: (t) => {
        screw.x = x0 + dir * p.width * 0.45 * t;
        screw.y = y0 - Math.sin(t * Math.PI * 0.8) * p.width * 0.5 + t * t * p.width * 0.3;
        screw.rotation += 0.3;
        screw.alpha = 1 - t * t;
      },
    });
    if (gen !== this.gen) return;
    screw.visible = false;
    this.busy.delete(id);
  }

  private async liftScreen(gen: number): Promise<void> {
    const p = this.parts!;
    const old = p.oldScreen;
    const tw = this.deps.tweener;
    this.busy.add('old-screen');
    this.busy.add('new-screen');
    this.deps.sound.play('pop');
    const at = this.global(old);
    this.deps.particles.burst(at.x, at.y, {
      count: 16,
      colors: [palette.deviceBlueGray, palette.sky, palette.uiPanel],
      speed: 420,
      size: 6,
      gravity: 900,
      shape: 'chip',
      life: 0.7,
    });
    const y0 = old.y;
    await tw.to({
      owner: this,
      duration: 150,
      ease: ease.outCubic,
      update: (t) => {
        old.y = y0 - p.height * 0.04 * t;
        old.scale.set(1 + 0.05 * t);
      },
    });
    if (gen !== this.gen) return;
    this.deps.sound.play('whoosh');
    const x1 = old.x;
    const y1 = old.y;
    await tw.to({
      owner: this,
      duration: 420,
      ease: ease.inCubic,
      update: (t) => {
        old.x = x1 - this.w * 0.9 * t;
        old.y = y1 - this.h * 0.25 * t;
        old.rotation = -0.9 * t;
        old.alpha = 1 - t;
      },
    });
    if (gen !== this.gen) return;
    old.visible = false;
    this.busy.delete('old-screen');

    // The replacement slides in from the right and waits on the mat.
    const ns = p.newScreen;
    const rest = this.restPose();
    ns.visible = true;
    ns.alpha = 1;
    ns.rotation = rest.rotation;
    ns.scale.set(rest.scale);
    ns.y = rest.y;
    const startX = rest.x + this.w;
    this.deps.sound.play('whoosh');
    await tw.to({ owner: this, duration: 480, ease: ease.outBack, update: (t) => (ns.x = lerp(startX, rest.x, t)) });
    if (gen !== this.gen) return;
    this.busy.delete('new-screen');
    this.idle = 0;
  }

  private async snapScreen(gen: number): Promise<void> {
    const p = this.parts!;
    const ns = p.newScreen;
    this.busy.add('new-screen');
    const from = { x: ns.x, y: ns.y, r: ns.rotation, s: ns.scale.x };
    const to = { x: p.screen.x + p.screen.w / 2, y: p.screen.y + p.screen.h / 2 };
    this.deps.sound.play('whoosh');
    await this.deps.tweener.to({
      owner: this,
      duration: 280,
      ease: ease.outBack,
      update: (t) => {
        ns.position.set(lerp(from.x, to.x, t), lerp(from.y, to.y, t));
        ns.rotation = lerp(from.r, 0, t);
        ns.scale.set(lerp(from.s, 1, t));
      },
    });
    if (gen !== this.gen) return;
    this.deps.sound.play('snap');
    if (!this.deps.sound.muted) haptic(18);
    this.peelTab(gen);
    this.squash(0.06);
    const s = p.screen;
    for (const [cx, cy] of [
      [s.x, s.y],
      [s.x + s.w, s.y],
      [s.x, s.y + s.h],
      [s.x + s.w, s.y + s.h],
    ] as const) {
      const at = this.phone.toGlobal({ x: cx, y: cy });
      this.deps.particles.burst(at.x, at.y, { count: 4, colors: [palette.screenMint, palette.uiPanel], speed: 150, size: 3, gravity: 200 });
    }
    this.busy.delete('new-screen');
  }

  /** The protective film's pull tab flicks away after the screen snaps in. */
  private peelTab(gen: number): void {
    const p = this.parts!;
    const tab = p.newScreenTab;
    const x0 = tab.x;
    const y0 = tab.y;
    void this.deps.tweener.to({
      owner: this,
      duration: 380,
      delay: 120,
      ease: ease.outCubic,
      update: (t) => {
        if (gen !== this.gen) return;
        tab.position.set(x0 + p.width * 0.5 * t, y0 - p.width * 0.4 * Math.sin(t * Math.PI * 0.7));
        tab.rotation = t * 2.4;
        tab.alpha = 1 - t;
      },
    });
  }

  private async powerOn(gen: number): Promise<void> {
    const p = this.parts!;
    const tw = this.deps.tweener;
    this.finishing = true;
    this.backButton.visible = false;
    this.deps.sound.play('click');
    const bx = p.powerButton.x;
    await tw.to({
      owner: this,
      duration: 160,
      ease: ease.linear,
      update: (t) => (p.powerButton.x = bx - Math.sin(t * Math.PI) * p.width * 0.025),
    });
    if (gen !== this.gen) return;
    // Screen flickers to life.
    for (const a of [0.55, 0.1, 0.85, 0.35, 1]) {
      p.glow.alpha = a;
      await tw.wait(70, this);
      if (gen !== this.gen) return;
    }
    this.deps.sound.play('chime');
    if (!this.deps.sound.muted) haptic(25);
    p.face.alpha = 1;
    p.face.scale.set(0);
    const center = this.global(p.glow);
    this.deps.particles.burst(center.x, center.y, {
      count: 20,
      colors: [palette.coin, palette.screenMint, palette.lilac, palette.uiPanel],
      speed: 480,
      size: 5,
      gravity: 500,
      life: 0.8,
    });
    this.squash(0.05);
    await tw.to({ owner: this, duration: 360, ease: ease.outBack, update: (t) => p.face.scale.set(t) });
    if (gen !== this.gen) return;
    await this.flyCoins(center, gen);
    if (gen !== this.gen) return;
    await tw.wait(260, this);
    if (gen !== this.gen) return;
    await this.close(true);
  }

  /** Coins burst out of the device, then arc to the HUD counter one after another. */
  private async flyCoins(from: PointData, gen: number): Promise<void> {
    const tw = this.deps.tweener;
    const total = this.deps.coins;
    const W = this.parts!.width;
    let landed = 0;
    const flights: Promise<void>[] = [];
    for (let i = 0; i < FLYING_COINS; i++) {
      const coin = makeCoin(W * 0.075);
      coin.position.set(from.x, from.y);
      this.fx.addChild(coin);
      const dx = (Math.random() - 0.5) * W * 1.6;
      const dy = -W * (0.35 + Math.random() * 0.35);
      const burst = tw.to({
        owner: this,
        duration: 320,
        ease: ease.outCubic,
        update: (t) => coin.position.set(from.x + dx * t, from.y + dy * t),
      });
      flights.push(
        burst
          .then(() => tw.wait(i * 85, this))
          .then(() => {
            if (gen !== this.gen) return;
            const sx = coin.x;
            const sy = coin.y;
            const target = total.coinTarget();
            const cx = lerp(sx, target.x, 0.3);
            const cy = Math.min(sy, target.y) - 80;
            return tw.to({
              owner: this,
              duration: 520,
              ease: ease.inCubic,
              update: (t) => {
                const u = 1 - t;
                coin.x = u * u * sx + 2 * u * t * cx + t * t * target.x;
                coin.y = u * u * sy + 2 * u * t * cy + t * t * target.y;
                coin.scale.set(lerp(1, 0.55, t));
              },
            });
          })
          .then(() => {
            coin.destroy();
            if (gen !== this.gen) return;
            total.releaseShare(FLYING_COINS - landed);
            landed++;
            this.deps.sound.play('coin');
            total.bump();
          }),
      );
    }
    await Promise.all(flights);
  }

  /** Leave the close-up. `completed` = repair finished (customer leaves happy). */
  private async close(completed: boolean): Promise<void> {
    const gen = ++this.gen;
    this.finishing = true;
    await this.deps.tweener.to({ owner: this, duration: 220, ease: ease.inCubic, update: (t) => (this.root.alpha = 1 - t) });
    if (gen !== this.gen) return;
    this.root.visible = false;
    this.root.alpha = 1;
    this.busy.clear();
    for (const c of this.fx.removeChildren()) c.destroy();
    if (completed) this.deps.game.finishRepair();
    else this.deps.game.cancelRepair();
    this.deps.coins.releaseAll();
    this.finishing = false;
    this.deps.onClosed();
  }

  private cancel(): void {
    if (this.finishing || !this.root.visible) return;
    this.deps.tweener.cancelAll(this);
    this.deps.sound.play('pop');
    void this.close(false);
  }
}
