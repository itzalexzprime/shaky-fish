// Before/after price table. node tools/sim/compare-prices.mjs   (reads tools/sim/out/prices-before.json and prices-after.json)
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const read = (n) => JSON.parse(fs.readFileSync(fileURLToPath(new URL(`./out/${n}.json`, import.meta.url)), 'utf8'));
const B = read('prices-before'), A = read('prices-after');
const rateAt = (pts, level) => {
  if (level <= pts[0].level) return pts[0].rate;
  for (let i = 1; i < pts.length; i++) if (level <= pts[i].level) {
    const t = (Math.log(level) - Math.log(pts[i - 1].level)) / (Math.log(pts[i].level) - Math.log(pts[i - 1].level));
    return Math.exp(Math.log(pts[i - 1].rate) + t * (Math.log(pts[i].rate) - Math.log(pts[i - 1].rate)));
  }
  return pts[pts.length - 1].rate;
};
const when = (min) => (min < 1 ? '<1m' : min < 120 ? `${Math.round(min)}m` : min < 6000 ? `${(min / 60).toFixed(1)}h` : `${Math.round(min / 60)}h`);
const n = (v) => (v >= 1e9 ? `${(v / 1e9).toFixed(v % 1e9 ? 2 : 0)}B` : v >= 1e6 ? `${+(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `${+(v / 1e3).toFixed(1)}k` : String(v));
console.log('item'.padEnd(22), 'gate'.padStart(5), 'before'.padStart(8), 'after'.padStart(8), '  time to earn (typical player): before -> after');
for (const b of B.rows) {
  const a = A.rows.find((x) => x.name === b.name);
  if (b.special || !(b.price > 0)) continue;
  const tb = b.price / rateAt(B.rate, b.level), ta = a.price / rateAt(A.rate, a.level);
  console.log(`${b.kind === 'boat' ? '[boat] ' : ''}${b.name}`.padEnd(22), String(b.level).padStart(5), n(b.price).padStart(8), (a.price === b.price ? '=' : n(a.price)).padStart(8), `  ${when(tb).padStart(6)} -> ${when(ta)}`);
}
