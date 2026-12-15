/**
 * "Report a bug" sheet (from Settings). The player writes what happened; the report (their
 * words, recent errors, optionally their save code) goes out through the phone's share sheet
 * (WhatsApp, Messages, email…) or the clipboard. The game itself never sends anything.
 */
import type { SoundManager } from '../audio/sound';
import type { LoggedError } from '../platform/errorLog';
import { button, el, openModal } from './modal';

export interface ReportParts {
  description: string;
  errors: readonly LoggedError[];
  /** The save code, or null when the player left it out. */
  saveCode: string | null;
}

/** The report as plain text, easy to read in a chat message. */
export function composeReport(p: ReportParts): string {
  const lines = ['Repair Shop Tycoon bug report', '', p.description.trim() || '(no description)'];
  lines.push('', p.errors.length === 0 ? 'Recent errors: none' : 'Recent errors:');
  for (const e of p.errors) lines.push(`- [${e.at}s] ${e.message}`);
  if (p.saveCode) lines.push('', 'Save code:', p.saveCode);
  return lines.join('\n');
}

export interface BugReportDeps {
  app: HTMLElement;
  sound: SoundManager;
  saveCode: () => string;
  errors: () => readonly LoggedError[];
}

export function openBugReport(deps: BugReportDeps): void {
  const modal = openModal(deps.app, { label: 'Report a bug' });
  const c = modal.card;
  c.classList.add('bug-report');

  const head = el('div', 'modal-head');
  const close = button('modal-close', '✕', () => modal.close());
  close.setAttribute('aria-label', 'Close');
  head.append(el('h2', 'modal-title', 'Report a bug'), close);
  c.append(
    head,
    el('p', 'modal-text small', 'Something odd? Say what happened, then send it to whoever shared the game with you. Thank you!'),
  );

  const text = el('textarea', 'code-box report-box');
  text.rows = 5;
  text.placeholder = 'What happened? What were you doing just before?';
  text.setAttribute('aria-label', 'What happened');
  c.append(text);

  const includeRow = el('label', 'check-row');
  const include = document.createElement('input');
  include.type = 'checkbox';
  include.checked = false;
  includeRow.append(include, el('span', '', 'Include my save code, so they can see my exact shop'));
  c.append(includeRow);

  const errors = deps.errors();
  c.append(
    el('p', 'modal-note', errors.length === 0 ? 'No errors were logged this session.' : `${errors.length} recent error${errors.length === 1 ? '' : 's'} will be included.`),
  );

  const msg = el('p', 'modal-note');
  msg.setAttribute('role', 'status');
  const report = () =>
    composeReport({ description: text.value, errors: deps.errors(), saveCode: include.checked ? deps.saveCode() : null });

  const copy = () => {
    const done = () => (msg.textContent = 'Copied! Paste it into a message.');
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(report()).then(done, () => (msg.textContent = 'Copying didn’t work on this phone.'));
    } else msg.textContent = 'Copying isn’t available on this phone.';
  };

  const row = el('div', 'modal-actions');
  if (typeof navigator.share === 'function') {
    row.append(
      button('modal-btn', 'Copy', () => {
        deps.sound.play('click');
        copy();
      }),
      button('modal-btn primary', 'Send…', () => {
        deps.sound.play('click');
        navigator.share({ title: 'Repair Shop Tycoon bug report', text: report() }).then(
          () => (msg.textContent = 'Sent. Thank you!'),
          (e: unknown) => {
            // Closing the share sheet is fine; anything else: offer the clipboard instead.
            if (!(e instanceof DOMException && e.name === 'AbortError')) copy();
          },
        );
      }),
    );
  } else {
    row.append(
      button('modal-btn primary', 'Copy report', () => {
        deps.sound.play('click');
        copy();
      }),
    );
  }
  c.append(row, msg);
}
