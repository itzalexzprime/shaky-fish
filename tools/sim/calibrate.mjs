// Fits balance.xp.pace so the simulated player reaches each level at the target time.
//   node tools/sim/calibrate.mjs [--rounds 8] [--seeds 5] [--write]      (--write puts the result into src/data/balance.js)
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PACE_TARGETS, PACE_ANCHORS } from './targets.js';

const args = Object.fromEntries(process.argv.slice(2).reduce((a, x, i, all) => (x.startsWith('--') ? [...a, [x.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : true]] : a), []));
const rounds = Number(args.rounds ?? 8), seeds = String(args.seeds ?? 5);
const tmp = fileURLToPath(new URL('./out/pace.json', import.meta.url));
const outFile = tmp.replace('pace.json', 'calib.json');

function targetMin(level) {
  const T = PACE_TARGETS;
  if (level <= 1) return 0;
  for (let i = 1; i < T.length; i++) if (level <= T[i][0]) {
    const [l0, t0] = T[i - 1], [l1, t1] = T[i];
    if (t0 === 0) return t1 * Math.pow((level - 1) / (l1 - 1), 1.35); // the first stretch starts at zero
    return Math.exp(Math.log(t0) + ((Math.log(level) - Math.log(l0)) / (Math.log(l1) - Math.log(l0))) * (Math.log(t1) - Math.log(t0)));
  }
  return T[T.length - 1][1];
}

let pace = PACE_ANCHORS.map((l) => [l, 1]);
let best = { worst: Infinity, pace };
if (args.start) pace = JSON.parse(fs.readFileSync(args.start, 'utf8'));
for (let r = 1; r <= rounds; r++) {
  fs.writeFileSync(tmp, JSON.stringify(pace));
  execFileSync('node', ['tools/sim/sim.mjs', '--model', 'after', '--seeds', seeds, '--pace', tmp, '--milestones', PACE_ANCHORS.join(','), '--out', outFile], { stdio: ['ignore', 'ignore', 'inherit'] });
  const m = JSON.parse(fs.readFileSync(outFile, 'utf8')).milestones;
  let worst = 0;
  const next = pace.map(([l, mult], i) => {
    if (i === 0) return [l, mult];
    const prev = PACE_ANCHORS[i - 1];
    const act = m[l] - (m[prev] ?? 0), want = targetMin(l) - targetMin(prev);
    if (l >= 20) worst = Math.max(worst, Math.abs(m[l] - targetMin(l)) / Math.max(1, targetMin(l))); // the first few levels are a handful of catches, too coarse to score
    if (!(act > 0) || !(want > 0)) return [l, mult];
    return [l, mult * Math.pow(act / want, 0.6)]; // slower than target -> more XP
  });
  // Smooth the curve on a log scale so neighbouring anchors cannot fight each other, then keep the best round.
  const logs = next.map(([, v]) => Math.log(v));
  const w = Number(args.smooth ?? 0.25); // weight given to each neighbour (0 = none)
  const smooth = logs.map((v, i) => (i === 0 ? v : (1 - 2 * w) * v + w * logs[i - 1] + w * (logs[Math.min(i + 1, logs.length - 1)])));
  const smoothed = next.map(([l], i) => [l, Math.exp(smooth[i])]);
  if (worst < best.worst) best = { worst, pace: pace.map(([l, v]) => [l, v]) };
  console.log(`round ${r}: worst error ${(worst * 100).toFixed(1)}%  ` + [20, 100, 300, 600, 1000].map((l) => `L${l} ${(m[l] / 60).toFixed(1)}h (want ${(targetMin(l) / 60).toFixed(1)}h)`).join('  '));
  pace = smoothed;
}
const rounded = best.pace.map(([l, v]) => [l, Math.round(v * 1000) / 1000]);
fs.writeFileSync(tmp, JSON.stringify(rounded));
console.log('pace =', JSON.stringify(rounded));
if (args.write) {
  const f = 'src/data/balance.js';
  const src = fs.readFileSync(f, 'utf8');
  fs.writeFileSync(f, src.replace(/pace: \[\[.*\]\],/, `pace: ${JSON.stringify(rounded).replace(/,\[/g, ', [').replace(/^\[\[/, '[[')},`));
  console.log('written to', f);
}
