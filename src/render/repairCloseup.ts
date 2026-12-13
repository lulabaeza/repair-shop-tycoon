/**
 * Full-screen repair close-up: the signature mechanic. Tap each step on a big chunky device;
 * every tap gets motion, sound and a small particle pop. Wrong taps only make the hint pulse.
 *
 * Generic over devices: art comes from deviceArt.ts, and each step animates by its kind
 * (unscrew, remove, place, set-aside, put-back, swap, clean, apply, power) from data/devices.ts.
 * Reads the repair session from Game and calls game.tap(); the game pays out, this only
 * celebrates (coins fly to the HUD counter, which releases the held amount as they land).
 */
import { Container, FederatedPointerEvent, Graphics, Text, type PointData } from 'pixi.js';
import { haptic, type SoundManager } from '../audio/sound';
import type { Game } from '../core/game';
import { currentStep, remainingTargets, type RepairStep } from '../core/repair';
import { DEVICE_CONTENT, REPAIR_STEPS, type StepKind } from '../data/devices';
import { buildDeviceArt, type DeviceArt, type Pose } from './deviceArt';
import { palette } from './palette';
import type { Particles } from './particles';
import { rarePart } from '../core/workshop';
import { PART_CONTENT } from '../data/workshop';
import { makeCoin, makePartIcon } from './shapes';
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

function kindOf(step: RepairStep | null): StepKind | null {
  return step ? (REPAIR_STEPS[step.id]?.kind ?? null) : null;
}

export class RepairCloseup {
  readonly root = new Container();
  private readonly bg = new Graphics();
  /** Positioned at the device centre; squash/stretch lives here. */
  private readonly device = new Container();
  /** Holds the art, scaled to fit the screen. */
  private readonly art = new Container();
  private readonly fx = new Container();
  private readonly stepLabel: Text;
  private readonly hintText: Text;
  private readonly quote = new Container();
  private readonly backButton = new Container();

  private def: DeviceArt | null = null;
  private readonly homes = new Map<Container, Pose>();
  private readonly idsByDisplay = new Map<Container, string[]>();
  private readonly halos = new Map<Container, Graphics>();
  private readonly busy = new Set<Container>();

  private w = 1;
  private h = 1;
  private artScale = 1;
  private gen = 0;
  private time = 0;
  private idle = 0;
  private haloPop = 0;
  private finishing = false;
  private line = '';
  /** Parts this repair dropped (set when the last step is tapped, shown at power-on). */
  private found: string[] = [];

  constructor(private readonly deps: CloseupDeps) {
    this.root.visible = false;
    deps.game.on((e) => {
      if (e.type === 'salvaged' && e.source === 'hand') this.found = e.finds.map((f) => f.part);
    });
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
    this.device.addChild(this.art);
    this.root.addChild(this.bg, this.device, this.quote, this.stepLabel, this.hintText, this.backButton, this.fx);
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
    this.found = [];
    this.root.visible = true;
    this.build();
    const gen = ++this.gen;
    this.root.alpha = 0;
    this.device.scale.set(0.6);
    this.deps.sound.play('pop');
    void this.deps.tweener.to({ owner: this, duration: 180, update: (t) => (this.root.alpha = t) });
    void this.deps.tweener.to({
      owner: this,
      duration: 420,
      ease: ease.outBack,
      update: (t) => {
        if (gen === this.gen) this.device.scale.set(lerp(0.6, 1, t));
      },
    });
  }

  resize(w: number, h: number): void {
    this.w = w;
    this.h = h;
    if (!this.root.visible || this.finishing) return;
    this.deps.tweener.cancelAll(this);
    this.gen++;
    this.root.alpha = 1;
    this.build();
  }

  // ---------- building ----------

  /** (Re)build the scene to match the current session progress. */
  private build(): void {
    const session = this.deps.game.session;
    if (!session) return;
    const { w, h } = this;
    const safe = this.deps.safeArea();

    for (const c of this.art.removeChildren()) c.destroy({ children: true });
    this.homes.clear();
    this.idsByDisplay.clear();
    this.halos.clear();
    this.busy.clear();

    const def = buildDeviceArt(session.deviceId);
    this.def = def;
    this.artScale = Math.min((w * 0.78) / def.width, (h * 0.44) / def.height, 1.6);
    this.art.scale.set(this.artScale);
    this.device.position.set(w / 2, h * 0.45);
    this.device.scale.set(1);

    this.bg.clear();
    this.bg.rect(0, 0, w, h).fill(palette.wood);
    const matW = Math.min(w - 24, def.width * this.artScale + 60);
    const matH = def.height * this.artScale + 60;
    this.bg.roundRect((w - matW) / 2, h * 0.45 - matH / 2, matW, matH, 24).fill(palette.mint);

    for (const layer of def.layers) {
      this.art.addChild(layer);
      this.homes.set(layer, { x: layer.x, y: layer.y, rotation: layer.rotation, scale: layer.scale.x });
    }
    for (const [id, t] of Object.entries(def.targets)) {
      const ids = this.idsByDisplay.get(t.display);
      if (ids) {
        ids.push(id);
        continue;
      }
      this.idsByDisplay.set(t.display, [id]);
      const halo = new Graphics();
      this.art.addChildAt(halo, this.art.getChildIndex(t.display));
      this.halos.set(t.display, halo);
      t.display.eventMode = 'static';
      t.display.cursor = 'pointer';
      t.display.on('pointerdown', (e: FederatedPointerEvent) => this.onDisplayTap(t.display, e));
    }
    this.art.addChild(def.glow, def.face);

    // Parts for 'place' steps wait off-stage until their step begins.
    for (const step of session.steps) {
      if (kindOf(step) === 'place') for (const id of step.targets) this.displayOf(id).visible = false;
    }
    // Fast-forward to the session's progress (after a resize the repair continues where it was).
    for (let i = 0; i < session.stepIndex; i++) this.applyInstant(session.steps[i]!);
    const cur = currentStep(session);
    if (cur) {
      if (kindOf(cur) === 'place') for (const id of cur.targets) this.setPose(this.displayOf(id), def.aside, true);
      if (kindOf(cur) === 'unscrew') for (const id of session.tapped) this.displayOf(id).visible = false;
    }

    this.stepLabel.position.set(w / 2, safe.top + 72);
    this.hintText.style.wordWrap = true;
    this.hintText.style.wordWrapWidth = w - 40;
    this.hintText.position.set(w / 2, safe.top + 92);
    this.buildQuote(safe.bottom);
    this.quote.visible = session.stepIndex === 0 && session.tapped.length === 0;
    this.quote.alpha = 1;
    this.buildBackButton(safe.bottom);
    this.updateTexts();
  }

  private displayOf(id: string): Container {
    const t = this.def?.targets[id];
    if (!t) throw new Error(`Close-up art has no target "${id}"`);
    return t.display;
  }

  private setPose(c: Container, p: Pose, visible?: boolean): void {
    c.position.set(p.x, p.y);
    c.rotation = p.rotation;
    c.scale.set(p.scale);
    c.alpha = 1;
    if (visible !== undefined) c.visible = visible;
  }

  /** Put a finished step's parts in their end state without animation. */
  private applyInstant(step: RepairStep): void {
    const def = this.def!;
    const displays = [...new Set(step.targets.map((id) => this.displayOf(id)))];
    switch (kindOf(step)) {
      case 'unscrew':
      case 'remove':
        for (const d of displays) d.visible = false;
        break;
      case 'place':
        for (const d of displays) {
          this.setPose(d, this.homes.get(d)!, true);
          const tab = d.getChildByLabel('tab');
          if (tab) tab.visible = false;
        }
        break;
      case 'set-aside':
        for (const d of displays) this.setPose(d, def.aside);
        break;
      case 'put-back':
      case 'swap':
        for (const d of displays) this.setPose(d, this.homes.get(d)!);
        break;
      case 'clean':
        for (const d of displays) {
          const dust = d.getChildByLabel('dust');
          if (dust) dust.visible = false;
        }
        break;
      case 'apply':
        for (const d of displays) this.addPaste(d, false);
        break;
      case 'power':
        def.glow.alpha = 1;
        def.face.alpha = 1;
        break;
    }
  }

  private buildQuote(safeBottom: number): void {
    for (const c of this.quote.removeChildren()) c.destroy({ children: true });
    if (!this.line || !this.def) return;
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
    const box = new Graphics().roundRect(-bw / 2, 0, bw, bh, 14).fill({ color: palette.uiPanel, alpha: 0.94 });
    text.position.set(0, padY);
    this.quote.addChild(box, text);
    const deviceBottom = this.h * 0.45 + (this.def.height * this.artScale) / 2;
    const backTop = this.h - safeBottom - 24 - 44;
    this.quote.position.set(this.w / 2, Math.min(deviceBottom + 18, backTop - bh - 12));
  }

  private hideQuote(): void {
    if (!this.quote.visible) return;
    const q = this.quote;
    void this.deps.tweener
      .to({ owner: this, duration: 250, update: (t) => (q.alpha = 1 - t) })
      .then(() => {
        q.visible = false;
      });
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
    this.backButton.visible = !this.finishing;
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
    for (const g of this.halos.values()) g.clear();
    const session = this.deps.game.session;
    const def = this.def;
    if (!session || !def || this.finishing) return;
    const wave = Math.sin(this.time * 4);
    const strong = this.idle > HINT_STRONG_AFTER;
    const alpha = Math.min(0.9, (strong ? 0.55 : 0.3) + 0.12 * wave + this.haloPop * 0.35);
    const grow = 1 + 0.06 * wave + this.haloPop * 0.25;
    for (const id of remainingTargets(session)) {
      const t = def.targets[id];
      if (!t || !t.display.visible || this.busy.has(t.display)) continue;
      const g = this.halos.get(t.display);
      if (!g) continue;
      g.position.copyFrom(t.display.position);
      g.rotation = t.display.rotation;
      g.scale.copyFrom(t.display.scale);
      const shape = t.halo;
      if (shape.kind === 'circle') {
        g.circle(shape.dx ?? 0, shape.dy ?? 0, shape.r * grow).fill({ color: palette.coin, alpha });
      } else {
        const hw = (shape.w / 2) * grow;
        const hh = (shape.h / 2) * grow;
        g.roundRect(-hw, -hh, hw * 2, hh * 2, shape.r ?? 18).fill({ color: palette.coin, alpha });
      }
    }
  }

  // ---------- input ----------

  private onDisplayTap(display: Container, e: FederatedPointerEvent): void {
    const session = this.deps.game.session;
    if (this.finishing || !session || this.busy.has(display)) return;
    const ids = this.idsByDisplay.get(display) ?? [];
    const remaining = remainingTargets(session);
    const id = ids.find((x) => remaining.includes(x)) ?? ids[0]!;
    const step = currentStep(session);
    const result = this.deps.game.tap(id);
    if (result === 'ignored') {
      this.wrongTap(e.global);
      return;
    }
    this.idle = 0;
    this.hideQuote();
    this.deps.particles.ripple(e.global.x, e.global.y, palette.uiPanel, 22);
    if (!this.deps.sound.muted) haptic(8);
    this.squash(0.035);
    const gen = this.gen;
    void this.animateStep(kindOf(step), display, gen).then(() => {
      if (gen !== this.gen || result !== 'step-done') return;
      const s = this.deps.game.session;
      const next = s ? currentStep(s) : null;
      if (next) void this.enterStep(next, gen);
    });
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
    const d = this.device;
    void this.deps.tweener.to({
      owner: this,
      duration: 240,
      ease: ease.outBack,
      update: (t) => {
        const k = amount * (1 - t);
        d.scale.set(1 + k, 1 - k);
      },
    });
  }

  private globalOf(c: Container): PointData {
    return this.art.toGlobal(c.position);
  }

  private sparkle(c: Container, colors: number[] = [palette.screenMint, palette.uiPanel]): void {
    const p = this.globalOf(c);
    const r = Math.max(20, (c.width * this.artScale) / 2);
    for (const [dx, dy] of [
      [-r, -r],
      [r, -r],
      [-r, r],
      [r, r],
    ] as const) {
      this.deps.particles.burst(p.x + dx * 0.8, p.y + dy * 0.6, { count: 3, colors, speed: 140, size: 3, gravity: 200 });
    }
  }

  // ---------- step animations ----------

  private async animateStep(kind: StepKind | null, d: Container, gen: number): Promise<void> {
    this.busy.add(d);
    try {
      switch (kind) {
        case 'unscrew':
          return await this.unscrew(d, gen);
        case 'remove':
          return await this.remove(d, gen);
        case 'place':
          return await this.toHome(d, gen, true);
        case 'set-aside':
          return await this.setAside(d, gen);
        case 'put-back':
          return await this.toHome(d, gen, false);
        case 'swap':
          return await this.swap(d, gen);
        case 'clean':
          return await this.clean(d, gen);
        case 'apply':
          return await this.apply(d, gen);
        case 'power':
          return await this.powerOn(d, gen);
        default:
          return await this.remove(d, gen);
      }
    } finally {
      if (gen === this.gen) this.busy.delete(d);
    }
  }

  /** A new step begins: 'place' parts slide in from the right and wait beside the device. */
  private async enterStep(step: RepairStep, gen: number): Promise<void> {
    if (kindOf(step) !== 'place' || !this.def) return;
    const aside = this.def.aside;
    const displays = step.targets.map((id) => this.displayOf(id));
    const startX = aside.x + this.w / this.artScale;
    this.deps.sound.play('whoosh');
    await Promise.all(
      displays.map(async (d) => {
        this.busy.add(d);
        this.setPose(d, aside, true);
        d.x = startX;
        await this.deps.tweener.to({ owner: this, duration: 480, ease: ease.outBack, update: (t) => (d.x = lerp(startX, aside.x, t)) });
        if (gen === this.gen) this.busy.delete(d);
      }),
    );
    this.idle = 0;
  }

  private async unscrew(d: Container, gen: number): Promise<void> {
    const tw = this.deps.tweener;
    const s = this.deps.sound;
    s.play('click');
    setTimeout(() => s.play('click'), 75);
    setTimeout(() => s.play('click'), 150);
    const r0 = d.rotation;
    await tw.to({
      owner: this,
      duration: 260,
      ease: ease.outCubic,
      update: (t) => {
        d.rotation = r0 + t * Math.PI * 3;
        d.scale.set(1 + 0.3 * t);
      },
    });
    if (gen !== this.gen) return;
    s.play('pop');
    const at = this.globalOf(d);
    this.deps.particles.burst(at.x, at.y, { count: 6, colors: [palette.deviceBlueGray, palette.uiPanel], speed: 170, size: 3 });
    const x0 = d.x;
    const y0 = d.y;
    const dir = d.x < 0 ? -1 : 1;
    const span = this.def!.width;
    await tw.to({
      owner: this,
      duration: 380,
      ease: ease.linear,
      update: (t) => {
        d.x = x0 + dir * span * 0.35 * t;
        d.y = y0 - Math.sin(t * Math.PI * 0.8) * span * 0.4 + t * t * span * 0.25;
        d.rotation += 0.3;
        d.alpha = 1 - t * t;
      },
    });
    if (gen !== this.gen) return;
    d.visible = false;
  }

  private async lift(d: Container, gen: number): Promise<boolean> {
    const y0 = d.y;
    const s0 = d.scale.x;
    await this.deps.tweener.to({
      owner: this,
      duration: 150,
      ease: ease.outCubic,
      update: (t) => {
        d.y = y0 - this.def!.height * 0.04 * t;
        d.scale.set(s0 * (1 + 0.05 * t));
      },
    });
    return gen === this.gen;
  }

  private async remove(d: Container, gen: number): Promise<void> {
    this.deps.sound.play('pop');
    const at = this.globalOf(d);
    this.deps.particles.burst(at.x, at.y, {
      count: 16,
      colors: [palette.deviceBlueGray, palette.sky, palette.uiPanel],
      speed: 420,
      size: 6,
      gravity: 900,
      shape: 'chip',
      life: 0.7,
    });
    if (!(await this.lift(d, gen))) return;
    this.deps.sound.play('whoosh');
    const x1 = d.x;
    const y1 = d.y;
    const off = this.w / this.artScale;
    await this.deps.tweener.to({
      owner: this,
      duration: 420,
      ease: ease.inCubic,
      update: (t) => {
        d.x = x1 - off * t;
        d.y = y1 - off * 0.3 * t;
        d.rotation = -0.9 * t;
        d.alpha = 1 - t;
      },
    });
    if (gen !== this.gen) return;
    d.visible = false;
  }

  private async setAside(d: Container, gen: number): Promise<void> {
    this.deps.sound.play('pop');
    if (!(await this.lift(d, gen))) return;
    this.deps.sound.play('whoosh');
    const from: Pose = { x: d.x, y: d.y, rotation: d.rotation, scale: d.scale.x };
    const to = this.def!.aside;
    await this.deps.tweener.to({
      owner: this,
      duration: 440,
      ease: ease.outBack,
      update: (t) => {
        d.position.set(lerp(from.x, to.x, t), lerp(from.y, to.y, t));
        d.rotation = lerp(from.rotation, to.rotation, t);
        d.scale.set(lerp(from.scale, to.scale, t));
      },
    });
  }

  /** Snap a part to its home pose: used by 'place' (new part) and 'put-back'. */
  private async toHome(d: Container, gen: number, peel: boolean): Promise<void> {
    const from: Pose = { x: d.x, y: d.y, rotation: d.rotation, scale: d.scale.x };
    const to = this.homes.get(d)!;
    this.deps.sound.play('whoosh');
    await this.deps.tweener.to({
      owner: this,
      duration: 280,
      ease: ease.outBack,
      update: (t) => {
        d.position.set(lerp(from.x, to.x, t), lerp(from.y, to.y, t));
        d.rotation = lerp(from.rotation, to.rotation, t);
        d.scale.set(lerp(from.scale, to.scale, t));
      },
    });
    if (gen !== this.gen) return;
    this.snapFeedback(d);
    if (peel) this.peelTab(d, gen);
  }

  private snapFeedback(d: Container): void {
    this.deps.sound.play('snap');
    if (!this.deps.sound.muted) haptic(18);
    this.squash(0.06);
    this.sparkle(d);
  }

  /** The protective film's pull tab flicks away after a new part snaps in. */
  private peelTab(d: Container, gen: number): void {
    const tab = d.getChildByLabel('tab');
    if (!tab) return;
    const x0 = tab.x;
    const y0 = tab.y;
    const span = this.def!.width;
    void this.deps.tweener.to({
      owner: this,
      duration: 380,
      delay: 120,
      ease: ease.outCubic,
      update: (t) => {
        if (gen !== this.gen) return;
        tab.position.set(x0 + span * 0.5 * t, y0 - span * 0.4 * Math.sin(t * Math.PI * 0.7));
        tab.rotation = t * 2.4;
        tab.alpha = 1 - t;
      },
    });
  }

  private async swap(d: Container, gen: number): Promise<void> {
    const tw = this.deps.tweener;
    const home = this.homes.get(d)!;
    this.deps.sound.play('pop');
    const at = this.globalOf(d);
    this.deps.particles.burst(at.x, at.y, { count: 8, colors: [palette.deviceBlueGray, palette.uiPanel], speed: 220, size: 4 });
    const span = this.def!.width;
    await tw.to({
      owner: this,
      duration: 260,
      ease: ease.inCubic,
      update: (t) => {
        d.position.set(home.x - span * 0.6 * t, home.y - span * 0.5 * t);
        d.rotation = -0.8 * t;
        d.alpha = 1 - t;
      },
    });
    if (gen !== this.gen) return;
    // The fresh part flies in from the right.
    const startX = home.x + this.w / this.artScale;
    d.alpha = 1;
    d.rotation = 0.3;
    this.deps.sound.play('whoosh');
    await tw.to({
      owner: this,
      duration: 380,
      ease: ease.outBack,
      update: (t) => {
        d.position.set(lerp(startX, home.x, t), home.y);
        d.rotation = lerp(0.3, home.rotation, t);
      },
    });
    if (gen !== this.gen) return;
    this.snapFeedback(d);
  }

  private async clean(d: Container, gen: number): Promise<void> {
    this.deps.sound.play('whoosh');
    const dust = d.getChildByLabel('dust');
    if (dust) dust.visible = false;
    const at = this.globalOf(d);
    this.deps.particles.burst(at.x, at.y, {
      count: 18,
      colors: [palette.floor, palette.uiPanel, palette.woodDark],
      speed: 260,
      size: 5,
      gravity: -120,
      life: 0.9,
    });
    const r0 = d.rotation;
    await this.deps.tweener.to({ owner: this, duration: 800, ease: ease.outCubic, update: (t) => (d.rotation = r0 + t * Math.PI * 8) });
    if (gen !== this.gen) return;
    this.deps.sound.play('snap');
  }

  private addPaste(d: Container, animate: boolean): Graphics {
    const r = Math.max(8, Math.min(d.width, d.height) * 0.18);
    const blob = new Graphics();
    blob.circle(0, 0, r).fill(palette.uiPanel);
    blob.circle(-r * 0.35, -r * 0.35, r * 0.35).fill({ color: palette.floor, alpha: 0.8 });
    blob.label = 'paste';
    d.addChild(blob);
    if (animate) blob.scale.set(0);
    return blob;
  }

  private async apply(d: Container, gen: number): Promise<void> {
    this.deps.sound.play('pop');
    const blob = this.addPaste(d, true);
    await this.deps.tweener.to({
      owner: this,
      duration: 320,
      ease: ease.outBack,
      update: (t) => blob.scale.set(t * (1.15 - 0.15 * t), t),
    });
    if (gen !== this.gen) return;
    this.squash(0.04);
  }

  private async powerOn(button: Container, gen: number): Promise<void> {
    const def = this.def!;
    const tw = this.deps.tweener;
    this.finishing = true;
    this.backButton.visible = false;
    this.deps.sound.play('click');
    const s0 = button.scale.x;
    await tw.to({
      owner: this,
      duration: 160,
      ease: ease.linear,
      update: (t) => button.scale.set(s0 * (1 - Math.sin(t * Math.PI) * 0.2)),
    });
    if (gen !== this.gen) return;
    // Flickers to life.
    for (const a of [0.55, 0.1, 0.85, 0.35, 1]) {
      def.glow.alpha = a;
      await tw.wait(70, this);
      if (gen !== this.gen) return;
    }
    this.deps.sound.play('chime');
    if (!this.deps.sound.muted) haptic(25);
    def.face.alpha = 1;
    def.face.scale.set(0);
    const center = this.art.toGlobal(def.face.position);
    this.deps.particles.burst(center.x, center.y, {
      count: 20,
      colors: [palette.coin, palette.screenMint, palette.lilac, palette.uiPanel],
      speed: 480,
      size: 5,
      gravity: 500,
      life: 0.8,
    });
    this.squash(0.05);
    await tw.to({ owner: this, duration: 360, ease: ease.outBack, update: (t) => def.face.scale.set(t) });
    if (gen !== this.gen) return;
    this.updateTexts();
    await Promise.all([this.flyCoins(center, gen), this.showFound(center, gen)]);
    if (gen !== this.gen) return;
    await tw.wait(260, this);
    if (gen !== this.gen) return;
    await this.close(true);
  }

  /** Coins burst out of the device, then arc to the HUD counter one after another. */
  private async flyCoins(from: PointData, gen: number): Promise<void> {
    const tw = this.deps.tweener;
    const sink = this.deps.coins;
    const r = Math.max(12, Math.min(22, this.w * 0.04));
    let landed = 0;
    const flights: Promise<void>[] = [];
    for (let i = 0; i < FLYING_COINS; i++) {
      const coin = makeCoin(r);
      coin.position.set(from.x, from.y);
      this.fx.addChild(coin);
      const dx = (Math.random() - 0.5) * this.w * 0.6;
      const dy = -this.h * (0.06 + Math.random() * 0.08);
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
            const target = sink.coinTarget();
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
            sink.releaseShare(FLYING_COINS - landed);
            landed++;
            this.deps.sound.play('coin');
            sink.bump();
          }),
      );
    }
    await Promise.all(flights);
  }

  /** Salvaged parts hop out of the device and hang above it with a "Found …!" label. */
  private async showFound(from: PointData, gen: number): Promise<void> {
    const parts = this.found;
    this.found = [];
    if (parts.length === 0) return;
    const tw = this.deps.tweener;
    await tw.wait(250, this);
    if (gen !== this.gen) return;
    const size = Math.max(34, Math.min(56, this.w * 0.11));
    const gap = size * 1.5;
    const y = Math.max(this.h * 0.2, from.y - this.h * 0.24);
    const names = parts.map((p) => PART_CONTENT[p]?.singular ?? p);
    const label = new Text({
      text: `Found ${names.map((n) => (/^[aeiou]/i.test(n) ? `an ${n}` : `a ${n}`)).join(' and ')}!`,
      style: { fontFamily: 'Nunito', fontWeight: '800', fontSize: 20, fill: palette.uiText, stroke: { color: palette.uiPanel, width: 5 } },
    });
    label.anchor.set(0.5, 0);
    label.position.set(this.w / 2, y + size * 0.75);
    label.alpha = 0;
    this.fx.addChild(label);
    this.deps.sound.play('snap');
    const hops = parts.map((part, i) => {
      const content = PART_CONTENT[part];
      const icon = makePartIcon(content?.shape ?? 'chip', parseInt((content?.color ?? '#F2C14E').slice(1), 16), size);
      icon.position.set(from.x, from.y);
      this.fx.addChild(icon);
      const tx = this.w / 2 + (i - (parts.length - 1) / 2) * gap;
      if (part === rarePart()) {
        this.deps.particles.burst(tx, y, { count: 16, colors: [palette.coin, palette.uiPanel], speed: 260, size: 4, gravity: 200, shape: 'chip' });
      }
      return tw.to({
        owner: this,
        duration: 520,
        ease: ease.outBack,
        update: (t) => {
          if (icon.destroyed) return;
          icon.position.set(lerp(from.x, tx, t), lerp(from.y, y, t) - Math.sin(t * Math.PI) * size);
          icon.rotation = (1 - t) * 2.5;
          label.alpha = t;
        },
      });
    });
    await Promise.all(hops);
    if (gen !== this.gen) return;
    await tw.wait(700, this);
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

  /** Android back button: same as "Back to shop" (ignored while the repair is wrapping up). */
  goBack(): void {
    this.cancel();
  }

  private cancel(): void {
    if (this.finishing || !this.root.visible) return;
    this.deps.tweener.cancelAll(this);
    this.deps.sound.play('pop');
    void this.close(false);
  }
}
