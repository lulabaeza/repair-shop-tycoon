/**
 * "Sell to a chain" sheet: the reputation you have, what a sale would add, what you keep and
 * what starts over, and a Sell button that asks once more inside the sheet before resetting.
 * Selling is never pushed: the sheet says when a sale would be a great one, nothing more.
 */
import type { SoundManager } from '../audio/sound';
import { economy } from '../core/config';
import { formatNumber } from '../core/format';
import type { Game } from '../core/game';
import { canSell, earningsToNextPoint, pendingReputation, suggestedGain } from '../core/prestige';
import { button, el, openModal, type ModalHandle } from './modal';

export interface SellDeps {
  app: HTMLElement;
  game: Game;
  sound: SoundManager;
  /** The sale went through and a new run started. */
  onSold: (gained: number, reputation: number) => void;
}

/** "+96%": the income bonus `points` reputation gives. */
export function bonusText(points: number): string {
  return `+${formatNumber(Math.round(points * economy.prestige.incomeBonusPerPoint * 100))}%`;
}

export class SellSheet {
  private modal: ModalHandle | null = null;
  private nodes: { now: HTMLElement; nowBonus: HTMLElement; after: HTMLElement; afterBonus: HTMLElement; advice: HTMLElement; next: HTMLElement; sell: HTMLButtonElement } | null =
    null;
  private confirming = false;
  private last = '';

  constructor(private readonly deps: SellDeps) {}

  open(): void {
    const modal = openModal(this.deps.app, {
      label: 'Sell to a chain',
      onClose: () => {
        this.modal = null;
        this.nodes = null;
      },
    });
    this.modal = modal;
    this.confirming = false;
    this.last = '';
    const c = modal.card;
    c.classList.add('sell');

    const head = el('div', 'modal-head');
    const close = button('modal-close', '✕', () => {
      this.deps.sound.play('click');
      modal.close();
    });
    close.setAttribute('aria-label', 'Close');
    head.append(el('h2', 'modal-title', 'Sell to a chain'), close);
    c.append(
      head,
      el('p', 'modal-text small', 'A big repair chain wants to buy your shops. You’d start over at the kitchen table, and your good name comes with you: every point of reputation adds income to everything, for good.'),
    );

    const stats = el('div', 'welcome-stats');
    const stat = (label: string) => {
      const box = el('div', 'welcome-stat rep');
      const value = el('span', 'stat-value');
      const bonus = el('span', 'stat-bonus');
      box.append(el('span', 'stat-label', label), value, bonus);
      stats.append(box);
      return { value, bonus };
    };
    const now = stat('Reputation now');
    const after = stat('After selling');
    c.append(stats);

    const advice = el('p', 'modal-note sell-advice');
    const next = el('p', 'modal-note');
    c.append(advice, next);

    const keep = el('div', 'sell-lists');
    keep.append(
      el('p', 'modal-text small', '✓ You keep: reputation, gadgets and parts.'),
      el('p', 'modal-text small', '↺ You start over: coins, shops, technicians, managers and tools.'),
    );
    c.append(keep);

    const sell = button('modal-btn primary sell-btn', '', () => this.onSell());
    c.append(sell);
    this.nodes = { now: now.value, nowBonus: now.bonus, after: after.value, afterBonus: after.bonus, advice, next, sell };
    this.update();
  }

  private onSell(): void {
    const { game, sound } = this.deps;
    if (!canSell(game.state)) {
      sound.play('tock');
      return;
    }
    if (this.confirming) return;
    sound.play('click');
    this.showConfirm();
  }

  /** Swap the Sell button for "Sell and start over?" with two choices. */
  private showConfirm(): void {
    const n = this.nodes!;
    this.confirming = true;
    const box = el('div', 'sell-confirm');
    box.append(el('p', 'modal-text', 'Sell and start over at the kitchen table?'));
    const row = el('div', 'modal-actions');
    row.append(
      button('modal-btn', 'Keep playing', () => {
        this.deps.sound.play('click');
        this.confirming = false;
        box.replaceWith(n.sell);
      }),
      button('modal-btn primary', 'Sell', () => {
        const gained = pendingReputation(this.deps.game.state);
        if (!this.deps.game.sell()) {
          this.deps.sound.play('tock');
          return;
        }
        this.modal?.close();
        this.deps.onSold(gained, this.deps.game.state.reputation);
      }),
    );
    box.append(row);
    n.sell.replaceWith(box);
  }

  /** Called every frame; does nothing while the sheet is closed. */
  update(): void {
    if (!this.modal || !this.nodes) return;
    const state = this.deps.game.state;
    const pending = pendingReputation(state);
    const suggested = suggestedGain(state);
    const sellable = canSell(state);
    const toNext = earningsToNextPoint(state);
    const key = `${state.reputation}|${pending}|${suggested}|${sellable}|${formatNumber(toNext)}`;
    if (key === this.last) return;
    this.last = key;
    const n = this.nodes;
    n.now.textContent = `★ ${formatNumber(state.reputation)}`;
    n.nowBonus.textContent = `${bonusText(state.reputation)} income`;
    n.after.textContent = `★ ${formatNumber(state.reputation + pending)}`;
    n.afterBonus.textContent = `${bonusText(state.reputation + pending)} income`;
    n.advice.textContent = !sellable
      ? 'Nobody buys a shop without a name yet. Keep growing!'
      : pending >= suggested
        ? 'This is a great time to sell.'
        : `Chains pay more for a bigger business: around +${suggested} reputation is a great time to sell. Selling now is fine too.`;
    n.next.textContent = `Next reputation point after ${formatNumber(toNext)} more coins earned.`;
    n.sell.textContent = sellable ? `Sell for +${pending} reputation` : 'Not for sale yet';
    n.sell.classList.toggle('cant', !sellable);
    n.sell.setAttribute('aria-disabled', String(!sellable));
  }
}
