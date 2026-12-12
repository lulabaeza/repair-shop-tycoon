/**
 * Tiny on-screen diagnostics, only when the URL has ?debug. Lets us see what a phone is
 * doing without desktop dev tools (e.g. why audio is silent on an iPhone).
 */
import type { SoundManager } from '../audio/sound';
import type { Game } from '../core/game';
import type { Persistence } from '../platform/persistence';

export function isDebugEnabled(): boolean {
  return new URLSearchParams(location.search).has('debug');
}

export function mountDebugPanel(sound: SoundManager, game: Game, persistence: Persistence): void {
  const panel = document.createElement('div');
  panel.style.cssText = [
    'position:fixed',
    'left:8px',
    'right:8px',
    'bottom:8px',
    'z-index:9999',
    'background:rgba(30,25,20,0.88)',
    'color:#fff',
    'font:12px/1.35 ui-monospace,monospace',
    'padding:8px',
    'border-radius:10px',
    'max-height:45vh',
    'overflow:auto',
  ].join(';');

  const buttons = document.createElement('div');
  buttons.style.cssText = 'display:flex;gap:8px;margin-bottom:6px';
  const mk = (label: string, onTap: () => void) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.style.cssText = 'min-height:44px;flex:1;border:0;border-radius:8px;font:inherit;font-weight:700';
    b.addEventListener('click', onTap);
    buttons.appendChild(b);
  };
  mk('Test beep', () => sound.testBeep());
  mk('Test chime', () => {
    sound.unlock('chime-button', true);
    sound.play('chime');
  });
  panel.appendChild(buttons);

  // Fast-forward uses the normal tick, so it shows real pacing (testing only; not in normal play).
  const time = document.createElement('div');
  time.style.cssText = 'display:flex;gap:8px;margin-bottom:6px';
  for (const [label, seconds] of [
    ['+1 min', 60],
    ['+10 min', 600],
    ['+1 h', 3600],
  ] as const) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.style.cssText = 'min-height:44px;flex:1;border:0;border-radius:8px;font:inherit;font-weight:700';
    b.addEventListener('click', () => game.debugAdvance(seconds));
    time.appendChild(b);
  }
  panel.appendChild(time);

  // Pretend the game was closed for a while: writes an older save time and reloads.
  const away = document.createElement('div');
  away.style.cssText = 'display:flex;gap:8px;margin-bottom:6px';
  for (const [label, seconds] of [
    ['Away 10 min', 600],
    ['Away 1 h', 3600],
    ['Away 9 h', 9 * 3600],
  ] as const) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.style.cssText = 'min-height:44px;flex:1;border:0;border-radius:8px;font:inherit;font-weight:700';
    b.addEventListener('click', () => persistence.debugAwayAndReload(seconds));
    away.appendChild(b);
  }
  panel.appendChild(away);

  const out = document.createElement('pre');
  out.style.cssText = 'margin:0;white-space:pre-wrap';
  panel.appendChild(out);
  document.body.appendChild(panel);

  const nav = navigator as Navigator & { audioSession?: { type?: string } };
  const render = () => {
    const d = sound.diagnostics();
    out.textContent = [
      `audio: ${d.state} @ ${d.sampleRate} Hz  muted: ${d.muted}`,
      `sounds played: ${d.played}  skipped: ${d.skipped}`,
      `audioSession: ${nav.audioSession?.type ?? 'n/a'}  secure: ${window.isSecureContext}`,
      `ua: ${navigator.userAgent}`,
      '--- log ---',
      ...d.log,
    ].join('\n');
  };
  render();
  setInterval(render, 300);
}
