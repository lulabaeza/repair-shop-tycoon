/**
 * The shop scene (top part of the screen):
 * - back: a repair counter with one station per device. Hired technicians work there; a
 *   progress bar shows each repair cycle and "+coins" pop when it completes. Tapping a
 *   station gives that bench a 2x boost for a moment.
 * - front: the kitchen table where customers bring broken devices for hand repairs.
 * Reads game state; never owns it.
 */
import { Container, Graphics, Rectangle, Text } from 'pixi.js';
import { haptic, type SoundManager } from '../audio/sound';
import { economy } from '../core/config';
import { deviceIncomePerSecond, technicianCycleSeconds } from '../core/economy';
import { formatNumber } from '../core/format';
import type { Game } from '../core/game';
import { palette } from './palette';
import type { Particles } from './particles';
import {
  makeBubble,
  makeCounter,
  makeCustomer,
  makeFloor,
  makeKitchenTable,
  makeLamp,
  makeManagerPortrait,
  makeMiniDevice,
  makePlant,
  makeShelf,
  makeTechnician,
  makeWindow,
} from './shapes';
import { ease, lerp, type Tweener } from './tween';

export interface ShopDeps {
  game: Game;
  tweener: Tweener;
  particles: Particles;
  sound: SoundManager;
  /** Player tapped the kitchen table while a customer waits. */
  onBenchTap: () => void;
}

const CUSTOMER_COLORS = [palette.lilac, palette.mint, palette.terracotta, palette.deviceBlueGray];
const TECH_COLORS = [palette.mint, palette.terracotta, palette.lilac, palette.deviceBlueGray, palette.plant];
const WALK_IN_MS = 1100;
const WALK_OUT_MS = 1200;
/** Below this cycle time the bar just glows full instead of flickering. */
const FAST_CYCLE_SECONDS = 0.35;
/** "+coins" pops at most this often per station, carrying everything earned since the last one. */
const MIN_POP_SECONDS = 0.8;

interface Geometry {
  w: number;
  h: number;
  u: number;
  floorY: number;
  tableX: number;
  tableW: number;
  tableTopY: number;
  standX: number;
  customerSize: number;
}

type StationMode = 'locked' | 'empty' | 'working';

interface Station {
  deviceId: string;
  root: Container;
  x: number;
  width: number;
  techLayer: Container;
  deviceLayer: Container;
  tech: Container | null;
  bar: Graphics;
  badge: Text;
  mode: StationMode | null;
  progress: number;
  earned: number;
  sincePop: number;
  counterTop: number;
  feetY: number;
  techSize: number;
  barY: number;
}

export class ShopScene {
  readonly root = new Container();
  private readonly staticLayer = new Container();
  private readonly techLayer = new Container();
  private readonly counterLayer = new Container();
  private readonly stationLayer = new Container();
  private readonly dynamicLayer = new Container();
  private readonly popLayer = new Container();
  private readonly portraitLayer = new Container();
  private readonly portraits = new Map<string, Container>();
  private portraitSize = 40;
  private portraitY = 0;
  private readonly bench = new Container();
  private geo: Geometry | null = null;
  private stations: Station[] = [];

  private customer: Container | null = null;
  private customerDevice = 'smartphone';
  private customerArrived = false;
  private customerCount = 0;
  private tableDevice: Container | null = null;
  private bubble: Container | null = null;
  private bubbleBaseY = 0;
  private lastServed = 0;
  private time = 0;

  constructor(private readonly deps: ShopDeps) {
    this.root.addChild(
      this.staticLayer,
      this.portraitLayer,
      this.techLayer,
      this.counterLayer,
      this.stationLayer,
      this.bench,
      this.dynamicLayer,
      this.popLayer,
    );
    this.bench.eventMode = 'static';
    this.bench.on('pointerdown', () => {
      if (this.canTapBench()) this.deps.onBenchTap();
    });
  }

  private canTapBench(): boolean {
    return this.deps.game.flow.phase === 'waiting' && this.customerArrived && this.root.visible;
  }

  /** Lay out for a region of w × h pixels (the top part of the screen). */
  layout(w: number, h: number): void {
    this.portraits.clear();
    for (const layer of [this.staticLayer, this.portraitLayer, this.techLayer, this.counterLayer, this.stationLayer, this.popLayer]) {
      for (const child of layer.removeChildren()) child.destroy({ children: true });
    }
    this.resetDynamic();
    const u = Math.min(w, h * 0.9);

    // Wall, window and shelf.
    this.staticLayer.addChild(new Graphics().rect(0, 0, w, h).fill(palette.wall));
    const win = makeWindow(Math.min(u * 0.34, w * 0.3), h * 0.15);
    win.position.set(w * 0.5, h * 0.215);
    this.staticLayer.addChild(win);
    const shelf = makeShelf(u * 0.2);
    shelf.position.set(w * 0.84, h * 0.255);
    this.staticLayer.addChild(shelf);

    // Manager portraits hang left of the window.
    this.portraitSize = Math.min(w * 0.11, h * 0.11);
    this.portraitY = h * 0.22;
    this.syncPortraits(false);

    // Back counter with one station per device.
    const counterTop = Math.round(h * 0.5);
    const counterH = Math.round(h * 0.13);
    this.staticLayer.addChild(makeFloor(w, counterTop + counterH, h));
    const counter = makeCounter(w + 8, counterH);
    counter.position.set(-4, counterTop);
    this.counterLayer.addChild(counter);
    this.buildStations(w, h, counterTop, counterH);

    // Kitchen table in front, with a customer spot beside it.
    const plant = makePlant(u * 0.15);
    plant.position.set(w * 0.93, h * 0.98);
    this.staticLayer.addChild(plant);
    const tableW = Math.min(u * 0.46, w * 0.46);
    const table = makeKitchenTable(tableW, h * 0.17);
    const tableX = w * 0.6;
    const floorY = h * 0.975;
    table.position.set(tableX, floorY);
    this.staticLayer.addChild(table);
    const tableTopY = floorY + table.topY;
    const lamp = makeLamp(u * 0.1);
    lamp.position.set(tableX + tableW * 0.3, tableTopY);
    this.staticLayer.addChild(lamp);

    const customerSize = Math.min(u * 0.36, h * 0.34);
    this.geo = {
      w,
      h,
      u,
      floorY: floorY - h * 0.01,
      tableX,
      tableW,
      tableTopY,
      customerSize,
      standX: Math.max(customerSize * 0.3, tableX - tableW / 2 - u * 0.1),
    };
    this.bench.hitArea = new Rectangle(
      tableX - tableW / 2 - u * 0.04,
      tableTopY - u * 0.2,
      tableW + u * 0.08,
      floorY - tableTopY + u * 0.2,
    );

    // Restore whoever is at the table after a resize.
    const flow = this.deps.game.flow;
    this.lastServed = flow.served;
    if (flow.phase === 'waiting' || flow.phase === 'repairing') {
      this.customerDevice = flow.deviceId ?? this.customerDevice;
      this.customer = this.createCustomer();
      this.customer.position.set(this.geo.standX, this.geo.floorY);
      this.customerArrived = true;
    }
  }

  // ---------- technician stations ----------

  private buildStations(w: number, h: number, counterTop: number, counterH: number): void {
    const sw = w / economy.devices.length;
    const techSize = Math.min(sw * 0.95, h * 0.27);
    const feetY = counterTop + techSize * 0.3;
    const top = feetY - techSize * 1.3;
    this.stations = economy.devices.map((d, i) => {
      const x = sw * (i + 0.5);
      const root = new Container();
      root.position.set(x, 0);
      root.eventMode = 'static';
      root.hitArea = new Rectangle(-sw / 2, top, sw, counterTop + counterH - top);
      const techLayer = new Container();
      techLayer.position.set(x, 0);
      this.techLayer.addChild(techLayer);
      const deviceLayer = new Container();
      const bar = new Graphics();
      const badge = new Text({
        text: '',
        style: { fontFamily: 'Nunito', fontWeight: '800', fontSize: Math.round(Math.max(12, sw * 0.17)), fill: palette.uiPanel },
      });
      badge.anchor.set(0.5, 0.5);
      badge.position.set(0, counterTop + counterH * 0.6);
      root.addChild(deviceLayer, bar, badge);
      this.stationLayer.addChild(root);
      const st: Station = {
        deviceId: d.id,
        root,
        x,
        width: sw,
        techLayer,
        deviceLayer,
        tech: null,
        bar,
        badge,
        mode: null,
        progress: 0,
        earned: 0,
        sincePop: 0,
        counterTop,
        feetY,
        techSize,
        barY: feetY - techSize * 1.17,
      };
      root.on('pointerdown', () => this.onStationTap(st));
      return st;
    });
    this.syncStations(false);
  }

  /** Make every station match the state; animate changes (a new hire, a new unlock). */
  private syncStations(animate: boolean): void {
    const state = this.deps.game.state;
    for (const st of this.stations) {
      const ds = state.devices[st.deviceId];
      const mode: StationMode = !ds?.unlocked ? 'locked' : ds.technicians > 0 ? 'working' : 'empty';
      if (mode !== st.mode) {
        const was = st.mode;
        st.mode = mode;
        this.buildStation(st, animate && was !== null);
      }
      const badge = mode === 'working' ? `×${formatNumber(ds!.technicians)}` : '';
      if (st.badge.text !== badge) st.badge.text = badge;
    }
  }

  private buildStation(st: Station, animate: boolean): void {
    for (const c of st.techLayer.removeChildren()) c.destroy({ children: true });
    for (const c of st.deviceLayer.removeChildren()) c.destroy({ children: true });
    st.tech = null;
    st.bar.clear();
    const devSize = Math.min(st.width * 0.4, st.techSize * 0.4);
    const dev = makeMiniDevice(st.deviceId, devSize, st.mode !== 'locked');
    dev.position.set(st.width * 0.14, st.counterTop + 3);
    st.deviceLayer.addChild(dev);
    st.root.cursor = st.mode === 'working' ? 'pointer' : 'default';

    if (st.mode === 'locked') {
      dev.alpha = 0.25;
      return;
    }
    if (st.mode === 'empty') {
      dev.alpha = 0.8;
      const sign = new Text({
        text: 'Free\nbench',
        style: {
          fontFamily: 'Nunito',
          fontWeight: '800',
          fontSize: Math.round(Math.max(11, st.width * 0.14)),
          fill: palette.uiText,
          align: 'center',
          lineHeight: Math.round(Math.max(12, st.width * 0.16)),
        },
      });
      sign.alpha = 0.45;
      sign.anchor.set(0.5, 1);
      sign.position.set(0, st.counterTop - devSize * 1.1);
      st.deviceLayer.addChild(sign);
      if (animate) {
        this.popIn(dev);
        this.popIn(sign);
      }
      return;
    }
    const tech = makeTechnician(st.techSize, TECH_COLORS[this.stations.indexOf(st) % TECH_COLORS.length]!);
    tech.position.set(-st.width * 0.12, st.feetY);
    st.techLayer.addChild(tech);
    st.tech = tech;
    if (animate) {
      this.popIn(tech);
      this.deps.particles.burst(st.x, st.feetY - st.techSize * 0.6, {
        count: 10,
        colors: [palette.coin, palette.screenMint, palette.uiPanel],
        speed: 200,
        size: 4,
        gravity: 300,
      });
    }
  }

  private popIn(c: Container): void {
    const sx = c.scale.x;
    c.scale.set(0);
    void this.deps.tweener.to({ owner: this, duration: 380, ease: ease.outBack, update: (t) => {
        if (!c.destroyed) c.scale.set(sx * t);
      },
    });
  }

  private onStationTap(st: Station): void {
    if (!this.root.visible || st.mode !== 'working') return;
    if (!this.deps.game.tapBench(st.deviceId)) return;
    this.deps.sound.play('boost');
    if (!this.deps.sound.muted) haptic(6);
    const tech = st.tech;
    if (tech) {
      void this.deps.tweener.to({
        owner: this,
        duration: 220,
        ease: ease.outBack,
        update: (t) => {
          if (tech.destroyed) return;
          const k = 0.1 * (1 - t);
          tech.scale.set(1 + k, 1 - k);
        },
      });
    }
    this.deps.particles.burst(st.x, st.barY, { count: 4, colors: [palette.coin, palette.uiPanel], speed: 120, size: 3, gravity: 200 });
  }

  private updateStations(dt: number): void {
    const game = this.deps.game;
    const state = game.state;
    this.syncStations(true);
    for (const st of this.stations) {
      if (st.mode !== 'working') continue;
      const boosted = game.isBoosted(st.deviceId);
      const cycle = technicianCycleSeconds(state, st.deviceId, boosted);
      st.progress += dt / cycle;
      st.earned += deviceIncomePerSecond(state, st.deviceId, { boosted }) * dt;
      st.sincePop += dt;
      if (st.progress >= 1) {
        st.progress %= 1;
        if (st.sincePop >= MIN_POP_SECONDS) {
          this.coinPop(st, st.earned);
          st.earned = 0;
          st.sincePop = 0;
        }
      }
      const fast = cycle < FAST_CYCLE_SECONDS;
      const bw = st.width * 0.66;
      const bh = 8;
      st.bar.clear();
      st.bar.roundRect(-bw / 2, st.barY, bw, bh, bh / 2).fill({ color: palette.uiPanel, alpha: 0.95 });
      st.bar.roundRect(-bw / 2, st.barY, Math.max(bh, bw * (fast ? 1 : st.progress)), bh, bh / 2).fill({
        color: boosted ? palette.coin : palette.mint,
        alpha: fast ? 0.75 + 0.25 * Math.sin(this.time * 12) : 1,
      });
      // Working wiggle: faster when boosted.
      if (st.tech) st.tech.rotation = Math.sin(this.time * (boosted ? 18 : 6) + st.x) * 0.04;
    }
  }

  private coinPop(st: Station, amount: number): void {
    if (amount <= 0) return;
    const label = new Text({
      text: `+${formatNumber(amount, 1)}`,
      style: {
        fontFamily: 'Nunito',
        fontWeight: '800',
        fontSize: Math.round(Math.max(13, st.width * 0.18)),
        fill: palette.coinText,
        stroke: { color: palette.uiPanel, width: 4 },
      },
    });
    label.anchor.set(0.5, 1);
    label.position.set(st.x, st.barY - 4);
    this.popLayer.addChild(label);
    const y0 = label.y;
    void this.deps.tweener
      .to({
        owner: this,
        duration: 900,
        ease: ease.outCubic,
        update: (t) => {
          if (label.destroyed) return;
          label.y = y0 - 26 * t;
          label.alpha = t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4;
        },
      })
      .then(() => {
        if (!label.destroyed) label.destroy();
      });
  }

  // ---------- manager portraits ----------

  private syncPortraits(animate: boolean): void {
    const managed = economy.locations.filter((l) => this.deps.game.state.managers[l.id]);
    managed.forEach((l, i) => {
      if (this.portraits.has(l.id)) return;
      const s = this.portraitSize;
      const p = makeManagerPortrait(s, TECH_COLORS[(i + 2) % TECH_COLORS.length]!);
      p.position.set(s * 0.85 + i * s * 1.3, this.portraitY);
      this.portraitLayer.addChild(p);
      this.portraits.set(l.id, p);
      if (animate) {
        this.popIn(p);
        this.deps.particles.burst(p.x, p.y, { count: 10, colors: [palette.coin, palette.uiPanel], speed: 180, size: 4, gravity: 250 });
      }
    });
  }

  // ---------- customers at the kitchen table ----------

  private resetDynamic(): void {
    this.deps.tweener.cancelAll(this);
    for (const child of this.dynamicLayer.removeChildren()) child.destroy({ children: true });
    this.customer = null;
    this.customerArrived = false;
    this.tableDevice = null;
    this.bubble = null;
  }

  private createCustomer(): Container {
    const g = this.geo!;
    const c = makeCustomer(g.customerSize, CUSTOMER_COLORS[this.customerCount++ % CUSTOMER_COLORS.length]!);
    this.dynamicLayer.addChild(c);
    return c;
  }

  update(dtSeconds: number): void {
    const g = this.geo;
    if (!g) return;
    this.time += dtSeconds;
    this.updateStations(dtSeconds);
    this.syncPortraits(true);
    const flow = this.deps.game.flow;

    if (flow.served > this.lastServed) {
      this.lastServed = flow.served;
      this.customerLeaves();
    }
    if (flow.phase === 'waiting' && !this.customer) this.customerArrives();
    if (flow.phase === 'waiting' && this.customerArrived && !this.tableDevice) this.showTableDevice();
    if (flow.phase === 'repairing' && this.tableDevice) this.hideTableDevice();

    if (this.bubble) this.bubble.y = this.bubbleBaseY + Math.sin(this.time * 3) * 3;
    if (this.tableDevice && flow.phase === 'waiting') this.tableDevice.scale.set(1 + Math.sin(this.time * 5) * 0.04);
    if (this.customer && this.customerArrived) this.customer.scale.y = 1 + Math.sin(this.time * 2) * 0.012;
    this.bench.cursor = this.canTapBench() ? 'pointer' : 'default';
  }

  private walk(c: Container, fromX: number, toX: number, ms: number): Promise<void> {
    const g = this.geo!;
    const bob = g.customerSize * 0.04;
    return this.deps.tweener.to({
      owner: this,
      duration: ms,
      ease: ease.linear,
      update: (t) => {
        c.x = lerp(fromX, toX, ease.inOutSine(t));
        c.y = g.floorY - Math.abs(Math.sin(t * Math.PI * 5)) * bob;
      },
    });
  }

  private customerArrives(): void {
    const g = this.geo!;
    this.customerDevice = this.deps.game.flow.deviceId ?? 'smartphone';
    const c = this.createCustomer();
    this.customer = c;
    this.customerArrived = false;
    const held = makeMiniDevice(this.customerDevice, g.customerSize * 0.2, true);
    held.position.set(g.customerSize * 0.2, -g.customerSize * 0.38);
    c.addChild(held);
    c.position.set(-g.customerSize, g.floorY);
    void this.walk(c, -g.customerSize, g.standX, WALK_IN_MS).then(() => {
      if (this.customer !== c) return;
      held.destroy();
      this.customerArrived = true;
    });
  }

  private showTableDevice(): void {
    const g = this.geo!;
    const device = makeMiniDevice(this.customerDevice, g.u * 0.1, true);
    device.position.set(g.tableX - g.tableW * 0.12, g.tableTopY);
    device.scale.set(0);
    this.dynamicLayer.addChild(device);
    this.tableDevice = device;
    this.deps.sound.play('pop');
    void this.deps.tweener.to({ owner: this, duration: 320, ease: ease.outBack, update: (t) => device.scale.set(t) });

    const label = new Text({
      text: 'Tap to repair',
      style: { fontFamily: 'Nunito', fontWeight: '800', fontSize: Math.round(Math.max(14, g.u * 0.04)), fill: palette.uiText },
    });
    const bubble = makeBubble(label, 12, 7);
    this.bubbleBaseY = g.tableTopY - g.u * 0.12;
    bubble.position.set(Math.max(bubble.width / 2 + 6, device.x), this.bubbleBaseY);
    bubble.scale.set(0);
    this.dynamicLayer.addChild(bubble);
    this.bubble = bubble;
    void this.deps.tweener.to({ owner: this, duration: 360, delay: 120, ease: ease.outBack, update: (t) => bubble.scale.set(t) });
  }

  private hideTableDevice(): void {
    const items = [this.tableDevice, this.bubble].filter((x): x is Container => x !== null);
    this.tableDevice = null;
    this.bubble = null;
    for (const item of items) {
      const s0 = item.scale.x;
      void this.deps.tweener
        .to({ owner: this, duration: 160, ease: ease.inCubic, update: (t) => item.scale.set(s0 * (1 - t)) })
        .then(() => {
          if (!item.destroyed) item.destroy({ children: true });
        });
    }
  }

  /** Repair done: the happy customer takes the device and walks out. */
  private customerLeaves(): void {
    const g = this.geo!;
    const c = this.customer;
    if (!c) return;
    this.customer = null;
    this.customerArrived = false;
    if (this.tableDevice) this.hideTableDevice();
    c.scale.y = 1;
    const fixed = makeMiniDevice(this.customerDevice, g.customerSize * 0.2, false);
    fixed.position.set(g.customerSize * 0.2, -g.customerSize * 0.38);
    c.addChild(fixed);

    const hop = g.customerSize * 0.12;
    void this.deps.tweener
      .to({
        owner: this,
        duration: 380,
        ease: ease.linear,
        update: (t) => {
          c.y = g.floorY - Math.sin(t * Math.PI) * hop;
        },
      })
      .then(() => {
        if (c.destroyed) return;
        this.deps.particles.burst(c.x, c.y - g.customerSize * 1.05, {
          count: 6,
          colors: [palette.terracotta, palette.lilac, palette.coin],
          speed: 120,
          size: 4,
          gravity: -60,
          life: 0.8,
          angle: [-Math.PI * 0.85, -Math.PI * 0.15],
        });
        return c.destroyed ? undefined : this.walk(c, c.x, g.w + g.customerSize, WALK_OUT_MS);
      })
      .then(() => {
        if (!c.destroyed) c.destroy({ children: true });
      });
  }
}
