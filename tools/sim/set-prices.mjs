// Writes prices from the PRICE_CURVE in targets.js into src/data/rods.ts and boats.js.
//   node tools/sim/set-prices.mjs [--write]      (without --write it only prints what would change)
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { rods } from '../../src/data/rods.ts';
import { boats } from '../../src/data/boats.ts';
import { PRICE_CURVE, JOKE_RODS, FIXED_PRICES, CURVE_FROM_LEVEL } from './targets.js';

const write = process.argv.includes('--write');
const rodsFile = fileURLToPath(new URL('../../src/data/rods.ts', import.meta.url));
const boatsFile = fileURLToPath(new URL('../../src/data/boats.ts', import.meta.url));

// Price for a gate level: straight lines on a log-log scale through PRICE_CURVE, the same steepness carried on past the end.
export function curvePrice(level, curve = PRICE_CURVE) {
  const C = curve;
  let i = C.findIndex(([l]) => level <= l);
  if (i === 0) i = 1;
  if (i === -1) i = C.length - 1;
  const [l0, p0] = C[i - 1], [l1, p1] = C[i];
  return Math.exp(Math.log(p0) + ((Math.log(level) - Math.log(l0)) / (Math.log(l1) - Math.log(l0))) * (Math.log(p1) - Math.log(p0)));
}
const nice = (n) => { const d = Math.pow(10, Math.floor(Math.log10(n)) - 1); return Math.round(n / d) * d; }; // two significant digits

if (process.argv[1].endsWith('set-prices.mjs')) {
  let rodSrc = fs.readFileSync(rodsFile, 'utf8'), boatSrc = fs.readFileSync(boatsFile, 'utf8');
  const lines = [];
  const next = (item) => Math.min(item.price, FIXED_PRICES[item.id] ?? nice(curvePrice(item.level) * (JOKE_RODS[item.id] ?? 1))); // a price never goes up
  for (const r of rods) {
    if (!(r.price > 0) || r.unlock || r.level < CURVE_FROM_LEVEL) continue;
    const n = next(r);
    if (n !== r.price) lines.push(`${r.name.padEnd(20)} L${String(r.level).padEnd(4)} ${r.price.toLocaleString('en').padStart(15)} -> ${n.toLocaleString('en').padStart(15)}`);
    rodSrc = rodSrc.replace(new RegExp("(id: '" + r.id + "',[^\n]*?price: )[0-9]+"), (m, head) => head + n);
  }
  for (const b of boats) {
    if (b.level < CURVE_FROM_LEVEL) continue;
    const n = next(b);
    if (n !== b.price) lines.push(`[boat] ${b.name.padEnd(13)} L${String(b.level).padEnd(4)} ${b.price.toLocaleString('en').padStart(15)} -> ${n.toLocaleString('en').padStart(15)}`);
    boatSrc = boatSrc.replace(new RegExp("(id: '" + b.id + "',[^\n]*?price: )[0-9]+"), (m, head) => head + n);
  }
  console.log(lines.join('\n') || 'no changes');
  if (write) { fs.writeFileSync(rodsFile, rodSrc); fs.writeFileSync(boatsFile, boatSrc); console.log('written'); }
}
