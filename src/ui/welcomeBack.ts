/**
 * "While you were away" modal: time away, repairs done, coins earned, and a Collect button
 * that flies coins to the counter. With no manager yet, a friendly tip instead (no guilt,
 * nothing lost that the player was promised).
 */
import type { SoundManager } from '../audio/sound';
import { formatDuration, formatNumber } from '../core/format';
import type { OfflineResult } from '../core/offline';
import { button, el, openModal } from './modal';
import { screwIcon, screwsText } from './screws';

/** Shorter absences are credited silently. */
export const WELCOME_MIN_AWAY_SECONDS = 60;
/** Without a manager, only mention it after a real break, and only if there's a team to manage. */
const TIP_MIN_AWAY_SECONDS = 5 * 60;

export interface WelcomeDeps {
  app: HTMLElement;
  sound: SoundManager;
  /** Where coins fly to (the counter icon), in app-relative pixels. */
  coinTarget: () => { x: number; y: number };
  /** Called as coins land; the HUD releases its held amount. */
  onCoinLanded: (coinsLeft: number) => void;
  onDone: () => void;
}

export type WelcomeKind = 'earnings' | 'tip' | 'gift';

/** The welcome-back gift, in the shop's voice. */
export const GIFT_TEXT = '🎁 A regular dropped by with a thank-you gift:';

/** Decide whether to greet the player at all. `gift` = golden screws from the welcome-back gift. */
export function shouldWelcome(r: OfflineResult, hasTechnicians: boolean, gift = 0): WelcomeKind | null {
  if (r.awaySeconds < WELCOME_MIN_AWAY_SECONDS) return null;
  if (r.earned > 0) return 'earnings';
  if (!r.anyManager && hasTechnicians && r.awaySeconds >= TIP_MIN_AWAY_SECONDS) return 'tip';
  if (gift > 0) return 'gift';
  return null;
}

function giftLine(gift: number): HTMLElement {
  const p = el('p', 'modal-text gift-line');
  p.append(document.createTextNode(`${GIFT_TEXT} `), screwIcon('screw-sm'), document.createTextNode(` +${screwsText(gift)}.`));
  return p;
}

export function showWelcomeBack(kind: WelcomeKind, r: OfflineResult, gift: number, deps: WelcomeDeps): void {
  const modal = openModal(deps.app, { label: 'Welcome back', dismissable: kind !== 'earnings', onClose: deps.onDone });
  const c = modal.card;
  c.classList.add('welcome');
  c.append(el('h2', 'modal-title', 'Welcome back!'));

  if (kind === 'tip' || kind === 'gift') {
    c.append(el('p', 'modal-text', `You were away for ${formatDuration(r.awaySeconds)}.`));
    if (kind === 'tip') {
      c.append(el('p', 'modal-text', 'Hire a manager in the Managers section and your shop keeps earning while you’re away.'));
    }
    if (gift > 0) c.append(giftLine(gift));
    c.append(
      button('modal-btn primary', 'Back to the shop', () => {
        if (gift > 0) deps.sound.play('chime');
        modal.close();
      }),
    );
    return;
  }

  c.append(el('p', 'modal-sub', `While you were away (${formatDuration(r.awaySeconds)})`));
  const stats = el('div', 'welcome-stats');
  const repairs = el('div', 'welcome-stat');
  repairs.append(el('span', 'stat-value', formatNumber(r.repairs)), el('span', 'stat-label', r.repairs === 1 ? 'repair done' : 'repairs done'));
  const coins = el('div', 'welcome-stat coins');
  const coinValue = el('span', 'stat-value');
  coinValue.append(el('span', 'coin coin-md'), document.createTextNode(formatNumber(r.earned)));
  coins.append(coinValue, el('span', 'stat-label', 'coins earned'));
  stats.append(repairs, coins);
  c.append(stats);
  const parts = Object.values(r.parts).reduce((a, b) => a + b, 0);
  if (parts > 0) {
    c.append(el('p', 'modal-text small', `Your technicians also set aside ${parts} ${parts === 1 ? 'part' : 'parts'} for the workshop.`));
  }
  if (gift > 0) c.append(giftLine(gift));
  if (r.capped) {
    c.append(el('p', 'modal-note', `Your managers cover up to ${formatDuration(r.seconds)} at a time.`));
  }
  const collect = button('modal-btn primary', 'Collect', () => {
    collect.disabled = true;
    flyCoins(collect, deps).then(() => modal.close());
  });
  c.append(collect);
}

/** HTML coins arcing from the button to the counter; each landing releases a share. */
function flyCoins(from: HTMLElement, deps: WelcomeDeps): Promise<void> {
  const N = 7;
  const appRect = deps.app.getBoundingClientRect();
  const r = from.getBoundingClientRect();
  const sx = r.left + r.width / 2 - appRect.left;
  const sy = r.top + r.height / 2 - appRect.top;
  const flights: Promise<void>[] = [];
  let landed = 0;
  for (let i = 0; i < N; i++) {
    const coin = el('span', 'coin fly-coin');
    deps.app.append(coin);
    const t = deps.coinTarget();
    const dx = (Math.random() - 0.5) * 120;
    const start = performance.now() + i * 70;
    const dur = 620;
    flights.push(
      new Promise<void>((resolve) => {
        const step = (now: number) => {
          const k = Math.min(1, Math.max(0, (now - start) / dur));
          const e = k * k;
          const cx = sx + dx;
          const cy = Math.min(sy, t.y) - 90;
          const u = 1 - e;
          const x = u * u * sx + 2 * u * e * cx + e * e * t.x;
          const y = u * u * sy + 2 * u * e * cy + e * e * t.y;
          coin.style.transform = `translate(${x - 12}px, ${y - 12}px) scale(${1 - 0.4 * e})`;
          if (k < 1) requestAnimationFrame(step);
          else {
            coin.remove();
            deps.onCoinLanded(N - landed);
            landed++;
            deps.sound.play('coin');
            resolve();
          }
        };
        requestAnimationFrame(step);
      }),
    );
  }
  return Promise.all(flights).then(() => undefined);
}
