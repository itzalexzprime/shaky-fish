// Fits PRICE_CURVE so a rod costs PRICE_MINUTES of a typical player's income at the level where it opens (half its level).
//   node tools/sim/fit-prices.mjs [--rounds 4] [--write]      (--write saves the curve into targets.js and the prices into the game data)
// Cheaper rods raise income, so it repeats: simulate, fit, write, simulate again. No price ever goes up.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const write = args.includes('--write');
const rounds = write ? Number(args[args.indexOf('--rounds') + 1] || 4) : 1;
const MINUTES = 15;
const LEVELS = [5, 8, 13, 25, 50, 75, 100, 150, 225, 300, 400, 500];
const targets = fileURLToPath(new URL('./targets.js', import.meta.url));
const out = fileURLToPath(new URL('./out/prices.json', import.meta.url));
// The prices we started from are the ceiling, so every round begins from them again.
const DATA = ['rods', 'boats'].map((n) => fileURLToPath(new URL(`../../src/data/${n}.js`, import.meta.url)));
const original = DATA.map((f) => fs.readFileSync(f, 'utf8'));
const nice = (n) => { const d = 10 ** (Math.floor(Math.log10(n)) - 1); return Math.round(n / d) * d; };

for (let r = 1; r <= rounds; r++) {
  // the milestone after the gate is the stretch the player is in while saving up, so income is read there
  execFileSync('node', ['tools/sim/sim.mjs', '--model', 'after', '--seeds', '9', '--milestones', [...LEVELS, 600].join(','), '--out', out], { stdio: ['ignore', 'ignore', 'inherit'] });
  const income = JSON.parse(fs.readFileSync(out, 'utf8')).typicalIncome;
  let top = 0;
  const curve = LEVELS.map((l, i) => { top = Math.max(top, (income[LEVELS[i + 1] ?? 600] ?? 0) * MINUTES); return [l * 2, nice(top || 1)]; }).filter(([, p], i, all) => i === 0 || p >= all[i - 1][1] * 1.15 || (all[i + 1]?.[1] ?? 0) > p * 5); // a flat stretch becomes a gentle slope, except right before a big jump in income
  console.log(`round ${r}`, JSON.stringify(curve));
  if (!write) break;
  const src = fs.readFileSync(targets, 'utf8');
  const head = '[3, 100], [6, 400]';
  fs.writeFileSync(targets, src.replace(/export const PRICE_CURVE = \[\[.*\]\];/, `export const PRICE_CURVE = [${head}, ${JSON.stringify(curve).slice(1, -1).replace(/,\[/g, ', [')}];`));
  DATA.forEach((f, i) => fs.writeFileSync(f, original[i]));
  execFileSync('node', ['tools/sim/set-prices.mjs', '--write'], { stdio: 'inherit' });
}
