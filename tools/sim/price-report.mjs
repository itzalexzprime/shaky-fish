// Prints every price in the game against what a typical (median) player earns at that level.
//   node tools/sim/price-report.mjs [--seeds 15] [--json out.json]
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PACE_ANCHORS } from './targets.js';
import { rods } from '../../src/data/rods.js';
import { boats } from '../../src/data/boats.js';
import { enchants } from '../../src/data/enchants.js';
import { ELEVATOR } from '../../src/systems/magic.js';

const args = Object.fromEntries(process.argv.slice(2).reduce((a, x, i, all) => (x.startsWith('--') ? [...a, [x.slice(2), all[i + 1]]] : a), []));
const outFile = fileURLToPath(new URL('./out/report.json', import.meta.url));
execFileSync('node', ['tools/sim/sim.mjs', '--model', 'after', '--seeds', String(args.seeds ?? 15), '--milestones', PACE_ANCHORS.join(','), '--out', outFile], { stdio: ['ignore', 'ignore', 'inherit'] });
const out = JSON.parse(fs.readFileSync(outFile, 'utf8'));

// typical D per minute at a level: straight lines on a log-log scale between the stretches the simulation measured
const pts = PACE_ANCHORS.slice(1).map((a, i) => ({ level: Math.sqrt(PACE_ANCHORS[i] * a), rate: out.typicalIncome[a] })).filter((p) => p.rate > 0);
export const rateAt = (level) => {
  if (level <= pts[0].level) return pts[0].rate;
  for (let i = 1; i < pts.length; i++) if (level <= pts[i].level) {
    const t = (Math.log(level) - Math.log(pts[i - 1].level)) / (Math.log(pts[i].level) - Math.log(pts[i - 1].level));
    return Math.exp(Math.log(pts[i - 1].rate) + t * (Math.log(pts[i].rate) - Math.log(pts[i - 1].rate)));
  }
  return pts[pts.length - 1].rate;
};
const when = (min) => (min < 1 ? '<1 min' : min < 120 ? `${Math.round(min)} min` : `${(min / 60).toFixed(1)} h`);
const rows = [];
for (const r of out.rods) rows.push({ kind: 'rod', name: r.name, level: r.level, price: r.price, special: r.special });
for (const b of boats) rows.push({ kind: 'boat', name: b.name, level: b.level, price: b.price });
console.log('\nTypical (median) income by level, D per minute:', [20, 50, 100, 200, 300, 450, 600, 800, 1000].map((l) => `L${l}: ${Math.round(rateAt(l)).toLocaleString('en')}`).join('  '));
console.log('\n' + 'item'.padEnd(24), 'gate'.padStart(5), 'price'.padStart(16), 'time to earn it'.padStart(17));
for (const x of rows) {
  const t = x.price > 0 && !x.special ? when(x.price / rateAt(x.level)) : x.special ? `(${x.special})` : 'free';
  console.log(`${x.kind === 'boat' ? '[boat] ' : ''}${x.name}`.padEnd(24), String(x.level).padStart(5), x.price.toLocaleString('en').padStart(16), t.padStart(17));
}
console.log(`\nElevator token ${ELEVATOR.token.toLocaleString('en')} D, pass ${ELEVATOR.pass.toLocaleString('en')} D. Enchant tables charge ${Math.min(...enchants.map((e) => e.money)).toLocaleString('en')} to ${Math.max(...enchants.map((e) => e.money)).toLocaleString('en')} D.`);
if (args.json) fs.writeFileSync(args.json, JSON.stringify({ rate: pts, rows }, null, 1));
