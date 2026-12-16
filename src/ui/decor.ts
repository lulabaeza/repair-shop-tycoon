/**
 * The Decorate sheet (M12): spend golden screws on decorations for each open shop (a plant, a
 * poster, a pet, a coffee machine) and on whole-shop themes. Every row shows its bonus before
 * you buy. Two taps to buy ("Sure?"), like boosts: screws are precious.
 * Reads the game state; rebuilds its rows only when something visible changed.
 */
import type { SoundManager } from '../audio/sound';
import { economy, getLocation, type DecorItemConfig, type ThemeConfig } from '../core/config';
import { decorBlock, decorFor, themeBlock } from '../core/decor';
import type { Game } from '../core/game';
import { decorText, themeText, type DecorSlot } from '../data/decor';
import { button, el, openModal, type ModalHandle } from './modal';
import { screwIcon, screwsText } from './screws';
import { showToast } from './toast';

const SLOT_ICON: Readonly<Record<DecorSlot, string>> = { plant: '🌿', poster: '🖼️', pet: '🐈', coffee: '☕' };

/** "+3%" (bonuses are fractions in economy.json). */
export function percentText(bonus: number): string {
  return `+${Math.round(bonus * 1000) / 10}%`;
}

export interface DecorDeps {
  app: HTMLElement;
  game: Game;
  sound: SoundManager;
}

/** How long the "Sure?" second tap is offered. */
const CONFIRM_MS = 3000;

export class DecorSheet {
  private modal: ModalHandle | null = null;
  private balance: HTMLElement | null = null;
  private body: HTMLElement | null = null;
  /** The item waiting for its second tap (`decor:id` or `theme:id`) and until when (ms). */
  private confirm = { key: '', until: 0 };
  private last = { balance: '', body: '' };

  constructor(private readonly deps: DecorDeps) {}

  get isOpen(): boolean {
    return this.modal !== null;
  }

  open(): void {
    const modal = openModal(this.deps.app, {
      label: 'Decorate',
      onClose: () => {
        this.modal = null;
        this.confirm = { key: '', until: 0 };
        this.last = { balance: '', body: '' };
      },
    });
    this.modal = modal;
    const c = modal.card;
    c.classList.add('decor');
    const head = el('div', 'modal-head');
    const close = button('modal-close', '✕', () => {
      this.deps.sound.play('click');
      modal.close();
    });
    close.setAttribute('aria-label', 'Close decorate');
    head.append(el('h2', 'modal-title', 'Decorate'), close);
    this.balance = el('div', 'screw-balance');
    this.body = el('div', 'decor-body');
    c.append(head, el('p', 'modal-sub', 'Make the shop yours. Everything here stays when you sell to a chain.'), this.balance, this.body);
    this.update();
  }

  /** Called every frame; does nothing while the sheet is closed. */
  update(): void {
    if (!this.modal || !this.balance || !this.body) return;
    const { game } = this.deps;
    const state = game.state;
    if (this.confirm.key && performance.now() > this.confirm.until) this.confirm = { key: '', until: 0 };

    const balance = String(state.goldenScrews);
    if (balance !== this.last.balance) {
      this.last.balance = balance;
      this.balance.replaceChildren(
        screwIcon('screw-md'),
        el('span', 'screw-count', screwsText(state.goldenScrews)),
        el('span', 'screw-hint', 'Earned from orders and milestones. Decorations are yours for good.'),
      );
    }

    const key = [
      state.goldenScrews,
      state.theme,
      economy.decor.themes.map((t) => (state.themes[t.id] ? 1 : 0)).join(''),
      economy.decor.items.map((d) => (state.decor[d.id] ? 1 : 0)).join(''),
      economy.locations.map((l) => (state.locations[l.id]?.unlocked ? 1 : 0)).join(''),
      this.confirm.key,
    ].join('|');
    if (key === this.last.body) return;
    this.last.body = key;

    const nodes: HTMLElement[] = [el('h3', 'sheet-section', 'Shop theme')];
    const themes = el('div', 'decor-list');
    themes.append(...economy.decor.themes.map((t) => this.themeRow(t)));
    nodes.push(themes);
    for (const loc of economy.locations) {
      const open = state.locations[loc.id]?.unlocked === true;
      nodes.push(el('h3', 'sheet-section', loc.name));
      if (!open) {
        nodes.push(el('div', 'order-card empty', 'Open this shop to decorate it.'));
        continue;
      }
      const list = el('div', 'decor-list');
      list.append(...decorFor(loc.id).map((d) => this.itemRow(d)));
      nodes.push(list);
    }
    nodes.push(el('p', 'modal-note', 'Decorations add income at their own shop. A theme adds income everywhere, and you can switch themes any time for free.'));
    this.body.replaceChildren(...nodes);
  }

  private itemRow(item: DecorItemConfig): HTMLElement {
    const { game } = this.deps;
    const state = game.state;
    const text = decorText(item.id);
    const block = decorBlock(state, item);
    const owned = block === 'owned';
    const row = el('div', `decor-row${owned ? ' owned' : ''}`);
    const icon = el('span', 'decor-icon', SLOT_ICON[item.slot as DecorSlot] ?? '✨');
    icon.setAttribute('aria-hidden', 'true');
    const body = el('div', 'row-body');
    body.append(
      el('span', 'row-name', text.name),
      el('span', 'row-meta', `${percentText(item.incomeBonus)} income at ${getLocation(item.location).name}`),
      el('span', 'decor-flavor', text.flavor),
    );
    row.append(icon, body, owned ? this.placedButton('Placed') : this.buyButton(`decor:${item.id}`, item.cost, block, text.name, () => game.buyDecor(item.id), item.cost));
    return row;
  }

  private themeRow(theme: ThemeConfig): HTMLElement {
    const { game, sound } = this.deps;
    const state = game.state;
    const text = themeText(theme.id);
    const block = themeBlock(state, theme);
    const wearing = state.theme === theme.id;
    const row = el('div', `decor-row${wearing ? ' owned' : ''}`);
    const swatch = el('span', 'theme-swatch');
    swatch.style.background = `linear-gradient(135deg, #${text.wall.toString(16).padStart(6, '0')} 50%, #${text.floor.toString(16).padStart(6, '0')} 50%)`;
    swatch.setAttribute('aria-hidden', 'true');
    const body = el('div', 'row-body');
    body.append(
      el('span', 'row-name', text.name),
      el('span', 'row-meta', theme.incomeBonus > 0 ? `${percentText(theme.incomeBonus)} income everywhere` : 'No bonus'),
      el('span', 'decor-flavor', text.flavor),
    );
    let action: HTMLElement;
    if (wearing) action = this.placedButton('Wearing');
    else if (block === 'owned') {
      action = button('buy-btn', '', () => {
        if (game.wearTheme(theme.id)) sound.play('click');
      });
      action.append(el('span', 'buy-top', 'Wear'));
      action.setAttribute('aria-label', `Wear ${text.name}`);
    } else action = this.buyButton(`theme:${theme.id}`, theme.cost, block, text.name, () => game.buyTheme(theme.id), theme.cost);
    row.append(swatch, body, action);
    return row;
  }

  private placedButton(label: string): HTMLButtonElement {
    const b = el('button', 'buy-btn inert');
    b.type = 'button';
    b.disabled = true;
    b.append(el('span', 'buy-top', `${label} ✓`));
    return b;
  }

  /** Buy button: "Buy" over the price; the first tap asks "Sure?", the second buys. */
  private buyButton(key: string, cost: number, block: ReturnType<typeof decorBlock>, name: string, buy: () => boolean, price: number): HTMLButtonElement {
    const { sound, app, game } = this.deps;
    const confirming = this.confirm.key === key;
    const cant = block !== null;
    const b = el('button', `buy-btn${cant ? ' cant' : ''}${confirming ? ' confirm' : ''}`);
    b.type = 'button';
    const priceTag = el('span', 'buy-cost');
    priceTag.append(screwIcon('screw-sm'), document.createTextNode(String(price)));
    b.append(el('span', 'buy-top', confirming ? 'Sure?' : 'Buy'), priceTag);
    b.setAttribute('aria-disabled', String(cant));
    b.setAttribute('aria-label', confirming ? `Tap again to spend ${screwsText(cost)} on ${name}` : `${name}, for ${screwsText(cost)}`);
    b.addEventListener('click', () => {
      const state = game.state;
      if (cant && block === 'locked') {
        sound.play('tock');
        return;
      }
      if (state.goldenScrews < cost) {
        sound.play('tock');
        const short = cost - state.goldenScrews;
        showToast(app, `${short} more golden ${short === 1 ? 'screw' : 'screws'} needed. Orders and milestones bring more.`, 3000);
        return;
      }
      if (this.confirm.key !== key) {
        this.confirm = { key, until: performance.now() + CONFIRM_MS };
        sound.play('click');
        this.update();
        return;
      }
      this.confirm = { key: '', until: 0 };
      if (buy()) sound.play('unlock');
      else sound.play('tock');
      this.update();
    });
    return b;
  }
}
