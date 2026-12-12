/**
 * Bottom panel: the next goal, then the workbench (hire technicians / unlock devices),
 * the storefront, and tools. Plain HTML. Reads the game state every frame but only touches
 * the DOM when something visible changed. Unaffordable buttons look faded and do nothing
 * harmful when tapped (a soft "tock").
 */
import type { SoundManager } from '../audio/sound';
import type { BuyAmount } from '../core/actions';
import { economy } from '../core/config';
import {
  canUnlockDevice,
  deviceIncomePerSecond,
  managerCost,
  maxAffordableTechnicians,
  milestoneMultiplier,
  nextMilestone,
  technicianCost,
} from '../core/economy';
import { formatNumber } from '../core/format';
import type { Game } from '../core/game';
import { nextGoal } from '../core/goals';
import { DEVICE_CONTENT, TOOL_CONTENT } from '../data/devices';
import { showToast } from './toast';

type AmountChoice = 1 | 10 | 'max';

interface Cache {
  [key: string]: string;
}

function h<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = className;
  if (text) e.textContent = text;
  return e;
}

interface DeviceRow {
  id: string;
  root: HTMLElement;
  meta: HTMLElement;
  milestoneText: HTMLElement;
  milestoneBar: HTMLElement;
  button: HTMLButtonElement;
  buttonTop: HTMLElement;
  buttonCost: HTMLElement;
}

interface ManagerRow {
  id: string;
  root: HTMLElement;
  button: HTMLButtonElement;
  buttonTop: HTMLElement;
  buttonCost: HTMLElement;
}

interface ToolRow {
  id: string;
  root: HTMLElement;
  button: HTMLButtonElement;
  buttonCost: HTMLElement;
}

export class UpgradePanel {
  private amount: AmountChoice = 1;
  private readonly cache: Cache = {};
  private readonly goalText: HTMLElement;
  private readonly goalNumbers: HTMLElement;
  private readonly goalBar: HTMLElement;
  private readonly amountButtons: HTMLButtonElement[] = [];
  private readonly deviceRows: DeviceRow[] = [];
  private readonly toolRows: ToolRow[] = [];
  private readonly managerRows: ManagerRow[] = [];
  private readonly storeRow: HTMLElement;
  private readonly storeButton: HTMLButtonElement;

  constructor(
    private readonly app: HTMLElement,
    panel: HTMLElement,
    private readonly game: Game,
    private readonly sound: SoundManager,
    /** Coins as the player sees them (the HUD holds back coins still flying). */
    private readonly displayedCoins: () => number,
  ) {
    panel.replaceChildren();

    // Goal card.
    const goal = h('section', 'card goal');
    goal.setAttribute('aria-label', 'Next goal');
    const goalRow = h('div', 'goal-row');
    goalRow.append(h('span', 'goal-label', 'Next goal'));
    this.goalNumbers = h('span', 'goal-numbers');
    goalRow.append(this.goalNumbers);
    this.goalText = h('span', 'goal-text');
    const track = h('div', 'goal-track');
    this.goalBar = h('div', 'goal-bar');
    track.append(this.goalBar);
    goal.append(goalRow, this.goalText, track);
    panel.append(goal);

    // Workbench header with the x1 / x10 / Max toggle.
    const head = h('div', 'section-head');
    head.append(h('h2', 'section-title', 'Workbench'));
    const seg = h('div', 'segmented');
    seg.setAttribute('role', 'group');
    seg.setAttribute('aria-label', 'Hire amount');
    for (const [label, value] of [
      ['×1', 1],
      ['×10', 10],
      ['Max', 'max'],
    ] as const) {
      const b = h('button', 'seg-btn', label);
      b.type = 'button';
      b.addEventListener('click', () => {
        this.amount = value;
        this.sound.play('click');
        this.renderAmount();
      });
      b.dataset['value'] = String(value);
      this.amountButtons.push(b);
      seg.append(b);
    }
    head.append(seg);
    panel.append(head);

    // Device rows; the storefront row sits before the first storefront device.
    const list = h('div', 'rows');
    let storeRow: HTMLElement | null = null;
    let storeButton: HTMLButtonElement | null = null;
    for (const d of economy.devices) {
      if (d.location !== 'kitchen-table' && !storeRow) {
        const loc = economy.locations.find((l) => l.id === d.location)!;
        storeRow = h('div', 'row store-row');
        const icon = h('span', 'row-icon store-icon');
        icon.setAttribute('aria-hidden', 'true');
        const body = h('div', 'row-body');
        body.append(h('span', 'row-name', `Open the ${loc.name.toLowerCase()}`), h('span', 'row-meta', 'Room for laptops and game consoles.'));
        storeButton = this.makeButton('Open', formatNumber(loc.unlockCost));
        storeButton.addEventListener('click', () => this.buy(loc.unlockCost, () => this.game.unlockLocation(loc.id), 'unlock', `The ${loc.name.toLowerCase()} is open!`));
        storeRow.append(icon, body, storeButton);
        list.append(storeRow);
      }
      list.append(this.makeDeviceRow(d.id).root);
    }
    panel.append(list);
    this.storeRow = storeRow ?? h('div', 'row');
    this.storeButton = storeButton ?? h('button', 'buy-btn');

    // Managers: only for locations that have devices in this version.
    const managersHead = h('div', 'section-head');
    managersHead.append(h('h2', 'section-title', 'Managers'), h('span', 'section-note', 'Earn while you’re away'));
    panel.append(managersHead);
    const managers = h('div', 'rows');
    for (const l of economy.locations) {
      if (!economy.devices.some((d) => d.location === l.id)) continue;
      managers.append(this.makeManagerRow(l.id).root);
    }
    panel.append(managers);

    // Tools.
    const toolsHead = h('div', 'section-head');
    toolsHead.append(h('h2', 'section-title', 'Tools'), h('span', 'section-note', 'Faster repairs everywhere'));
    panel.append(toolsHead);
    const tools = h('div', 'rows');
    for (const t of economy.tools) tools.append(this.makeToolRow(t.id).root);
    panel.append(tools);

    panel.append(h('p', 'hint', 'Tap a technician to help out: their bench works twice as fast while you tap.'));
    this.renderAmount();
  }

  private makeButton(top: string, cost: string): HTMLButtonElement {
    const b = h('button', 'buy-btn');
    b.type = 'button';
    const t = h('span', 'buy-top', top);
    const c = h('span', 'buy-cost');
    c.append(h('span', 'coin coin-sm'), document.createTextNode(cost));
    b.append(t, c);
    return b;
  }

  private makeDeviceRow(id: string): DeviceRow {
    const d = economy.devices.find((x) => x.id === id)!;
    const content = DEVICE_CONTENT[id];
    const root = h('div', 'row');
    const icon = h('span', 'row-icon');
    icon.style.background = content?.color ?? '#7C8FB0';
    icon.setAttribute('aria-hidden', 'true');
    const body = h('div', 'row-body');
    const meta = h('span', 'row-meta');
    const ms = h('div', 'milestone');
    const msTrack = h('div', 'milestone-track');
    const msBar = h('div', 'milestone-bar');
    msTrack.append(msBar);
    const msText = h('span', 'milestone-text');
    ms.append(msTrack, msText);
    body.append(h('span', 'row-name', d.name), meta, ms);
    const button = this.makeButton('Hire', '');
    button.addEventListener('click', () => this.onDeviceButton(id));
    root.append(icon, body, button);
    const row: DeviceRow = {
      id,
      root,
      meta,
      milestoneText: msText,
      milestoneBar: msBar,
      button,
      buttonTop: button.querySelector('.buy-top')!,
      buttonCost: button.querySelector('.buy-cost')!,
    };
    this.deviceRows.push(row);
    return row;
  }

  private makeManagerRow(id: string): ManagerRow {
    const l = economy.locations.find((x) => x.id === id)!;
    const root = h('div', 'row');
    const icon = h('span', 'row-icon manager-icon');
    icon.setAttribute('aria-hidden', 'true');
    const body = h('div', 'row-body');
    body.append(
      h('span', 'row-name', `${l.name} manager`),
      h('span', 'row-meta', `Keeps the ${l.name.toLowerCase()} earning while the game is closed.`),
    );
    const cost = managerCost(id);
    const button = this.makeButton('Hire', formatNumber(cost));
    button.addEventListener('click', () => {
      if (this.game.state.managers[id]) return;
      this.buy(cost, () => this.game.hireManager(id), 'unlock', `Your ${l.name.toLowerCase()} manager is on duty.`);
    });
    root.append(icon, body, button);
    const row: ManagerRow = {
      id,
      root,
      button,
      buttonTop: button.querySelector('.buy-top')!,
      buttonCost: button.querySelector('.buy-cost')!,
    };
    this.managerRows.push(row);
    return row;
  }

  private makeToolRow(id: string): ToolRow {
    const t = economy.tools.find((x) => x.id === id)!;
    const root = h('div', 'row');
    const icon = h('span', 'row-icon tool-icon');
    icon.setAttribute('aria-hidden', 'true');
    const body = h('div', 'row-body');
    body.append(
      h('span', 'row-name', t.name),
      h('span', 'row-meta', `${TOOL_CONTENT[id]?.blurb ?? ''} ×${t.multiplier} income.`),
    );
    const button = this.makeButton('Buy', formatNumber(t.cost));
    button.addEventListener('click', () => this.buy(t.cost, () => this.game.buyTool(id), 'buy'));
    root.append(icon, body, button);
    const row: ToolRow = { id, root, button, buttonCost: button.querySelector('.buy-cost')! };
    this.toolRows.push(row);
    return row;
  }

  // ---------- actions ----------

  private hireAmount(id: string): { n: number; cost: number } {
    const owned = this.game.state.devices[id]?.technicians ?? 0;
    if (this.amount === 'max') {
      const n = Math.max(1, maxAffordableTechnicians(id, owned, this.displayedCoins()));
      return { n, cost: technicianCost(id, owned, n) };
    }
    return { n: this.amount, cost: technicianCost(id, owned, this.amount) };
  }

  private onDeviceButton(id: string): void {
    const ds = this.game.state.devices[id];
    const d = economy.devices.find((x) => x.id === id)!;
    if (!ds?.unlocked) {
      this.buy(d.unlockCost, () => this.game.unlockDevice(id), 'unlock', `${d.name} unlocked! Customers bring them now.`);
      return;
    }
    const { n, cost } = this.hireAmount(id);
    const amount: BuyAmount = this.amount === 'max' ? n : this.amount;
    this.buy(cost, () => this.game.hire(id, amount), 'buy');
  }

  /**
   * Try a purchase costing `cost`. Coins still flying to the counter aren't spendable yet,
   * so what the buttons show and what a tap does always agree.
   */
  private buy(cost: number, action: () => boolean, sound: 'buy' | 'unlock', toast?: string): void {
    if (cost > this.displayedCoins() || !action()) {
      this.sound.play('tock');
      return;
    }
    this.sound.play(sound);
    if (toast) showToast(this.app, toast, 3000);
  }

  private renderAmount(): void {
    for (const b of this.amountButtons) {
      const on = b.dataset['value'] === String(this.amount);
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    }
    for (const k of Object.keys(this.cache)) delete this.cache[k];
  }

  // ---------- per frame ----------

  private set(key: string, apply: (v: string) => void, value: string): void {
    if (this.cache[key] === value) return;
    this.cache[key] = value;
    apply(value);
  }

  update(): void {
    const state = this.game.state;
    const coins = this.displayedCoins();

    // Goal.
    const goal = nextGoal(state);
    this.set('goal', (v) => (this.goalText.textContent = v), goal.label);
    if (goal.kind === 'done') {
      this.set('goalNum', (v) => (this.goalNumbers.textContent = v), '');
      this.set('goalBar', (v) => (this.goalBar.style.width = v), '100%');
    } else {
      const ready = coins >= goal.cost;
      this.set('goalNum', (v) => (this.goalNumbers.textContent = v), ready ? 'Ready!' : `${formatNumber(coins)} / ${formatNumber(goal.cost)}`);
      this.set('goalBar', (v) => (this.goalBar.style.width = v), `${Math.min(100, (coins / goal.cost) * 100).toFixed(1)}%`);
    }

    // Storefront.
    const store = economy.locations.find((l) => l.id === 'storefront');
    if (store) {
      const open = state.locations[store.id]?.unlocked === true;
      this.set('storeHidden', (v) => (this.storeRow.hidden = v === '1'), open ? '1' : '0');
      if (!open) this.setAffordable('store', this.storeButton, coins >= store.unlockCost);
    }

    // Devices.
    for (const row of this.deviceRows) {
      const d = economy.devices.find((x) => x.id === row.id)!;
      const ds = state.devices[row.id]!;
      const k = row.id;
      if (!ds.unlocked) {
        const needsLocation = !canUnlockDevice(state, row.id);
        this.set(`${k}:locked`, (v) => row.root.classList.toggle('locked', v === '1'), '1');
        this.set(`${k}:meta`, (v) => (row.meta.textContent = v), DEVICE_CONTENT[row.id]?.blurb ?? '');
        this.set(`${k}:ms`, (v) => (row.milestoneText.parentElement!.hidden = v === '1'), '1');
        if (needsLocation) {
          this.set(`${k}:top`, (v) => (row.buttonTop.textContent = v), 'Needs the');
          this.setCost(`${k}:cost`, row.buttonCost, 'storefront', false);
          this.setAffordable(k, row.button, false, true);
        } else {
          this.set(`${k}:top`, (v) => (row.buttonTop.textContent = v), 'Unlock');
          this.setCost(`${k}:cost`, row.buttonCost, formatNumber(d.unlockCost), true);
          this.setAffordable(k, row.button, coins >= d.unlockCost);
        }
        continue;
      }
      this.set(`${k}:locked`, (v) => row.root.classList.toggle('locked', v === '1'), '0');
      const income = deviceIncomePerSecond(state, row.id);
      const speed = milestoneMultiplier(ds.technicians);
      this.set(
        `${k}:meta`,
        (v) => (row.meta.textContent = v),
        ds.technicians === 0
          ? 'No technicians yet. Hire one to earn while you relax.'
          : `${ds.technicians} ${ds.technicians === 1 ? 'technician' : 'technicians'} · ${formatNumber(income, 1)}/s${speed > 1 ? ` · ×${speed} speed` : ''}`,
      );
      const next = nextMilestone(ds.technicians);
      this.set(`${k}:ms`, (v) => (row.milestoneText.parentElement!.hidden = v === '1'), next === null ? '1' : '0');
      if (next !== null) {
        const prev = [...economy.global.milestoneThresholds].reverse().find((t) => t <= ds.technicians) ?? 0;
        this.set(`${k}:msText`, (v) => (row.milestoneText.textContent = v), `${ds.technicians}/${next} → ×2 speed`);
        this.set(`${k}:msBar`, (v) => (row.milestoneBar.style.width = v), `${(((ds.technicians - prev) / (next - prev)) * 100).toFixed(1)}%`);
      }
      const { n, cost } = this.hireAmount(row.id);
      this.set(`${k}:top`, (v) => (row.buttonTop.textContent = v), n === 1 ? 'Hire' : `Hire ×${n}`);
      this.setCost(`${k}:cost`, row.buttonCost, formatNumber(cost), true);
      this.setAffordable(k, row.button, coins >= cost);
    }

    // Managers.
    for (const row of this.managerRows) {
      const k = `mgr:${row.id}`;
      const hired = state.managers[row.id] === true;
      const open = state.locations[row.id]?.unlocked === true;
      this.set(`${k}:owned`, (v) => row.root.classList.toggle('owned', v === '1'), hired ? '1' : '0');
      this.set(`${k}:locked`, (v) => row.root.classList.toggle('locked', v === '1'), open ? '0' : '1');
      if (hired) {
        this.set(`${k}:top`, (v) => (row.buttonTop.textContent = v), 'On duty');
        this.setCost(`${k}:cost`, row.buttonCost, '✓', false);
        this.setAffordable(k, row.button, false, true);
      } else if (!open) {
        this.set(`${k}:top`, (v) => (row.buttonTop.textContent = v), 'Open it');
        this.setCost(`${k}:cost`, row.buttonCost, 'first', false);
        this.setAffordable(k, row.button, false, true);
      } else {
        const cost = managerCost(row.id);
        this.set(`${k}:top`, (v) => (row.buttonTop.textContent = v), 'Hire');
        this.setCost(`${k}:cost`, row.buttonCost, formatNumber(cost), true);
        this.setAffordable(k, row.button, coins >= cost);
      }
    }

    // Tools.
    for (const row of this.toolRows) {
      const t = economy.tools.find((x) => x.id === row.id)!;
      const owned = state.tools[row.id] === true;
      this.set(`tool:${row.id}:owned`, (v) => row.root.classList.toggle('owned', v === '1'), owned ? '1' : '0');
      if (owned) {
        this.set(`tool:${row.id}:top`, (v) => (row.button.querySelector('.buy-top')!.textContent = v), 'Owned');
        this.setCost(`tool:${row.id}:cost`, row.buttonCost, '✓', false);
        this.setAffordable(`tool:${row.id}`, row.button, false, true);
      } else {
        this.setAffordable(`tool:${row.id}`, row.button, coins >= t.cost);
      }
    }
  }

  private setCost(key: string, el: HTMLElement, text: string, withCoin: boolean): void {
    this.set(
      key,
      () => {
        el.replaceChildren();
        if (withCoin) {
          const coin = document.createElement('span');
          coin.className = 'coin coin-sm';
          el.append(coin);
        }
        el.append(document.createTextNode(text));
      },
      `${withCoin ? 'c' : ''}${text}`,
    );
  }

  private setAffordable(key: string, button: HTMLButtonElement, affordable: boolean, inert = false): void {
    this.set(
      `${key}:aff`,
      () => {
        button.classList.toggle('cant', !affordable);
        button.classList.toggle('inert', inert);
        button.setAttribute('aria-disabled', String(!affordable));
      },
      `${affordable}${inert}`,
    );
  }
}
