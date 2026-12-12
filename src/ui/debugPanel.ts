/**
 * Tiny on-screen diagnostics, only when the URL has ?debug. Lets us see what a phone is
 * doing without desktop dev tools (e.g. why audio is silent on an iPhone).
 */
import type { SoundManager } from '../audio/sound';

export function isDebugEnabled(): boolean {
  return new URLSearchParams(location.search).has('debug');
}

export function mountDebugPanel(sound: SoundManager): void {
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
