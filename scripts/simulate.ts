/// <reference types="node" />
/**
 * Run: npm run simulate [-- --goal | --idle | --no-boost] [--hours=72] [--spend=none|warp|boost]
 *      npm run simulate -- --screws   (golden screws earned, and what spending them does to pacing)
 * Prints when things unlock in a greedy headless playthrough vs the pacing targets.
 */
import { economy } from '../src/core/config';
import { formatDuration, formatNumber } from '../src/core/format';
import { defaultSimOptions, prestigeCheck, simulate, type PlayerStyle, type SpendStyle } from './simulation';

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

if (args.includes('--prestige')) {
  // Sell after N hours of play, then time how long run 2 takes to earn as much (target: laterRunSpeedup).
  const t0 = Date.now();
  const [lo, hi] = economy.pacingTargets.firstPrestigeDays;
  console.log(`\nSell-to-a-chain check — ${player.toUpperCase()} player. Target: worth it at ${lo}-${hi} days, run 2 in ${economy.pacingTargets.laterRunSpeedup}x the time\n`);
  console.log('Sale at   Run-1 earnings  Reputation  Income bonus  Run 2 reaches it  Ratio  Run 2 sale suggested');
  for (const h of [3, 6, 12, 24, 36, 48, 60, 72]) {
    const r = prestigeCheck(h * 3600, player);
    console.log(
      [
        formatDuration(h * 3600).padEnd(8),
        formatNumber(r.peak).padStart(14),
        String(r.reputation).padStart(10),
        `+${Math.round(r.reputation * economy.prestige.incomeBonusPerPoint * 100)}%`.padStart(12),
        (r.run2Seconds === undefined ? 'not within 2x' : formatDuration(r.run2Seconds)).padStart(16),
        (r.ratio === undefined ? '-' : r.ratio.toFixed(2)).padStart(6),
        (r.run2SuggestedSaleSeconds === undefined ? '> 7 days' : formatDuration(r.run2SuggestedSaleSeconds)).padStart(20),
      ].join('  '),
    );
  }
  console.log(`\n(${((Date.now() - t0) / 1000).toFixed(1)} s)\n`);
  process.exit(0);
}

const spendArg = args.find((a) => a.startsWith('--spend='));
const spend = (spendArg?.split('=')[1] ?? 'none') as SpendStyle;
if (!['none', 'warp', 'boost'].includes(spend)) throw new Error(`Bad --spend value: ${spendArg}`);

if (args.includes('--screws')) {
  // Golden screws (M11): how many a player gets, and what spending them all does to pacing.
  const sale = (sp: SpendStyle, p: PlayerStyle) =>
    simulate(defaultSimOptions({ player: p, spend: sp, maxSeconds: 4 * 86400, checkpoints: [3600, 4 * 3600, 86400, 2 * 86400] }));
  console.log('\nGolden screws — nonstop players. Screws earned (never spent), then the first suggested sale when spending them all.\n');
  console.log('Player  Screws 1h  4h    1d    2d    Sale (none)  Sale (warps)  boosts  Sale (income boosts)  boosts');
  for (const p of ['goal', 'idle'] as const) {
    const none = sale('none', p);
    const warp = sale('warp', p);
    const boost = sale('boost', p);
    const at = (k: number) => String(none.snapshots[k]?.goldenScrews ?? '-').padEnd(5);
    const fmt = (r: typeof none) => (r.firsts['sale-suggested'] === undefined ? 'not in 4d' : formatDuration(r.firsts['sale-suggested']));
    console.log(
      [p.padEnd(6), at(0).padStart(9), at(1), at(2), at(3), fmt(none).padStart(11), fmt(warp).padStart(13), String(warp.boostsBought).padStart(6), fmt(boost).padStart(21), String(boost.boostsBought).padStart(6)].join('  '),
    );
  }
  console.log('');
  process.exit(0);
}

const result = simulate(defaultSimOptions({ player, maxSeconds: hours * 3600, spend }));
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
rows.push([
  'Sale to a chain suggested',
  show(at('sale-suggested')),
  `${pLo}-${pHi} days`,
  verdictRange(at('sale-suggested'), pLo * 86400, pHi * 86400) + (at('sale-suggested') === undefined ? '' : ` (run 2: npm run simulate -- --prestige)`),
]);

const widths = [0, 1, 2, 3].map((i) => Math.max(...rows.map((r) => r[i]!.length), ['Event', 'Sim time', 'Target', 'Verdict'][i]!.length));
const line = (r: string[]) => r.map((c, i) => c.padEnd(widths[i]!)).join('  ');

console.log(`\nRepair Shop Tycoon balance simulation — ${player.toUpperCase()} player, ${hours}h simulated, ${result.purchases} purchases\n`);
console.log(line(['Event', 'Sim time', 'Target', 'Verdict']));
console.log(line(widths.map((w) => '-'.repeat(w))));
for (const r of rows) console.log(line(r));

console.log('\nSnapshots');
const deviceIds = economy.devices.map((d) => d.id);
const snapHeader = ['Time', 'Income/s', 'Lifetime', 'Screws', ...economy.devices.map((d) => d.name)];
const snapRows = result.snapshots.map((sn) => [
  formatDuration(sn.t),
  formatNumber(sn.incomePerSecond, 1),
  formatNumber(sn.lifetimeEarnings),
  String(sn.goldenScrews),
  ...deviceIds.map((id) => String(sn.technicians[id] ?? 0)),
]);
const sw = snapHeader.map((h, i) => Math.max(h.length, ...snapRows.map((r) => r[i]!.length)));
const sline = (r: string[]) => r.map((c, i) => (i === 0 ? c.padEnd(sw[i]!) : c.padStart(sw[i]!))).join('  ');
console.log(sline(snapHeader));
for (const r of snapRows) console.log(sline(r));
console.log('\nTechnician columns are counts owned. Income/s includes what the player earns by hand (hand repairs or bench boost).');
console.log('Screws: golden screws from orders (handed in as they finish) and run milestones, never spent; no welcome-back gifts.\n');
