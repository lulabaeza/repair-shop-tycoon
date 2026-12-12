/**
 * Remembers the last few errors of this session (in memory only) so a bug report can include
 * them. Nothing is stored or sent anywhere: the player shares a report themselves.
 */

const MAX_ERRORS = 10;
const MAX_LENGTH = 400;

export interface LoggedError {
  /** Seconds since the game started. */
  at: number;
  message: string;
}

const errors: LoggedError[] = [];
const startedAt = Date.now();

function remember(message: string): void {
  const text = message.length > MAX_LENGTH ? `${message.slice(0, MAX_LENGTH)}…` : message;
  errors.push({ at: Math.round((Date.now() - startedAt) / 1000), message: text });
  if (errors.length > MAX_ERRORS) errors.shift();
}

function describe(value: unknown): string {
  if (value instanceof Error) return `${value.name}: ${value.message}${value.stack ? `\n${value.stack.split('\n').slice(1, 4).join('\n')}` : ''}`;
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

/** Start listening. Call once, as early as possible. */
export function installErrorLog(): void {
  window.addEventListener('error', (e) => remember(e.error ? describe(e.error) : `${e.message} (${e.filename}:${e.lineno})`));
  window.addEventListener('unhandledrejection', (e) => remember(`Unhandled promise: ${describe(e.reason)}`));
  // The game's own console.error calls (e.g. "Tween dropped") are worth reporting too.
  const original = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    remember(args.map(describe).join(' '));
    original(...args);
  };
}

export function recentErrors(): readonly LoggedError[] {
  return errors;
}
