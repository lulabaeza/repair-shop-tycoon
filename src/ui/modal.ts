/**
 * Minimal modal sheet: a dimmed backdrop over the game (so the canvas gets no taps) and a
 * card. Escape or the backdrop closes it when `dismissable`. One modal at a time.
 */

export interface ModalOptions {
  /** Accessible label for the dialog. */
  label: string;
  dismissable?: boolean;
  onClose?: () => void;
}

export interface ModalHandle {
  card: HTMLElement;
  close: () => void;
}

let current: ModalHandle | null = null;

export function isModalOpen(): boolean {
  return current !== null;
}

export function openModal(app: HTMLElement, opts: ModalOptions): ModalHandle {
  current?.close();
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  const card = document.createElement('section');
  card.className = 'modal-card';
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-modal', 'true');
  card.setAttribute('aria-label', opts.label);
  card.tabIndex = -1;
  backdrop.append(card);
  app.append(backdrop);
  requestAnimationFrame(() => backdrop.classList.add('show'));

  let closed = false;
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && opts.dismissable !== false) handle.close();
  };
  const handle: ModalHandle = {
    card,
    close: () => {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', onKey);
      backdrop.classList.remove('show');
      setTimeout(() => backdrop.remove(), 220);
      if (current === handle) current = null;
      opts.onClose?.();
    },
  };
  backdrop.addEventListener('pointerdown', (e) => {
    if (e.target === backdrop && opts.dismissable !== false) handle.close();
  });
  document.addEventListener('keydown', onKey);
  current = handle;
  card.focus({ preventScroll: true });
  return handle;
}

/** Small DOM helper: element with class and optional text. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = className;
  if (text) e.textContent = text;
  return e;
}

export function button(className: string, text: string, onClick: () => void): HTMLButtonElement {
  const b = el('button', className, text);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}
