/**
 * Settings sheet: sound, music, number format, achievements, and moving your shop with a
 * save code (export / import).
 * Importing asks first, inside the game (no browser dialogs), because it replaces the shop.
 */
import pkg from '../../package.json';
import type { Music } from '../audio/music';
import type { SoundManager } from '../audio/sound';
import { formatNumber, getNumberStyle, setNumberStyle, type NumberStyle } from '../core/format';
import { recentErrors } from '../platform/errorLog';
import { writeMusicOn, writeNumberStyle } from '../platform/preferences';
import { openBugReport } from './bugReport';
import { importCode, SaveError } from '../core/save';
import type { Persistence } from '../platform/persistence';
import { button, el, openModal } from './modal';

export interface SettingsDeps {
  app: HTMLElement;
  sound: SoundManager;
  persistence: Persistence;
  /** Called after the sound setting changes, so the HUD button can update. */
  onSoundChanged: () => void;
  music: Music;
  openAchievements: () => void;
  /** How many achievements are earned, of how many. */
  achievementCount: () => { earned: number; total: number };
}

export function openSettings(deps: SettingsDeps): void {
  const modal = openModal(deps.app, { label: 'Settings' });
  const c = modal.card;
  c.classList.add('settings');

  const head = el('div', 'modal-head');
  head.append(el('h2', 'modal-title', 'Settings'), button('modal-close', '✕', () => modal.close()));
  head.querySelector('.modal-close')!.setAttribute('aria-label', 'Close settings');
  c.append(head);

  // Sound.
  const soundRow = el('div', 'settings-row');
  soundRow.append(el('span', 'settings-label', 'Sound'));
  const soundBtn = button('toggle', '', () => {
    deps.sound.setMuted(!deps.sound.muted);
    renderSound();
    deps.onSoundChanged();
    deps.sound.play('click');
  });
  const renderSound = () => {
    const on = !deps.sound.muted;
    soundBtn.textContent = on ? 'On' : 'Off';
    soundBtn.classList.toggle('on', on);
    soundBtn.setAttribute('aria-pressed', String(on));
  };
  renderSound();
  soundRow.append(soundBtn);
  c.append(soundRow);

  // Music (plays only while sound is on too).
  const musicRow = el('div', 'settings-row');
  musicRow.append(el('span', 'settings-label', 'Music'));
  const musicBtn = button('toggle', '', () => {
    deps.music.setEnabled(!deps.music.on);
    writeMusicOn(deps.music.on);
    renderMusic();
    deps.sound.play('click');
  });
  const renderMusic = () => {
    const on = deps.music.on;
    musicBtn.textContent = on ? 'On' : 'Off';
    musicBtn.classList.toggle('on', on);
    musicBtn.setAttribute('aria-pressed', String(on));
  };
  renderMusic();
  musicRow.append(musicBtn);
  c.append(musicRow);

  // Number format.
  const numbersRow = el('div', 'settings-row');
  numbersRow.append(el('span', 'settings-label', 'Big numbers'));
  const choices = el('div', 'segmented');
  choices.setAttribute('role', 'radiogroup');
  choices.setAttribute('aria-label', 'Big numbers');
  const styles: { style: NumberStyle; label: string }[] = [
    { style: 'short', label: formatNumber(1_234_000, 0, 'short') },
    { style: 'scientific', label: formatNumber(1_234_000, 0, 'scientific') },
  ];
  const styleBtns = styles.map(({ style, label }) => {
    const b = button('segment', label, () => {
      setNumberStyle(style);
      writeNumberStyle(style);
      renderNumbers();
      deps.sound.play('click');
    });
    b.setAttribute('role', 'radio');
    choices.append(b);
    return { style, b };
  });
  const renderNumbers = () => {
    for (const { style, b } of styleBtns) {
      const on = getNumberStyle() === style;
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', String(on));
    }
  };
  renderNumbers();
  numbersRow.append(choices);
  c.append(numbersRow);

  // Achievements.
  const { earned, total } = deps.achievementCount();
  const trophies = button('modal-btn', `★ Achievements (${earned}/${total})`, () => {
    deps.sound.play('click');
    deps.openAchievements();
  });
  c.append(trophies);

  // Export.
  c.append(el('h3', 'settings-heading', 'Move your shop'));
  c.append(el('p', 'modal-text small', 'Copy this save code and paste it on another phone or browser to continue there. Your game also saves on this device by itself.'));
  const out = el('textarea', 'code-box');
  out.readOnly = true;
  out.rows = 3;
  out.setAttribute('aria-label', 'Your save code');
  out.value = deps.persistence.exportCode();
  const copyBtn = button('modal-btn', 'Copy save code', () => {
    out.value = deps.persistence.exportCode();
    const done = () => {
      copyBtn.textContent = 'Copied!';
      setTimeout(() => (copyBtn.textContent = 'Copy save code'), 1600);
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(out.value).then(done, () => selectAll(out));
    } else selectAll(out);
  });
  c.append(out, copyBtn);

  // Import.
  c.append(el('h3', 'settings-heading', 'Load a save code'));
  const input = el('textarea', 'code-box');
  input.rows = 3;
  input.placeholder = 'Paste a save code (starts with RST1:)';
  input.setAttribute('aria-label', 'Save code to load');
  const msg = el('p', 'modal-note');
  msg.setAttribute('role', 'status');
  const loadBtn = button('modal-btn', 'Load save code', () => {
    const code = input.value.trim();
    if (!code) {
      msg.textContent = 'Paste a save code first.';
      return;
    }
    confirmImport(deps, code, msg);
  });
  c.append(input, loadBtn, msg);

  // Report a bug.
  c.append(el('h3', 'settings-heading', 'Found a bug?'));
  c.append(
    button('modal-btn', 'Report a bug', () => {
      deps.sound.play('click');
      openBugReport({ app: deps.app, sound: deps.sound, saveCode: () => deps.persistence.exportCode(), errors: recentErrors });
    }),
  );

  c.append(
    button('modal-btn', 'Privacy policy', () => {
      deps.sound.play('click');
      const policy = openModal(deps.app, { label: 'Privacy policy' });
      const head = el('div', 'modal-head');
      const close = button('modal-close', '✕', () => policy.close());
      close.setAttribute('aria-label', 'Close privacy policy');
      head.append(el('h2', 'modal-title', 'Privacy policy'), close);

      // Read the packaged policy without leaving the game.
      const frame = el('iframe', 'privacy-policy-frame');
      frame.title = 'Repair Shop Tycoon privacy policy';
      frame.src = `${import.meta.env.BASE_URL}privacy.html`;
      policy.card.append(head, frame);
    }),
  );

  c.append(el('p', 'version', `Repair Shop Tycoon ${pkg.version}`));
}

function selectAll(t: HTMLTextAreaElement): void {
  t.focus();
  t.select();
}

function confirmImport(deps: SettingsDeps, code: string, msg: HTMLElement): void {
  // Check the code before asking, so we never ask about a code that wouldn't work.
  try {
    importCode(code);
  } catch (e) {
    msg.textContent = e instanceof SaveError ? `That code didn't work: ${e.message}.` : 'That code didn’t work.';
    deps.sound.play('tock');
    return;
  }
  const modal = openModal(deps.app, { label: 'Replace this shop?' });
  modal.card.append(
    el('h2', 'modal-title', 'Replace this shop?'),
    el('p', 'modal-text', 'The shop on this device will be replaced by the one in the save code. This can’t be undone.'),
  );
  const row = el('div', 'modal-actions');
  const error = el('p', 'modal-note');
  error.setAttribute('role', 'status');
  row.append(
    button('modal-btn', 'Keep this shop', () => modal.close()),
    button('modal-btn primary', 'Replace', () => {
      if (!deps.persistence.importAndReload(code)) {
        error.textContent = 'Couldn’t write the save code to this device. Your current shop is still open.';
      }
    }),
  );
  modal.card.append(row, error);
}
