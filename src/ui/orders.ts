/**
 * The order board sheet (M10, M11): golden screws owned, up to three customer orders with
 * progress, Claim and Swap, boosts to spend screws on (tap twice to buy), and this run's
 * milestones with personal bests. No deadlines anywhere.
 * Reads the game state; only touches the DOM when something visible changed.
 */
import type { SoundManager } from '../audio/sound';
import { boostBlock, warpCoins } from '../core/boosts';
import { economy, getDevice, type BoostItemConfig } from '../core/config';
import { formatDuration, formatNumber } from '../core/format';
import type { Game } from '../core/game';
import { isOrderDone, orderProgress } from '../core/orders';
import type { GameState, Order } from '../core/state';
import { devicePlural, ORDER_CUSTOMERS } from '../data/orders';
import { button, el, openModal, type ModalHandle } from './modal';
import { screwIcon, screwsText } from './screws';
import { showToast } from './toast';

/** "Fix 40 tablets", "Finish 6 repairs by hand", "Earn 1.2M coins". */
export function orderTitle(o: Order): string {
  switch (o.kind) {
    case 'repair-device':
      return `Fix ${formatNumber(o.target)} ${devicePlural(getDevice(o.device ?? '').name, o.target)}`;
    case 'hand-repairs':
      return `Finish ${formatNumber(o.target)} ${o.target === 1 ? 'repair' : 'repairs'} by hand`;
    case 'earn':
      return `Earn ${formatNumber(o.target)} coins`;
  }
}

export function orderCustomer(o: Order): string {
  const lines = ORDER_CUSTOMERS[o.kind];
  return lines[o.id % lines.length] ?? '';
}

/** "12 / 40" (repairs count whole; coins short). */
export function orderProgressText(state: GameState, o: Order): string {
  const p = orderProgress(state, o);
  return `${formatNumber(Math.floor(p.have))} / ${formatNumber(p.need)}`;
}

/** "Earn 1M coins this run". */
export function runMilestoneText(earnings: number): string {
  return `Earn ${formatNumber(earnings)} coins this run`;
}

export interface OrdersDeps {
  app: HTMLElement;
  game: Game;
  sound: SoundManager;
}

/** "×5 income", "Time warp". */
export function boostName(b: BoostItemConfig): string {
  return b.kind === 'income' ? `×${economy.boosts.incomeMultiplier} income` : 'Time warp';
}

/** "30 min of play", "1 hour of income". */
export function boostLength(b: BoostItemConfig): string {
  if (b.kind === 'income') return b.minutes >= 60 ? `${b.minutes / 60} ${b.minutes === 60 ? 'hour' : 'hours'} of play` : `${b.minutes} min of play`;
  return `${b.hours} ${b.hours === 1 ? 'hour' : 'hours'} of income`;
}

interface BoostTile {
  item: BoostItemConfig;
  root: HTMLElement;
  note: HTMLElement;
  button: HTMLButtonElement;
  label: HTMLElement;
  /** Waiting for the second tap until this time (ms), else 0. */
  confirmUntil: number;
  last: string;
}

/** How long the "Sure?" second tap is offered. */
const CONFIRM_MS = 3000;

interface OrderCard {
  order: Order;
  root: HTMLElement;
  bar: HTMLElement;
  numbers: HTMLElement;
  claim: HTMLButtonElement;
  swap: HTMLButtonElement;
  last: string;
}

export class OrdersSheet {
  private modal: ModalHandle | null = null;
  private balance: HTMLElement | null = null;
  private list: HTMLElement | null = null;
  private milestones: HTMLElement | null = null;
  private cards: OrderCard[] = [];
  private tiles: BoostTile[] = [];
  private running: HTMLElement | null = null;
  private last = { balance: '', board: '', milestones: '', running: '' };

  constructor(private readonly deps: OrdersDeps) {}

  get isOpen(): boolean {
    return this.modal !== null;
  }

  open(): void {
    const modal = openModal(this.deps.app, {
      label: 'Orders',
      onClose: () => {
        this.modal = null;
        this.cards = [];
        this.tiles = [];
        this.last = { balance: '', board: '', milestones: '', running: '' };
      },
    });
    this.modal = modal;
    const c = modal.card;
    c.classList.add('orders');

    const head = el('div', 'modal-head');
    const close = button('modal-close', '✕', () => {
      this.deps.sound.play('click');
      modal.close();
    });
    close.setAttribute('aria-label', 'Close orders');
    head.append(el('h2', 'modal-title', 'Orders'), close);
    this.balance = el('div', 'screw-balance');
    c.append(
      head,
      el('p', 'modal-sub', 'Big jobs from your customers. No rush: orders wait for you.'),
      this.balance,
    );
    this.list = el('div', 'order-list');
    c.append(this.list);
    c.append(el('h3', 'sheet-section', 'Boosts'));
    this.running = el('p', 'boost-running');
    this.running.hidden = true;
    const grid = el('div', 'boost-grid');
    this.tiles = economy.boosts.items.map((b) => this.makeTile(b));
    grid.append(...this.tiles.map((t) => t.root));
    c.append(
      this.running,
      grid,
      el('p', 'modal-note', `Boost time only runs while the shop is open, so it’s never wasted while you’re away. Up to ${economy.boosts.maxActiveHours} hours at a time.`),
    );
    c.append(el('h3', 'sheet-section', 'This run'));
    this.milestones = el('div', 'run-milestones');
    c.append(
      this.milestones,
      el('p', 'modal-note', 'Each one pays again every time you start over after selling. Your fastest times are kept.'),
    );
    this.update();
  }

  /** Called every frame; does nothing while the sheet is closed. */
  update(): void {
    if (!this.modal || !this.balance || !this.list || !this.milestones) return;
    const state = this.deps.game.state;

    const balance = String(state.goldenScrews);
    if (balance !== this.last.balance) {
      this.last.balance = balance;
      this.balance.replaceChildren(
        screwIcon('screw-md'),
        el('span', 'screw-count', screwsText(state.goldenScrews)),
        el('span', 'screw-hint', 'Earned from orders and milestones. Spend them on boosts below.'),
      );
    }

    const board = state.orders.map((o) => o.id).join(',');
    if (board !== this.last.board) {
      this.last.board = board;
      this.cards = state.orders.map((o) => this.makeCard(o));
      const nodes: HTMLElement[] = this.cards.map((x) => x.root);
      for (let i = state.orders.length; i < economy.orders.slots; i++) {
        nodes.push(el('div', 'order-card empty', 'More orders arrive as your shop grows.'));
      }
      this.list.replaceChildren(...nodes);
    }
    for (const card of this.cards) this.renderCard(state, card);

    if (this.running) {
      const left = state.incomeBoostSeconds;
      const text = left > 0 ? `×${economy.boosts.incomeMultiplier} income running: ${formatDuration(left)} left` : '';
      if (text !== this.last.running) {
        this.last.running = text;
        this.running.textContent = text;
        this.running.hidden = text === '';
      }
    }
    const now = performance.now();
    for (const tile of this.tiles) this.renderTile(state, tile, now);

    const ms = economy.runMilestones.map((m) => `${state.runMilestones[m.id] ? 1 : 0}:${state.bestRunTimes[m.id] ?? ''}`).join('|');
    if (ms !== this.last.milestones) {
      this.last.milestones = ms;
      this.milestones.replaceChildren(
        ...economy.runMilestones.map((m) => {
          const done = state.runMilestones[m.id] === true;
          const best = state.bestRunTimes[m.id];
          const row = el('div', `run-milestone${done ? ' done' : ''}`);
          const mark = el('span', 'medal', done ? '✓' : '');
          mark.setAttribute('aria-hidden', 'true');
          const body = el('div', 'row-body');
          body.append(
            el('span', 'row-name', runMilestoneText(m.earnings)),
            el('span', 'row-meta', best === undefined ? 'No record yet' : `Best: ${formatDuration(best)}`),
          );
          const reward = el('span', 'reward-chip');
          reward.append(screwIcon('screw-sm'), document.createTextNode(`+${m.reward}`));
          row.append(mark, body, reward);
          return row;
        }),
      );
    }
  }

  private makeCard(order: Order): OrderCard {
    const root = el('div', 'order-card');
    const body = el('div', 'row-body');
    const track = el('div', 'order-track');
    const bar = el('div', 'order-bar');
    track.append(bar);
    const numbers = el('span', 'order-numbers');
    const swap = button('order-swap', 'Swap', () => this.onSwap(order.id));
    swap.setAttribute('aria-label', `Swap “${orderTitle(order)}” for another order`);
    const foot = el('div', 'order-foot');
    foot.append(numbers, swap);
    body.append(el('span', 'order-customer', orderCustomer(order)), el('span', 'row-name', orderTitle(order)), track, foot);
    const claim = button('buy-btn claim-btn', '', () => this.onClaim(order));
    const top = el('span', 'buy-top', 'Claim');
    const cost = el('span', 'buy-cost');
    cost.append(screwIcon('screw-sm'), document.createTextNode(`+${order.reward}`));
    claim.append(top, cost);
    root.append(body, claim);
    return { order, root, bar, numbers, claim, swap, last: '' };
  }

  private renderCard(state: GameState, card: OrderCard): void {
    const done = isOrderDone(state, card.order);
    const p = orderProgress(state, card.order);
    const pct = Math.min(100, (p.have / p.need) * 100).toFixed(1);
    const text = orderProgressText(state, card.order);
    const key = `${done}|${pct}|${text}`;
    if (key === card.last) return;
    card.last = key;
    card.bar.style.width = `${pct}%`;
    card.numbers.textContent = done ? 'Done!' : text;
    card.root.classList.toggle('done', done);
    card.claim.classList.toggle('cant', !done);
    card.claim.setAttribute('aria-disabled', String(!done));
    card.claim.setAttribute('aria-label', done ? `Claim ${screwsText(card.order.reward)}` : `${screwsText(card.order.reward)} when done`);
    card.swap.hidden = done;
  }

  private onClaim(order: Order): void {
    const { game, sound, app } = this.deps;
    if (!game.claimOrder(order.id)) {
      sound.play('tock');
      return;
    }
    sound.play('unlock');
    showToast(app, `+${screwsText(order.reward)}! A new order is on the board.`, 3000);
  }

  private makeTile(item: BoostItemConfig): BoostTile {
    const root = el('div', `boost-tile ${item.kind}`);
    const note = el('span', 'boost-note');
    const label = el('span', 'buy-top');
    const button = boostButton(label, item);
    root.append(el('span', 'row-name', boostName(item)), el('span', 'row-meta', boostLength(item)), note, button);
    const tile: BoostTile = { item, root, note, button, label, confirmUntil: 0, last: '' };
    button.addEventListener('click', () => this.onBoost(tile));
    return tile;
  }

  private renderTile(state: GameState, tile: BoostTile, now: number): void {
    const item = tile.item;
    const block = boostBlock(state, item);
    if (tile.confirmUntil && (now > tile.confirmUntil || block !== null)) tile.confirmUntil = 0;
    const confirming = tile.confirmUntil > 0;
    const note =
      block === 'full'
        ? `Full: up to ${economy.boosts.maxActiveHours}h at a time`
        : block === 'no-income'
          ? 'Needs a technician at work'
          : item.kind === 'warp'
            ? `+${formatNumber(warpCoins(state, item.hours))} coins now`
            : `Everything earns ×${economy.boosts.incomeMultiplier}`;
    const key = `${block}|${confirming}|${note}`;
    if (key === tile.last) return;
    tile.last = key;
    tile.note.textContent = note;
    tile.label.textContent = confirming ? 'Sure?' : 'Buy';
    tile.button.classList.toggle('cant', block !== null);
    tile.button.classList.toggle('confirm', confirming);
    tile.button.setAttribute('aria-disabled', String(block !== null));
    tile.button.setAttribute(
      'aria-label',
      confirming ? `Tap again to spend ${screwsText(item.cost)} on ${boostName(item)}` : `${boostName(item)}, ${boostLength(item)}, for ${screwsText(item.cost)}`,
    );
  }

  /** First tap asks "Sure?", the second buys: screws are precious, a stray tap shouldn't spend them. */
  private onBoost(tile: BoostTile): void {
    const { game, sound, app } = this.deps;
    const state = game.state;
    const block = boostBlock(state, tile.item);
    if (block !== null) {
      sound.play('tock');
      if (block === 'screws') {
        const short = tile.item.cost - state.goldenScrews;
        showToast(app, `${short} more golden ${short === 1 ? 'screw' : 'screws'} needed. Orders and milestones bring more.`, 3000);
      }
      return;
    }
    const now = performance.now();
    if (tile.confirmUntil < now) {
      for (const t of this.tiles) t.confirmUntil = 0;
      tile.confirmUntil = now + CONFIRM_MS;
      sound.play('click');
      return;
    }
    tile.confirmUntil = 0;
    if (!game.buyBoost(tile.item.id)) sound.play('tock');
  }

  private onSwap(id: number): void {
    const { game, sound, app } = this.deps;
    if (!game.swapOrder(id)) {
      sound.play('tock');
      showToast(app, 'No other orders right now. More come as your shop grows.', 3000);
      return;
    }
    sound.play('click');
  }
}

/** The Buy button of a boost tile: "Buy" (or "Sure?") over its price in golden screws. */
function boostButton(label: HTMLElement, item: BoostItemConfig): HTMLButtonElement {
  const b = el('button', 'buy-btn boost-btn');
  b.type = 'button';
  const cost = el('span', 'buy-cost');
  cost.append(screwIcon('screw-sm'), document.createTextNode(String(item.cost)));
  b.append(label, cost);
  return b;
}
