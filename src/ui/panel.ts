/**
 * HTML panel area below the shop scene. M1: placeholder HUD only.
 * Real values are wired from game state in M2+.
 */
import { economy } from '../core/config';

export function mountPanel(host: HTMLElement): void {
  const nextDevice = economy.devices.find((d) => d.unlockCost > 0);

  host.innerHTML = `
    <section class="card hud" aria-label="Coins">
      <span class="coin" aria-hidden="true"></span>
      <span class="coins-value" data-coins>0</span>
      <span class="coins-label">coins</span>
    </section>
    <section class="card goal" aria-label="Next goal">
      <span class="goal-label">Next goal</span>
      <span class="goal-text" data-goal></span>
    </section>
    <p class="hint">Your kitchen-table repair stall is open. Customers coming soon.</p>
  `;
  const goal = host.querySelector<HTMLElement>('[data-goal]');
  if (goal) goal.textContent = nextDevice ? `Unlock the ${nextDevice.name.toLowerCase()}` : 'Fix your first phone';
}
