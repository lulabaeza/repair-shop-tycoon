/**
 * The shop scene (Pixi). M1: a blank kitchen-table shop in the palette.
 * Rendering reads game state later; it never owns it.
 */
import { Application, Container, Graphics } from 'pixi.js';
import { palette } from './palette';
import { makeFloor, makeKitchenTable, makeLamp, makePlant, makeShelf, makeWindow } from './shapes';

export class ShopScene {
  readonly app = new Application();
  private readonly root = new Container();
  private resizeObserver?: ResizeObserver;

  async mount(host: HTMLElement): Promise<void> {
    await this.app.init({
      background: palette.wall,
      antialias: true,
      resolution: Math.min(window.devicePixelRatio || 1, 3),
      autoDensity: true,
      width: Math.max(1, host.clientWidth),
      height: Math.max(1, host.clientHeight),
    });
    host.appendChild(this.app.canvas);
    this.app.stage.addChild(this.root);

    // Resize to the host element (not the window): the panel below takes the rest.
    this.resizeObserver = new ResizeObserver(() => this.resizeTo(host));
    this.resizeObserver.observe(host);
    this.resizeTo(host);
  }

  private resizeTo(host: HTMLElement): void {
    const w = Math.max(1, host.clientWidth);
    const h = Math.max(1, host.clientHeight);
    this.app.renderer.resize(w, h);
    this.layout(w, h);
  }

  /** Rebuild the static scene for the given size. Cheap enough for placeholder art. */
  private layout(w: number, h: number): void {
    for (const child of this.root.removeChildren()) child.destroy({ children: true });

    const floorTop = Math.round(h * 0.72);
    // Unit size based on the smaller dimension so the scene stays chunky on any phone.
    const u = Math.min(w, h * 0.9);

    // Back wall stripe (wainscot) for some depth.
    this.root.addChild(new Graphics().rect(0, floorTop - h * 0.16, w, h * 0.16).fill({ color: palette.floor, alpha: 0.45 }));

    const win = makeWindow(u * 0.42, u * 0.36);
    win.position.set(w * 0.3, h * 0.3);
    this.root.addChild(win);

    const shelf = makeShelf(u * 0.32);
    shelf.position.set(w * 0.76, h * 0.28);
    this.root.addChild(shelf);

    this.root.addChild(makeFloor(w, floorTop, h));

    const plant = makePlant(u * 0.17);
    plant.position.set(w * 0.1, floorTop + h * 0.08);
    this.root.addChild(plant);

    const table = makeKitchenTable(u * 0.62, u * 0.3);
    table.position.set(w * 0.56, floorTop + h * 0.12);
    this.root.addChild(table);

    const lamp = makeLamp(u * 0.13);
    lamp.position.set(table.x + u * 0.18, table.y + table.topY);
    this.root.addChild(lamp);
  }

  destroy(): void {
    this.resizeObserver?.disconnect();
    this.app.destroy(true, { children: true });
  }
}
