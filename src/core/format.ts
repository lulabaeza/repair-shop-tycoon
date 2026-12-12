/**
 * Number and duration formatting. Pure; used by UI and the simulation.
 *
 * Numbers: plain below 1,000, then about 3 significant digits with a suffix:
 * K, M, B, T, then aa, ab, … az, ba, … Values are rounded *down* so the display
 * never claims more coins than the player has.
 */

const NAMED_SUFFIXES = ['', 'K', 'M', 'B', 'T'];

export function suffixForTier(tier: number): string {
  if (tier < NAMED_SUFFIXES.length) return NAMED_SUFFIXES[tier]!;
  const i = tier - NAMED_SUFFIXES.length;
  const first = String.fromCharCode(97 + Math.floor(i / 26));
  const second = String.fromCharCode(97 + (i % 26));
  return first + second;
}

function floorTo(value: number, decimals: number): number {
  const f = 10 ** decimals;
  // Small epsilon absorbs float error like 1.15 * 100 = 114.99999999999999.
  return Math.floor(value * f + 1e-9) / f;
}

function trimZeros(s: string): string {
  return s.includes('.') ? s.replace(/\.?0+$/, '') : s;
}

/** How big numbers are written: `short` 1.23M (default) or `scientific` 1.23e6. A player setting. */
export type NumberStyle = 'short' | 'scientific';

let numberStyle: NumberStyle = 'short';

export function setNumberStyle(style: NumberStyle): void {
  numberStyle = style;
}

export function getNumberStyle(): NumberStyle {
  return numberStyle;
}

/**
 * @param smallDecimals decimals shown below 1,000 (0 for coin counts, 1 for rates like 1.7/s).
 * @param style defaults to the player's setting.
 */
export function formatNumber(value: number, smallDecimals = 0, style: NumberStyle = numberStyle): string {
  if (Number.isNaN(value)) return '0';
  if (value < 0) return '-' + formatNumber(-value, smallDecimals, style);
  if (!Number.isFinite(value)) return '∞';
  if (value < 1000) return trimZeros(floorTo(value, smallDecimals).toFixed(smallDecimals));
  if (style === 'scientific') return formatScientific(value);

  let tier = Math.floor(Math.log10(value) / 3);
  // log10 can land just below an integer for exact powers of 1000.
  if (value / 1000 ** tier >= 1000) tier++;
  if (value / 1000 ** tier < 1) tier--;
  const mantissa = value / 1000 ** tier;
  const decimals = mantissa < 10 ? 2 : mantissa < 100 ? 1 : 0;
  return trimZeros(floorTo(mantissa, decimals).toFixed(decimals)) + suffixForTier(tier);
}

/** 1234 → "1.23e3": three significant digits, rounded down like the short style. */
function formatScientific(value: number): string {
  let exp = Math.floor(Math.log10(value));
  if (value / 10 ** exp >= 10) exp++;
  if (value / 10 ** exp < 1) exp--;
  return `${trimZeros(floorTo(value / 10 ** exp, 2).toFixed(2))}e${exp}`;
}

/** "45s", "3m 05s", "1h 02m", "2d 03h". */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (d > 0) return `${d}d ${pad(h)}h`;
  if (h > 0) return `${h}h ${pad(m)}m`;
  if (m > 0) return `${m}m ${pad(sec)}s`;
  return `${sec}s`;
}
