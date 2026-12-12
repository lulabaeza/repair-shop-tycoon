/**
 * HTML HUD: coin counter (top), mute button, and the "Next goal" panel (bottom).
 * Shows state; never owns it. Coins paid by a repair are held back from the counter
 * until the flying coins land on it.
 */
import type { PointData } from 'pixi.js';
import type { SoundManager } from '../audio/sound';
import { economy } from '../core/config';
import { formatNumber } from '../core/format';
import type { Game } from '../core/game';
import type { CoinSink } from '../render/repairCloseup';

const SPEAKER_ON = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>`;
const SPEAKER_OFF = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16.5 9.5l5 5M21.5 9.5l-5 5" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>`;

function el<T extends HTMLElement>(root: ParentNode, selector: string): T {
  const found = root.querySelector<T>(selector);
  if (!found) throw new Error(`HUD element ${selector} missing`);
  return found;
}

export class Hud implements CoinSink {
  private held = 0;
  private readonly coinsValue: HTMLElement;
  private readonly coinIcon: HTMLElement;
  private readonly coinPill: HTMLElement;
  private readonly muteButton: HTMLButtonElement;
  private readonly goalText: HTMLElement;
  private readonly goalNumbers: HTMLElement;
  private readonly goalBar: HTMLElement;
  private last = { coins: '', goal: '', numbers: '', bar: '' };

  constructor(
    private readonly app: HTMLElement,
    hud: HTMLElement,
    panel: HTMLElement,
    private readonly game: Game,
    private readonly sound: SoundManager,
  ) {
    hud.innerHTML = `
      <div class="coin-pill" role="status" aria-label="Coins">
        <span class="coin" aria-hidden="true"></span>
        <span class="coins-value">0</span>
      </div>
      <button class="icon-btn" type="button" aria-label="Sound on" aria-pressed="true"></button>
    `;
    panel.innerHTML = `
      <section class="card goal" aria-label="Next goal">
        <div class="goal-row">
          <span class="goal-label">Next goal</span>
          <span class="goal-numbers"></span>
        </div>
        <span class="goal-text"></span>
        <div class="goal-track" aria-hidden="true"><div class="goal-bar"></div></div>
      </section>
      <p class="hint">Tap the kitchen table when a customer is waiting.</p>
    `;
    this.coinPill = el(hud, '.coin-pill');
    this.coinsValue = el(hud, '.coins-value');
    this.coinIcon = el(hud, '.coin');
    this.muteButton = el<HTMLButtonElement>(hud, '.icon-btn');
    this.goalText = el(panel, '.goal-text');
    this.goalNumbers = el(panel, '.goal-numbers');
    this.goalBar = el(panel, '.goal-bar');

    this.renderMute();
    this.muteButton.addEventListener('click', () => {
      this.sound.setMuted(!this.sound.muted);
      this.renderMute();
    });
    this.game.on((e) => {
      if (e.type === 'paid') this.held += e.amount;
    });
  }

  private renderMute(): void {
    const on = !this.sound.muted;
    this.muteButton.innerHTML = on ? SPEAKER_ON : SPEAKER_OFF;
    this.muteButton.setAttribute('aria-label', on ? 'Sound on' : 'Sound off');
    this.muteButton.setAttribute('aria-pressed', String(on));
  }

  /** Coins as shown: the real amount minus coins still flying to the counter. */
  get displayedCoins(): number {
    return Math.max(0, this.game.state.coins - this.held);
  }

  update(): void {
    const coins = this.displayedCoins;
    this.set('coins', this.coinsValue, formatNumber(coins));

    const next = economy.devices.find((d) => d.unlockCost > 0 && !this.game.state.devices[d.id]?.unlocked);
    if (next) {
      this.set('goal', this.goalText, `Unlock the ${next.name.toLowerCase()}`);
      this.set('numbers', this.goalNumbers, `${formatNumber(coins)} / ${formatNumber(next.unlockCost)}`);
      const pct = `${Math.min(100, (coins / next.unlockCost) * 100).toFixed(1)}%`;
      if (pct !== this.last.bar) {
        this.last.bar = pct;
        this.goalBar.style.width = pct;
      }
    } else {
      this.set('goal', this.goalText, 'Every device unlocked!');
      this.set('numbers', this.goalNumbers, '');
    }
  }

  private set(key: 'coins' | 'goal' | 'numbers', node: HTMLElement, text: string): void {
    if (this.last[key] === text) return;
    this.last[key] = text;
    node.textContent = text;
  }

  setCloseupMode(on: boolean): void {
    this.app.classList.toggle('closeup', on);
  }

  // ---------- CoinSink ----------

  coinTarget(): PointData {
    const r = this.coinIcon.getBoundingClientRect();
    const a = this.app.getBoundingClientRect();
    return { x: r.left + r.width / 2 - a.left, y: r.top + r.height / 2 - a.top };
  }

  releaseShare(coinsLeft: number): void {
    if (coinsLeft <= 1) this.held = 0;
    else this.held -= this.held / coinsLeft;
  }

  releaseAll(): void {
    this.held = 0;
  }

  bump(): void {
    this.coinPill.classList.remove('bump');
    void this.coinPill.offsetWidth; // restart the animation
    this.coinPill.classList.add('bump');
  }
}
