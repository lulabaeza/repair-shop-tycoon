/**
 * The shop scene (top part of the screen): kitchen-table stall, customers walking in with
 * broken devices, and the "Tap to repair" bench. Reads game state; never owns it.
 */
import { Container, Graphics, Rectangle, Text } from 'pixi.js';
import type { SoundManager } from '../audio/sound';
import type { Game } from '../core/game';
import { palette } from './palette';
import type { Particles } from './particles';
import {
  makeBubble,
  makeCustomer,
  makeFloor,
  makeKitchenTable,
  makeLamp,
  makePlant,
  makeShelf,
  makeTablePhone,
  makeWindow,
} from './shapes';
import { ease, lerp, type Tweener } from './tween';

export interface ShopDeps {
  game: Game;
  tweener: Tweener;
  particles: Particles;
  sound: SoundManager;
  /** Player tapped the bench while a customer waits. */
  onBenchTap: () => void;
}

const CUSTOMER_COLORS = [palette.lilac, palette.mint, palette.terracotta, palette.deviceBlueGray];
const WALK_IN_MS = 1100;
const WALK_OUT_MS = 1200;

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

export class ShopScene {
  readonly root = new Container();
  private readonly staticLayer = new Container();
  private readonly dynamicLayer = new Container();
  private readonly bench = new Container();
  private geo: Geometry | null = null;

  private customer: Container | null = null;
  private customerArrived = false;
  private customerCount = 0;
  private tablePhone: Container | null = null;
  private bubble: Container | null = null;
  private bubbleBaseY = 0;
  private lastServed = 0;
  private time = 0;

  constructor(private readonly deps: ShopDeps) {
    this.root.addChild(this.staticLayer, this.dynamicLayer, this.bench);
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
    for (const child of this.staticLayer.removeChildren()) child.destroy({ children: true });
    this.resetDynamic();

    const floorTop = Math.round(h * 0.72);
    const u = Math.min(w, h * 0.9);

    this.staticLayer.addChild(new Graphics().rect(0, 0, w, h).fill(palette.wall));
    this.staticLayer.addChild(new Graphics().rect(0, floorTop - h * 0.16, w, h * 0.16).fill({ color: palette.floor, alpha: 0.45 }));

    const win = makeWindow(u * 0.42, u * 0.36);
    win.position.set(w * 0.3, h * 0.3);
    this.staticLayer.addChild(win);

    const shelf = makeShelf(u * 0.32);
    shelf.position.set(w * 0.76, h * 0.28);
    this.staticLayer.addChild(shelf);

    this.staticLayer.addChild(makeFloor(w, floorTop, h));

    const plant = makePlant(u * 0.17);
    plant.position.set(w * 0.92, floorTop + h * 0.07);
    this.staticLayer.addChild(plant);

    const tableW = u * 0.62;
    const tableH = u * 0.3;
    const table = makeKitchenTable(tableW, tableH);
    const tableX = w * 0.6;
    const floorY = floorTop + h * 0.12;
    table.position.set(tableX, floorY);
    this.staticLayer.addChild(table);
    const tableTopY = floorY + table.topY;

    const lamp = makeLamp(u * 0.13);
    lamp.position.set(tableX + u * 0.18, tableTopY);
    this.staticLayer.addChild(lamp);

    this.geo = {
      w,
      h,
      u,
      floorY: floorTop + h * 0.1,
      tableX,
      tableW,
      tableTopY,
      customerSize: Math.min(u * 0.45, h * 0.42),
      // Beside the table, but never cut off by the left edge.
      standX: Math.max(Math.min(u * 0.45, h * 0.42) * 0.3, tableX - tableW / 2 - u * 0.12),
    };

    // Whole table (and the space above it) is the tap target.
    this.bench.hitArea = new Rectangle(tableX - tableW / 2 - u * 0.05, tableTopY - u * 0.3, tableW + u * 0.1, tableH + u * 0.3);

    // Restore whoever is at the bench after a resize.
    const phase = this.deps.game.flow.phase;
    this.lastServed = this.deps.game.flow.served;
    if (phase === 'waiting' || phase === 'repairing') {
      this.customer = this.createCustomer();
      this.customer.position.set(this.geo.standX, this.geo.floorY);
      this.customerArrived = true;
    }
  }

  private resetDynamic(): void {
    this.deps.tweener.cancelAll(this);
    for (const child of this.dynamicLayer.removeChildren()) child.destroy({ children: true });
    this.customer = null;
    this.customerArrived = false;
    this.tablePhone = null;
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
    const flow = this.deps.game.flow;

    if (flow.served > this.lastServed) {
      this.lastServed = flow.served;
      this.customerLeaves();
    }
    if (flow.phase === 'waiting' && !this.customer) this.customerArrives();
    if (flow.phase === 'waiting' && this.customerArrived && !this.tablePhone) this.showTablePhone();
    if (flow.phase === 'repairing' && this.tablePhone) this.hideTablePhone();

    if (this.bubble) this.bubble.y = this.bubbleBaseY + Math.sin(this.time * 3) * 3;
    if (this.tablePhone && flow.phase === 'waiting') {
      const k = 1 + Math.sin(this.time * 5) * 0.04;
      this.tablePhone.scale.set(k);
    }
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
    const c = this.createCustomer();
    this.customer = c;
    this.customerArrived = false;
    const held = makeTablePhone(g.u * 0.07, true);
    held.position.set(g.customerSize * 0.16, -g.customerSize * 0.4);
    c.addChild(held);
    c.position.set(-g.customerSize, g.floorY);
    void this.walk(c, -g.customerSize, g.standX, WALK_IN_MS).then(() => {
      if (this.customer !== c) return;
      held.destroy();
      this.customerArrived = true;
    });
  }

  private showTablePhone(): void {
    const g = this.geo!;
    const phone = makeTablePhone(g.u * 0.12, true);
    phone.position.set(g.tableX - g.u * 0.1, g.tableTopY);
    phone.scale.set(0);
    this.dynamicLayer.addChild(phone);
    this.tablePhone = phone;
    this.deps.sound.play('pop');
    void this.deps.tweener.to({ owner: this, duration: 320, ease: ease.outBack, update: (t) => phone.scale.set(t) });

    const label = new Text({
      text: 'Tap to repair',
      style: { fontFamily: 'Nunito', fontWeight: '800', fontSize: Math.round(Math.max(14, g.u * 0.04)), fill: palette.uiText },
    });
    const bubble = makeBubble(label, 12, 7);
    this.bubbleBaseY = g.tableTopY - g.u * 0.14;
    bubble.position.set(phone.x, this.bubbleBaseY);
    bubble.scale.set(0);
    this.dynamicLayer.addChild(bubble);
    this.bubble = bubble;
    void this.deps.tweener.to({ owner: this, duration: 360, delay: 120, ease: ease.outBack, update: (t) => bubble.scale.set(t) });
  }

  private hideTablePhone(): void {
    const items = [this.tablePhone, this.bubble].filter((x): x is Container => x !== null);
    this.tablePhone = null;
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

  /** Repair done: the happy customer takes the phone and walks out. */
  private customerLeaves(): void {
    const g = this.geo!;
    const c = this.customer;
    if (!c) return;
    this.customer = null;
    this.customerArrived = false;
    if (this.tablePhone) this.hideTablePhone();
    c.scale.y = 1;
    const fixed = makeTablePhone(g.u * 0.07, false);
    fixed.position.set(g.customerSize * 0.16, -g.customerSize * 0.4);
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
