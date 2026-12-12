/**
 * Achievements sheet: every achievement with what it asks, its permanent bonus and progress.
 * Opened from Settings; each new one is also announced with a toast (main.ts).
 */
import type { SoundManager } from '../audio/sound';
import { achievementMultiplier, achievementProgress } from '../core/achievements';
import { economy, getLocation, type AchievementConfig } from '../core/config';
import { formatNumber } from '../core/format';
import type { Game } from '../core/game';
import { button, el, openModal } from './modal';

/** What the player has to do, in plain words. */
export function achievementText(a: AchievementConfig): string {
  const c = a.condition;
  switch (c.kind) {
    case 'hand-repairs':
      return c.count === 1 ? 'Finish a repair by hand.' : `Finish ${formatNumber(c.count)} repairs by hand.`;
    case 'technicians':
      return `Have ${formatNumber(c.count)} technicians at once.`;
    case 'location':
      return `Open the ${getLocation(c.location).name.toLowerCase()}.`;
    case 'all-devices':
      return 'Unlock every kind of device.';
    case 'gadgets':
      if (c.count === 1) return 'Build a gadget in the workshop.';
      return c.count === economy.gadgets.length ? 'Build every gadget.' : `Build ${c.count} gadgets.`;
    case 'sold':
      return c.count === 1 ? 'Sell your business to a chain.' : `Sell to a chain ${c.count} times.`;
    case 'total-earnings':
      return `Earn ${formatNumber(c.count)} coins in total.`;
  }
}

/** "+2% income". */
export function achievementBonusText(a: AchievementConfig): string {
  return `+${Math.round(a.bonus * 100)}% income`;
}

export function openAchievements(app: HTMLElement, game: Game, sound: SoundManager): void {
  const modal = openModal(app, { label: 'Achievements' });
  const c = modal.card;
  c.classList.add('achievements');
  const state = game.state;
  const earned = economy.achievements.filter((a) => state.achievements[a.id]).length;

  const head = el('div', 'modal-head');
  const close = button('modal-close', '✕', () => {
    sound.play('click');
    modal.close();
  });
  close.setAttribute('aria-label', 'Close achievements');
  head.append(el('h2', 'modal-title', 'Achievements'), close);
  const bonus = Math.round((achievementMultiplier(state) - 1) * 100);
  c.append(
    head,
    el('p', 'modal-text small', `${earned} of ${economy.achievements.length} earned · +${bonus}% income from achievements, kept for good.`),
  );

  const list = el('div', 'achievement-list');
  for (const a of economy.achievements) {
    const done = state.achievements[a.id] === true;
    const row = el('div', `achievement${done ? ' done' : ''}`);
    const medal = el('span', 'medal', done ? '★' : '');
    medal.setAttribute('aria-hidden', 'true');
    const body = el('div', 'row-body');
    body.append(el('span', 'row-name', a.name), el('span', 'row-meta', achievementText(a)));
    const p = achievementProgress(state, a);
    if (!done && p.need > 1) {
      const bar = el('div', 'achievement-bar');
      const fill = el('div', 'achievement-fill');
      fill.style.width = `${Math.min(100, (p.have / p.need) * 100).toFixed(1)}%`;
      bar.append(fill);
      body.append(bar, el('span', 'row-meta small', `${formatNumber(p.have)} / ${formatNumber(p.need)}`));
    }
    row.append(medal, body, el('span', 'achievement-bonus', achievementBonusText(a)));
    row.setAttribute('aria-label', `${a.name}: ${achievementText(a)} ${achievementBonusText(a)}. ${done ? 'Earned.' : 'Not yet.'}`);
    list.append(row);
  }
  c.append(list);
}
