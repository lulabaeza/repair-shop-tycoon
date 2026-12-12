/**
 * The map sheet: one card per location with its income, manager and a button to go there
 * or open it. Reads the game state; only touches the DOM when something visible changed.
 */
import type { SoundManager } from '../audio/sound';
import { economy, getLocation, type LocationConfig } from '../core/config';
import { canUnlockLocation, locationIncomePerSecond } from '../core/economy';
import { formatNumber } from '../core/format';
import type { Game } from '../core/game';
import { LOCATION_CONTENT } from '../data/devices';
import { button, el, openModal, type ModalHandle } from './modal';
import { pendingReputation } from '../core/prestige';
import { bonusText } from './sell';
import { showToast } from './toast';

export interface MapDeps {
  app: HTMLElement;
  game: Game;
  sound: SoundManager;
  displayedCoins: () => number;
  /** The panel's buy rules: only coins on the counter, soft "tock" otherwise. */
  buy: (cost: number, action: () => boolean, sound: 'unlock') => boolean;
  /** A new location has just opened and the player is there: celebrate. */
  onOpened: () => void;
  /** Open the "Sell to a chain" sheet. */
  openSell: () => void;
}

interface Card {
  location: LocationConfig;
  info: HTMLElement;
  button: HTMLButtonElement;
  last: string;
}

export class MapSheet {
  private modal: ModalHandle | null = null;
  private cards: Card[] = [];
  private sellInfo: HTMLElement | null = null;
  private sellLast = '';

  constructor(private readonly deps: MapDeps) {}

  open(): void {
    const modal = openModal(this.deps.app, {
      label: 'Map',
      onClose: () => {
        this.modal = null;
        this.cards = [];
      },
    });
    this.modal = modal;

    const head = el('div', 'modal-head');
    const close = button('modal-close', '✕', () => {
      this.deps.sound.play('click');
      modal.close();
    });
    close.setAttribute('aria-label', 'Close');
    head.append(el('h2', 'modal-title', 'Your shops'), close);
    modal.card.append(head);

    this.cards = economy.locations.map((location) => this.makeCard(location));

    // Where prestige happens: the chain's offer, at the bottom of the map.
    const sell = el('div', 'map-card sell-card');
    const art = el('span', 'map-art map-art-chain');
    art.setAttribute('aria-hidden', 'true');
    art.append(el('i', 'a'), el('i', 'b'), el('i', 'c'));
    const body = el('div', 'row-body');
    this.sellInfo = el('span', 'row-meta');
    body.append(el('span', 'row-name', 'Sell to a chain'), this.sellInfo);
    const b = button('buy-btn map-btn-go', 'See offer', () => {
      this.deps.sound.play('click');
      this.deps.openSell();
    });
    sell.append(art, body, b);
    modal.card.append(sell);
    this.sellLast = '';
    this.update();
  }

  private makeCard(location: LocationConfig): Card {
    const root = el('div', 'map-card');
    const art = el('span', `map-art map-art-${location.id}`);
    art.setAttribute('aria-hidden', 'true');
    art.append(el('i', 'a'), el('i', 'b'), el('i', 'c'));
    const body = el('div', 'row-body');
    const info = el('span', 'row-meta');
    body.append(el('span', 'row-name', location.name), info);
    const b = button('buy-btn map-btn-go', '', () => this.onButton(location));
    root.append(art, body, b);
    this.modal!.card.append(root);
    return { location, info, button: b, last: '' };
  }

  private onButton(location: LocationConfig): void {
    const { game, sound } = this.deps;
    const state = game.state;
    if (state.locations[location.id]?.unlocked) {
      if (game.travel(location.id)) {
        sound.play('whoosh');
        this.modal?.close();
      }
      return;
    }
    if (!canUnlockLocation(state, location.id)) return;
    if (!this.deps.buy(location.unlockCost, () => game.unlockLocation(location.id), 'unlock')) return;
    game.travel(location.id);
    this.modal?.close();
    this.deps.onOpened();
    showToast(this.deps.app, `The ${location.name.toLowerCase()} is open!`, 3000);
  }

  /** Called every frame; does nothing while the map is closed. */
  update(): void {
    if (!this.modal) return;
    const state = this.deps.game.state;
    const coins = this.deps.displayedCoins();

    if (this.sellInfo) {
      const pending = pendingReputation(state);
      const text = `★ ${formatNumber(state.reputation)} reputation (${bonusText(state.reputation)} income)${pending > 0 ? ` · +${pending} if you sell now` : ''}`;
      if (text !== this.sellLast) {
        this.sellLast = text;
        this.sellInfo.textContent = text;
      }
    }
    for (const card of this.cards) {
      const { id, unlockCost } = card.location;
      const open = state.locations[id]?.unlocked === true;
      const here = state.currentLocation === id;
      const buyable = canUnlockLocation(state, id);

      const info = open
        ? `+${formatNumber(locationIncomePerSecond(state, id), 1)}/s · ${state.managers[id] ? 'Manager on duty' : 'No manager yet'}`
        : (LOCATION_CONTENT[id]?.blurb ?? '');
      let label: string;
      let cls = 'buy-btn map-btn-go';
      if (here) {
        label = 'You’re here';
        cls += ' cant inert';
      } else if (open) {
        label = 'Go';
      } else if (buyable) {
        label = `Open · ${formatNumber(unlockCost)}`;
        if (coins < unlockCost) cls += ' cant';
      } else {
        const before = economy.locations[economy.locations.findIndex((l) => l.id === id) - 1]!;
        label = `Opens after the ${getLocation(before.id).name.toLowerCase()}`;
        cls += ' cant inert';
      }

      const key = `${info}|${label}|${cls}`;
      if (key === card.last) continue;
      card.last = key;
      card.info.textContent = info;
      card.button.textContent = label;
      card.button.className = cls;
      card.button.setAttribute('aria-disabled', String(cls.includes('cant')));
    }
  }
}
