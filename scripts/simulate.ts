/// <reference types="node" />
/**
 * Run: npm run simulate [-- --goal | --idle | --no-boost] [--hours=72]
 * Prints when things unlock in a greedy headless playthrough vs the pacing targets.
 */
import { economy } from '../src/core/config';
import { formatDuration, formatNumber } from '../src/core/format';
import { defaultSimOptions, simulate, type PlayerStyle } from './simulation';

// Reference: the "unlocks at" column of the pacing table in docs/economy.md (an upper bound:
// it assumes 10 technicians on the newest device only). Targets, not balance numbers.
const SHEET_UNLOCK_MINUTES: Record<string, number> = {
  tablet: 3.0,
  'flip-phone': 12.4,
  laptop: 36.5,
  'game-console': 78.1,
};

const args = process.argv.slice(2);
const player: PlayerStyle = args.includes('--goal')
  ? 'goal'
  : args.includes('--idle')
    ? 'idle'
    : args.includes('--no-boost')
      ? 'no-boost'
      : 'active';
const hoursArg = args.find((a) => a.startsWith('--hours='));
const hours = hoursArg ? Number(hoursArg.split('=')[1]) : 72;
if (!(hours > 0)) throw new Error(`Bad --hours value: ${hoursArg}`);

const result = simulate(defaultSimOptions({ player, maxSeconds: hours * 3600 }));
const { firsts } = result;
const targets = economy.pacingTargets;

const at = (key: string) => (firsts[key] === undefined ? undefined : firsts[key]);
const show = (sec: number | undefined) => (sec === undefined ? 'not reached' : formatDuration(sec));

type Row = [string, string, string, string];
const rows: Row[] = [];

function verdictMax(sec: number | undefined, maxSec: number): string {
  if (sec === undefined) return 'MISSED';
  return sec <= maxSec ? 'ok' : `SLOW (${(sec / maxSec).toFixed(1)}x)`;
}
function verdictRange(sec: number | undefined, lo: number, hi: number): string {
  if (sec === undefined) return 'MISSED';
  if (sec < lo) return `FAST (${formatDuration(lo - sec)} early)`;
  if (sec > hi) return `SLOW (${formatDuration(sec - hi)} late)`;
  return 'ok';
}
function verdictSheet(sec: number | undefined, sheetMin: number): string {
  if (sec === undefined) return 'MISSED';
  const ratio = sec / (sheetMin * 60);
  const pct = `${Math.round(ratio * 100)}% of sheet`;
  if (ratio > 1.1) return `SLOW, ${pct}`;
  if (ratio < 0.5) return `much faster, ${pct}`;
  return `ok, ${pct}`;
}

rows.push(['First purchase', show(at('first-purchase')), `<= ${targets.firstUpgradeSeconds}s`, verdictMax(at('first-purchase'), targets.firstUpgradeSeconds)]);
rows.push(['First technician', show(at('first-technician')), `<= ${targets.firstTechnicianMinutes}m`, verdictMax(at('first-technician'), targets.firstTechnicianMinutes * 60)]);
for (const d of economy.devices) {
  if (d.unlockCost === 0) continue;
  const sheet = SHEET_UNLOCK_MINUTES[d.id];
  rows.push([
    `${d.name} unlocked`,
    show(at(`device:${d.id}`)),
    sheet !== undefined ? `~${sheet}m (sheet)` : '-',
    sheet !== undefined ? verdictSheet(at(`device:${d.id}`), sheet) : '',
  ]);
}
for (const t of economy.tools) {
  rows.push([`${t.name} bought`, show(at(`tool:${t.id}`)), '-', '']);
}
for (const g of economy.gadgets) {
  rows.push([`${g.name} crafted`, show(at(`gadget:${g.id}`)), '-', '']);
}
const [sfLo, sfHi] = targets.storefrontMinutes;
rows.push(['Storefront opened', show(at('location:storefront')), `${sfLo}-${sfHi}m`, verdictRange(at('location:storefront'), sfLo * 60, sfHi * 60)]);
const [mkLo, mkHi] = targets.mallKioskMinutes;
rows.push(['Mall kiosk opened', show(at('location:mall-kiosk')), `${mkLo}-${mkHi}m`, verdictRange(at('location:mall-kiosk'), mkLo * 60, mkHi * 60)]);
for (const l of economy.locations) {
  rows.push([`${l.name} manager hired`, show(at(`manager:${l.id}`)), '-', '']);
}
const [pLo, pHi] = targets.firstPrestigeDays;
rows.push(['Reputation 1 possible', show(at('reputation-1')), '-', 'info: earliest a sale gives anything']);
rows.push(['First prestige worth it', '(M8)', `${pLo}-${pHi} days`, 'needs the M8 prestige model']);

const widths = [0, 1, 2, 3].map((i) => Math.max(...rows.map((r) => r[i]!.length), ['Event', 'Sim time', 'Target', 'Verdict'][i]!.length));
const line = (r: string[]) => r.map((c, i) => c.padEnd(widths[i]!)).join('  ');

console.log(`\nRepair Shop Tycoon balance simulation — ${player.toUpperCase()} player, ${hours}h simulated, ${result.purchases} purchases\n`);
console.log(line(['Event', 'Sim time', 'Target', 'Verdict']));
console.log(line(widths.map((w) => '-'.repeat(w))));
for (const r of rows) console.log(line(r));

console.log('\nSnapshots');
const deviceIds = economy.devices.map((d) => d.id);
const snapHeader = ['Time', 'Income/s', 'Lifetime', ...economy.devices.map((d) => d.name)];
const snapRows = result.snapshots.map((sn) => [
  formatDuration(sn.t),
  formatNumber(sn.incomePerSecond, 1),
  formatNumber(sn.lifetimeEarnings),
  ...deviceIds.map((id) => String(sn.technicians[id] ?? 0)),
]);
const sw = snapHeader.map((h, i) => Math.max(h.length, ...snapRows.map((r) => r[i]!.length)));
const sline = (r: string[]) => r.map((c, i) => (i === 0 ? c.padEnd(sw[i]!) : c.padStart(sw[i]!))).join('  ');
console.log(sline(snapHeader));
for (const r of snapRows) console.log(sline(r));
console.log('\nTechnician columns are counts owned. Income/s includes what the player earns by hand (hand repairs or bench boost).\n');
