/** The golden screw: the game's second currency (earned by playing, never bought). */

const SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.5" fill="#F2C14E"/><circle cx="12" cy="12" r="9.5" fill="none" stroke="#8A6414" stroke-opacity="0.3" stroke-width="2"/><path d="M7.6 12h8.8M12 7.6v8.8" stroke="#8A6414" stroke-width="2.6" stroke-linecap="round" transform="rotate(30 12 12)"/><path d="M6 8.5a7 7 0 0 1 5-3.4" stroke="#FFF8F0" stroke-opacity="0.7" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>`;

/** A small golden-screw icon (size via CSS: .screw, .screw-sm, .screw-md). */
export function screwIcon(extraClass = ''): HTMLElement {
  const s = document.createElement('span');
  s.className = `screw${extraClass ? ` ${extraClass}` : ''}`;
  s.innerHTML = SVG;
  return s;
}

/** "1 golden screw", "3 golden screws". */
export function screwsText(n: number): string {
  return `${n} golden ${n === 1 ? 'screw' : 'screws'}`;
}
