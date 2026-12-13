/**
 * The order board sheet (M10): golden screws owned, up to three customer orders with progress,
 * Claim and Swap, and this run's milestones with personal bests. No deadlines anywhere.
 * Reads the game state; only touches the DOM when something visible changed.
 */
import type { SoundManager } from '../audio/sound';
import { economy, getDevice } from '../core/config';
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
  private last = { balance: '', board: '', milestones: '' };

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
        this.last = { balance: '', board: '', milestones: '' };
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
        el('span', 'screw-hint', 'Save them up: boosts are coming in the next update.'),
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
