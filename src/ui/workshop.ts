/**
 * The workshop sheet: the parts shelf and one card per gadget, with its recipe, what it does,
 * how much income it adds right now, and a Build button. Reads the game state; only touches
 * the DOM when something visible changed.
 */
import type { SoundManager } from '../audio/sound';
import { economy, getDevice, type GadgetConfig } from '../core/config';
import { totalIncomePerSecond } from '../core/economy';
import { formatNumber } from '../core/format';
import type { Game } from '../core/game';
import type { GameState } from '../core/state';
import { autoTapDevice, canCraft, craftGadget } from '../core/workshop';
import { GADGET_CONTENT, PART_CONTENT } from '../data/workshop';
import { button, el, openModal, type ModalHandle } from './modal';
import { showToast } from './toast';

export interface WorkshopDeps {
  app: HTMLElement;
  game: Game;
  sound: SoundManager;
  /** A gadget was just built (celebrate in the scene). */
  onBuilt: () => void;
}

interface Card {
  gadget: GadgetConfig;
  root: HTMLElement;
  gain: HTMLElement;
  chips: { part: string; need: number; node: HTMLElement }[];
  button: HTMLButtonElement;
  last: string;
}

/** What a gadget does, in a few words. */
export function gadgetEffectText(g: GadgetConfig): string {
  switch (g.effect.kind) {
    case 'device':
      return `${getDevice(g.effect.device).name} income ×${g.effect.multiplier}`;
    case 'all':
      return `All income ×${g.effect.multiplier}`;
    case 'auto-tap':
      return 'Keeps your best bench at 2x while you’re in the shop';
  }
}

/** Income per second as it runs right now: the robot's bench boosted, if there's a robot. */
function liveIncome(state: GameState): number {
  return totalIncomePerSecond(state, autoTapDevice(state));
}

/** Extra coins per second building this gadget would give right now (0 if it needs a device you don't have). */
export function gadgetGain(state: GameState, g: GadgetConfig): number {
  const after = craftGadget({ ...state, parts: { ...state.parts, ...g.recipe } }, g.id);
  return Math.max(0, liveIncome(after) - liveIncome(state));
}

/** Small CSS illustration of a part. */
export function partIcon(partId: string): HTMLElement {
  const c = PART_CONTENT[partId];
  const icon = el('span', `part-icon part-${c?.shape ?? 'chip'}`);
  icon.style.setProperty('--part', c?.color ?? '#F2C14E');
  icon.setAttribute('aria-hidden', 'true');
  return icon;
}

export class WorkshopSheet {
  private modal: ModalHandle | null = null;
  private cards: Card[] = [];
  private shelf: { part: string; count: HTMLElement; root: HTMLElement; last: string }[] = [];

  constructor(private readonly deps: WorkshopDeps) {}

  open(): void {
    const modal = openModal(this.deps.app, {
      label: 'Workshop',
      onClose: () => {
        this.modal = null;
        this.cards = [];
        this.shelf = [];
      },
    });
    this.modal = modal;
    modal.card.classList.add('workshop');

    const head = el('div', 'modal-head');
    const close = button('modal-close', '✕', () => {
      this.deps.sound.play('click');
      modal.close();
    });
    close.setAttribute('aria-label', 'Close');
    head.append(el('h2', 'modal-title', 'Workshop'), close);
    modal.card.append(head, el('p', 'modal-sub', 'Repairs leave parts behind. Build gadgets that keep helping, for good.'));

    const shelf = el('div', 'parts-shelf');
    shelf.setAttribute('aria-label', 'Parts');
    for (const p of economy.salvage.parts) {
      const root = el('div', `shelf-part${p.rare ? ' rare' : ''}`);
      const count = el('span', 'shelf-count', '0');
      root.append(partIcon(p.id), count, el('span', 'shelf-name', p.name));
      shelf.append(root);
      this.shelf.push({ part: p.id, count, root, last: '' });
    }
    modal.card.append(shelf);
    modal.card.append(
      el('p', 'modal-note', 'Benches with a technician set a part aside every few minutes. Hand repairs sometimes find one, and only they find vintage chips.'),
    );

    this.cards = economy.gadgets.map((g) => this.makeCard(g));
    this.update();
  }

  private makeCard(g: GadgetConfig): Card {
    const content = GADGET_CONTENT[g.id];
    const root = el('div', 'gadget-card');
    const icon = el('span', 'row-icon gadget-icon');
    icon.style.background = content?.color ?? '#F2C14E';
    icon.setAttribute('aria-hidden', 'true');
    const body = el('div', 'row-body');
    const effect = el('span', 'gadget-effect', gadgetEffectText(g));
    const gain = el('span', 'gadget-gain');
    const recipe = el('div', 'recipe');
    const chips = Object.entries(g.recipe).map(([part, need]) => {
      const node = el('span', 'recipe-chip');
      recipe.append(node);
      return { part, need, node };
    });
    body.append(el('span', 'row-name', g.name), el('span', 'row-meta', content?.blurb ?? ''), effect, gain, recipe);
    const b = button('buy-btn gadget-btn', 'Build', () => this.onBuild(g));
    root.append(icon, body, b);
    this.modal!.card.append(root);
    return { gadget: g, root, gain, chips, button: b, last: '' };
  }

  private onBuild(g: GadgetConfig): void {
    const { game, sound, app } = this.deps;
    if (game.state.gadgets[g.id]) return;
    if (!game.craft(g.id)) {
      sound.play('tock');
      return;
    }
    sound.play('unlock');
    showToast(app, `${g.name} built! ${gadgetEffectText(g)}.`, 3500);
    this.deps.onBuilt();
    this.update();
  }

  /** Called every frame; does nothing while the workshop is closed. */
  update(): void {
    if (!this.modal) return;
    const state = this.deps.game.state;
    for (const s of this.shelf) {
      const n = String(state.parts[s.part] ?? 0);
      if (n === s.last) continue;
      s.last = n;
      s.count.textContent = n;
      s.root.classList.toggle('empty', n === '0');
    }
    for (const card of this.cards) {
      const g = card.gadget;
      const built = state.gadgets[g.id] === true;
      const ready = canCraft(state, g.id);
      const gain = built ? 0 : gadgetGain(state, g);
      const gainText = built
        ? 'Built and working'
        : gain > 0
          ? `+${formatNumber(gain, 1)}/s right now`
          : g.effect.kind === 'device' && !state.devices[g.effect.device]?.unlocked
            ? `Helps once the ${getDevice(g.effect.device).name.toLowerCase()} is unlocked`
            : g.effect.kind === 'auto-tap'
              ? 'Helps once a bench has a technician'
              : '';
      const chipText = card.chips.map((c) => `${Math.min(state.parts[c.part] ?? 0, c.need)}/${c.need}`).join(',');
      const key = `${built}|${ready}|${gainText}|${chipText}`;
      if (key === card.last) continue;
      card.last = key;
      card.root.classList.toggle('owned', built);
      card.gain.textContent = gainText;
      card.gain.hidden = gainText === '';
      for (const c of card.chips) {
        const have = state.parts[c.part] ?? 0;
        c.node.replaceChildren(partIcon(c.part), document.createTextNode(built ? `${c.need}` : `${Math.min(have, c.need)}/${c.need}`));
        c.node.classList.toggle('done', built || have >= c.need);
        c.node.title = PART_CONTENT[c.part]?.singular ?? c.part;
      }
      card.button.textContent = built ? 'Built ✓' : 'Build';
      card.button.className = `buy-btn gadget-btn${built ? ' cant inert' : ready ? '' : ' cant'}`;
      card.button.setAttribute('aria-disabled', String(built || !ready));
    }
  }
}
