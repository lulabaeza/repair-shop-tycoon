/**
 * HTML HUD: coin counter with income per second, and the mute button (top).
 * Shows state; never owns it. Coins paid by a repair are held back from the counter
 * until the flying coins land on it.
 */
import type { PointData } from 'pixi.js';
import type { SoundManager } from '../audio/sound';
import { totalIncomePerSecond } from '../core/economy';
import { formatNumber } from '../core/format';
import type { Game } from '../core/game';
import type { CoinSink } from '../render/repairCloseup';

const SPEAKER_ON = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>`;
const GEAR = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>`;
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
  private readonly rateValue: HTMLElement;
  private last = { coins: '', rate: '' };

  constructor(
    private readonly app: HTMLElement,
    hud: HTMLElement,
    private readonly game: Game,
    private readonly sound: SoundManager,
    private readonly onSettings: () => void,
  ) {
    hud.innerHTML = `
      <div class="coin-pill" role="status" aria-label="Coins">
        <span class="coin" aria-hidden="true"></span>
        <span class="coin-text">
          <span class="coins-value">0</span>
          <span class="rate-value"></span>
        </span>
      </div>
      <div class="hud-buttons">
        <button class="icon-btn mute-btn" type="button" aria-label="Sound on" aria-pressed="true"></button>
        <button class="icon-btn settings-btn" type="button" aria-label="Settings">${GEAR}</button>
      </div>
    `;
    this.coinPill = el(hud, '.coin-pill');
    this.coinsValue = el(hud, '.coins-value');
    this.coinIcon = el(hud, '.coin');
    this.muteButton = el<HTMLButtonElement>(hud, '.mute-btn');
    el<HTMLButtonElement>(hud, '.settings-btn').addEventListener('click', () => this.onSettings());
    this.rateValue = el(hud, '.rate-value');

    this.renderMute();
    this.muteButton.addEventListener('click', () => {
      this.sound.setMuted(!this.sound.muted);
      this.renderMute();
    });
    this.game.on((e) => {
      if (e.type === 'paid') this.held += e.amount;
      // Offline earnings wait in the welcome-back modal until collected.
      if (e.type === 'offline' && e.result.earned > 0) this.held += e.result.earned;
    });
  }

  /** Re-read the sound setting (changed in Settings). */
  renderMute(): void {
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
    this.set('coins', this.coinsValue, formatNumber(this.displayedCoins));
    const boosted = this.game.boost && this.game.boost.remaining > 0 ? this.game.boost.deviceId : null;
    const rate = totalIncomePerSecond(this.game.state, boosted);
    this.set('rate', this.rateValue, rate > 0 ? `+${formatNumber(rate, 1)}/s` : '');
  }

  private set(key: 'coins' | 'rate', node: HTMLElement, text: string): void {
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

  /** Release a specific held amount (e.g. offline coins credited without a modal). */
  releaseAmount(amount: number): void {
    this.held = Math.max(0, this.held - amount);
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
