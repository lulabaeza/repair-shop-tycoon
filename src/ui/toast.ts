/**
 * Small, friendly toast under the top HUD. Tap to dismiss; fades away on its own.
 */

const SHOW_MS = 5000;

/** Toasts take turns: the next one shows when the current one is gone. */
let queue: Promise<void> = Promise.resolve();

/** `onTap` runs when the player taps the toast (it closes either way). */
export function showToast(app: HTMLElement, text: string, ms = SHOW_MS, onTap?: () => void): void {
  queue = queue.then(() => new Promise<void>((done) => present(app, text, ms, done, onTap)));
}

function present(app: HTMLElement, text: string, ms: number, done: () => void, onTap?: () => void): void {
  const toast = document.createElement('button');
  toast.type = 'button';
  toast.className = 'toast';
  toast.textContent = text;
  app.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add('show'));

  let gone = false;
  const hide = () => {
    if (gone) return;
    gone = true;
    toast.classList.remove('show');
    setTimeout(() => {
      toast.remove();
      done();
    }, 300);
  };
  toast.addEventListener('click', () => {
    hide();
    onTap?.();
  });
  setTimeout(hide, ms);
}

/** iPhone/iPad (iPadOS reports itself as a Mac, so also check for touch). */
export function isAppleMobile(): boolean {
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
}

const SILENT_HINT_KEY = 'repair-shop-tycoon.silentHintShown';

/**
 * iPhones mute web audio in silent mode and there is no way to detect it, so show a
 * one-time hint the first time a repair makes sound.
 */
export function maybeShowSilentModeHint(app: HTMLElement): void {
  if (!isAppleMobile()) return;
  try {
    if (localStorage.getItem(SILENT_HINT_KEY)) return;
    localStorage.setItem(SILENT_HINT_KEY, '1');
  } catch {
    // Storage blocked (private mode): just show it this time.
  }
  showToast(app, 'No sound? Turn off silent mode 🔔');
}
