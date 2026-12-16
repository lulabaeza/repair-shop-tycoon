/**
 * Backdrop art per location: the wall and its decor, the back counter where technicians
 * work, and the front surface where customers bring devices. Placeholder shapes in the
 * palette; stations, people and devices are drawn by the shop scene.
 */
import { Container, Graphics, Text } from 'pixi.js';
import { getLocation } from '../core/config';
import { palette } from './palette';
import { makeCat, makeCoffeeMachine, makeCounter, makeFloor, makeKitchenTable, makeLamp, makePlant, makePoster, makeShelf, makeWindow } from './shapes';

/** Where things go, in scene pixels. Shared by every location so taps and customers line up. */
export interface LocationFrame {
  w: number;
  h: number;
  u: number;
  /** Top safe-area inset (notch): the HUD sits lower by this much, so wall decor does too. */
  top: number;
  counterTop: number;
  counterH: number;
  tableX: number;
  tableW: number;
  floorY: number;
}

export interface LocationArt {
  /** Behind the technicians. */
  back: Container;
  /** In front of the technicians. */
  counter: Container;
  /** Height of the front surface the customer's device sits on. */
  tableTopY: number;
}

/** How the shop is dressed: the theme's colours and the decoration slots the player owns here. */
export interface LocationLook {
  wall: number;
  floor: number;
  /** Slot ids owned at this location (plant, poster, pet, coffee). */
  decor: readonly string[];
}

export const DEFAULT_LOOK: LocationLook = { wall: palette.wall, floor: palette.floor, decor: [] };

export function makeLocationArt(locationId: string, f: LocationFrame, look: LocationLook = DEFAULT_LOOK): LocationArt {
  const art =
    locationId === 'storefront'
      ? storefront(locationId, f, look)
      : locationId === 'mall-kiosk'
        ? mallKiosk(locationId, f, look)
        : kitchenTable(locationId, f, look);
  addDecor(art, f, look);
  return art;
}

/**
 * The decorations the player bought, drawn over the location's own art. They sit on the free
 * parts of the wall and floor: poster by the portrait, fern on the far left, cat by the table,
 * coffee machine on the table's left end.
 */
function addDecor(art: LocationArt, f: LocationFrame, look: LocationLook): void {
  const { w, h, u } = f;
  const has = (slot: string) => look.decor.includes(slot);
  if (has('poster')) {
    const poster = makePoster(u * 0.1);
    poster.position.set(w * 0.2, f.top + h * 0.2);
    art.back.addChild(poster);
  }
  if (has('plant')) {
    const fern = makePlant(u * 0.17);
    fern.position.set(w * 0.07, h * 0.98);
    art.back.addChild(fern);
  }
  if (has('pet')) {
    const cat = makeCat(u * 0.11);
    cat.position.set(w * 0.87, h * 0.985);
    art.back.addChild(cat);
  }
  if (has('coffee')) {
    const machine = makeCoffeeMachine(u * 0.12);
    machine.position.set(f.tableX - f.tableW * 0.4, art.tableTopY);
    art.back.addChild(machine);
  }
}

// ---------- shared pieces ----------

function wall(f: LocationFrame, look: LocationLook): Graphics {
  return new Graphics().rect(0, 0, f.w, f.h).fill(look.wall);
}

/** Small wooden name sign, centred on (0,0). */
function sign(locationId: string, f: LocationFrame): Container {
  const c = new Container();
  const label = new Text({
    text: getLocation(locationId).name,
    style: { fontFamily: 'Nunito', fontWeight: '800', fontSize: Math.round(Math.max(12, f.u * 0.033)), fill: palette.uiPanel },
  });
  label.anchor.set(0.5, 0.5);
  const sw = label.width + 24;
  const sh = label.height + 8;
  c.addChild(new Graphics().roundRect(-sw / 2, -sh / 2, sw, sh, 9).fill(palette.woodDark), label);
  return c;
}

function backCounter(f: LocationFrame, width = f.w + 8): Container {
  const counter = makeCounter(width, f.counterH);
  counter.position.set((f.w - width) / 2, f.counterTop);
  return counter;
}

// ---------- kitchen table ----------

function kitchenTable(locationId: string, f: LocationFrame, look: LocationLook): LocationArt {
  const { w, h, u } = f;
  const back = new Container();
  back.addChild(wall(f, look));

  const name = sign(locationId, f);
  name.position.set(w * 0.5, f.top + h * 0.14);
  const win = makeWindow(Math.min(u * 0.34, w * 0.3), h * 0.13);
  win.position.set(w * 0.5, f.top + h * 0.235);
  const shelf = makeShelf(u * 0.2);
  shelf.position.set(w * 0.84, f.top + h * 0.255);
  back.addChild(name, win, shelf, makeFloor(w, f.counterTop + f.counterH, h, look.floor));

  const plant = makePlant(u * 0.15);
  plant.position.set(w * 0.93, h * 0.98);
  const table = makeKitchenTable(f.tableW, h * 0.17);
  table.position.set(f.tableX, f.floorY);
  const tableTopY = f.floorY + table.topY;
  const lamp = makeLamp(u * 0.1);
  lamp.position.set(f.tableX + f.tableW * 0.3, tableTopY);
  back.addChild(plant, table, lamp);

  return { back, counter: backCounter(f), tableTopY };
}

// ---------- storefront ----------

/** The shop window: sky, the houses across the street, the pavement and an awning. */
function shopWindow(w: number, h: number): Container {
  const c = new Container();
  const frame = Math.max(5, w * 0.03);
  const g = new Graphics();
  g.roundRect(-w / 2, -h / 2, w, h, 12).fill(palette.woodDark);
  const left = -w / 2 + frame;
  const inner = w - frame * 2;
  const bottom = h / 2 - frame;
  g.roundRect(left, -h / 2 + frame, inner, h - frame * 2, 8).fill(palette.sky);
  const houses = [
    { color: palette.lilac, height: 0.46 },
    { color: palette.terracotta, height: 0.58 },
    { color: palette.mint, height: 0.4 },
    { color: palette.lampWarm, height: 0.52 },
  ];
  const slot = inner / houses.length;
  const pavement = h * 0.1;
  houses.forEach((house, i) => {
    const hw = slot * 0.82;
    const hh = h * house.height;
    const x = left + slot * i + (slot - hw) / 2;
    const y = bottom - pavement - hh;
    g.roundRect(x, y, hw, hh, 6).fill(house.color);
    for (const col of [0.18, 0.58]) {
      g.roundRect(x + hw * col, y + hh * 0.3, hw * 0.24, hh * 0.22, 2).fill(palette.uiPanel);
    }
  });
  g.rect(left, bottom - pavement, inner, pavement).fill(palette.deviceBlueGray);
  // Scalloped awning.
  const scallops = 7;
  const sw = w / scallops;
  for (let i = 0; i < scallops; i++) {
    const color = i % 2 === 0 ? palette.terracotta : palette.uiPanel;
    g.roundRect(-w / 2 + sw * i, -h / 2 - 2, sw, h * 0.17, sw * 0.4).fill(color);
  }
  c.addChild(g);
  return c;
}

/** The shop door with its bell. Origin: bottom-centre. */
function door(w: number, h: number): Container {
  const c = new Container();
  const g = new Graphics();
  g.roundRect(-w / 2, -h, w, h, 10).fill(palette.woodDark);
  g.roundRect(-w * 0.38, -h + w * 0.12, w * 0.76, h - w * 0.12, 8).fill(palette.wood);
  g.roundRect(-w * 0.27, -h + w * 0.26, w * 0.54, h * 0.42, 8).fill(palette.sky);
  g.circle(w * 0.22, -h * 0.35, w * 0.06).fill(palette.coin);
  // Bell on a little bracket above the door.
  const b = w * 0.34;
  const y = -h - b * 0.95;
  g.roundRect(-b * 0.08, y - b * 0.2, b * 0.16, b * 0.3, b * 0.08).fill(palette.woodDark);
  g.roundRect(-b * 0.32, y, b * 0.64, b * 0.6, b * 0.3).fill(palette.coin);
  g.roundRect(-b * 0.45, y + b * 0.45, b * 0.9, b * 0.18, b * 0.09).fill(palette.coin);
  g.circle(0, y + b * 0.72, b * 0.1).fill(palette.coinText);
  c.addChild(g);
  return c;
}

/** A proper repair counter for the front. Origin: bottom-centre; `height` is where its top sits. */
function repairCounter(w: number, height: number): Container {
  const c = new Container();
  const top = Math.max(12, height * 0.16);
  const g = new Graphics();
  g.ellipse(0, 0, w * 0.54, height * 0.07).fill({ color: palette.uiText, alpha: 0.12 });
  g.roundRect(-w * 0.47, -height + top * 0.6, w * 0.94, height - top * 0.6, 10).fill(palette.woodDark);
  g.roundRect(-w * 0.4, -height + top * 1.5, w * 0.8, height - top * 2.2, 10).fill(palette.lilac);
  g.roundRect(-w / 2, -height, w, top, Math.min(12, top / 2)).fill(palette.wood);
  // Work mat.
  g.roundRect(-w * 0.32, -height - 3, w * 0.4, 7, 3.5).fill(palette.mint);
  c.addChild(g);
  return c;
}

function storefront(locationId: string, f: LocationFrame, look: LocationLook): LocationArt {
  const { w, h, u } = f;
  const back = new Container();
  back.addChild(wall(f, look));

  const win = shopWindow(Math.min(w * 0.48, u * 0.7), h * 0.14);
  win.position.set(w * 0.47, f.top + h * 0.245);
  const doorW = Math.min(w * 0.15, u * 0.2);
  const entrance = door(doorW, f.counterTop - h * 0.195 - f.top);
  entrance.position.set(w * 0.88, f.counterTop + f.counterH * 0.2);
  const name = sign(locationId, f);
  name.position.set(w * 0.47, f.top + h * 0.14);
  back.addChild(win, entrance, name);

  // Plank floor.
  const floorTop = f.counterTop + f.counterH;
  back.addChild(makeFloor(w, floorTop, h, look.floor));
  const planks = new Graphics();
  const rows = 5;
  const rh = (h - floorTop) / rows;
  for (let i = 1; i < rows; i++) planks.rect(0, floorTop + rh * i, w, 2).fill({ color: palette.woodDark, alpha: 0.18 });
  back.addChild(planks);

  const height = h * 0.17;
  const front = repairCounter(f.tableW * 1.08, height);
  front.position.set(f.tableX, f.floorY);
  const tableTopY = f.floorY - height;
  const lamp = makeLamp(u * 0.1);
  lamp.position.set(f.tableX + f.tableW * 0.3, tableTopY);
  const plant = makePlant(u * 0.15);
  plant.position.set(w * 0.93, h * 0.98);
  back.addChild(plant, front, lamp);

  return { back, counter: backCounter(f), tableTopY };
}

// ---------- mall kiosk ----------

/** A mall bench. Origin: bottom-centre. */
function bench(w: number): Container {
  const c = new Container();
  const g = new Graphics();
  g.ellipse(0, 0, w * 0.55, w * 0.06).fill({ color: palette.uiText, alpha: 0.12 });
  g.roundRect(-w * 0.4, -w * 0.3, w * 0.09, w * 0.3, 4).fill(palette.deviceDark);
  g.roundRect(w * 0.31, -w * 0.3, w * 0.09, w * 0.3, 4).fill(palette.deviceDark);
  g.roundRect(-w / 2, -w * 0.36, w, w * 0.11, 6).fill(palette.wood);
  g.roundRect(-w / 2, -w * 0.62, w, w * 0.1, 6).fill(palette.wood);
  g.roundRect(-w / 2, -w * 0.49, w, w * 0.1, 6).fill(palette.wood);
  c.addChild(g);
  return c;
}

function mallKiosk(locationId: string, f: LocationFrame, look: LocationLook): LocationArt {
  const { w, h, u } = f;
  const back = new Container();
  back.addChild(wall(f, look));

  // Shopfronts across the concourse.
  const horizon = f.counterTop + f.counterH * 0.2;
  const shops = new Graphics();
  for (const [x, awning] of [
    [w * 0.02, palette.lilac],
    [w * 0.75, palette.mint],
  ] as const) {
    const top = f.top + h * 0.32;
    shops.roundRect(x, top, w * 0.23, horizon - top, 10).fill({ color: palette.sky, alpha: 0.6 });
    shops.roundRect(x - 3, top, w * 0.23 + 6, h * 0.035, 8).fill(awning);
  }
  back.addChild(shops);

  // Tiled floor.
  const tile = Math.max(28, w / 9);
  const tiles = new Graphics().rect(0, horizon, w, h - horizon).fill(look.floor);
  for (let row = 0; horizon + row * tile < h; row++) {
    for (let col = row % 2; col * tile < w; col += 2) {
      tiles.rect(col * tile, horizon + row * tile, tile, Math.min(tile, h - horizon - row * tile)).fill({ color: palette.uiPanel, alpha: 0.4 });
    }
  }
  back.addChild(tiles);

  // Behind the island: a bench and a plant pot.
  const floorLine = f.counterTop + f.counterH;
  const seat = bench(w * 0.18);
  seat.position.set(w * 0.13, floorLine);
  const plant = makePlant(u * 0.16);
  plant.position.set(w * 0.87, floorLine);
  back.addChild(seat, plant);

  // The kiosk island: two posts holding the sign, and a short counter.
  const islandW = w * 0.52;
  const signY = f.top + h * 0.155;
  const posts = new Graphics();
  for (const side of [-1, 1]) {
    posts.roundRect(w / 2 + side * islandW * 0.45 - 4, signY, 8, f.counterTop - signY, 4).fill(palette.deviceBlueGray);
  }
  posts.roundRect(w / 2 - islandW / 2, signY - 9, islandW, 18, 9).fill(palette.terracotta);
  const name = sign(locationId, f);
  name.position.set(w / 2, signY);
  back.addChild(posts, name);

  // Front: the kiosk's service ledge.
  const height = h * 0.17;
  const front = repairCounter(f.tableW, height);
  front.position.set(f.tableX, f.floorY);
  const tableTopY = f.floorY - height;
  const lamp = makeLamp(u * 0.1);
  lamp.position.set(f.tableX + f.tableW * 0.3, tableTopY);
  back.addChild(front, lamp);

  return { back, counter: backCounter(f, islandW), tableTopY };
}
