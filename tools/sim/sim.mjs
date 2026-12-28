// Pace simulation for Shaky Fish. Plays a normal active player with the game's real data and roll code and
// prints minutes to reach levels, XP per minute, and a table of every rod (price, gate, when each is reached).
//   node tools/sim/sim.mjs --model before|after [--seeds 5] [--out tools/sim/out/before.json]
import fs from 'node:fs';
import { balance } from '../../src/data/balance.js';
import { rods, rodGate } from '../../src/data/rods.js';
import { boats } from '../../src/data/boats.js';
import { quests } from '../../src/data/quests.js';
import { achievements } from '../../src/data/achievements.js';
import { fishById } from '../../src/data/fish.js';
import { locationById } from '../../src/data/locations.js';
import { pickFish, rollSize, rollMutations, priceOf } from '../../src/systems/roll.js';
import { rodContext } from '../../src/systems/rodEffects.js';
import { biteWait } from '../../src/systems/bite.js';
import { conditionsAt } from '../../src/systems/world.js';
import { PLAYER as P } from './player-model.js';
import { forceBoost } from '../../src/systems/nyclock.js';

forceBoost(false); // the simulator measures an ordinary day

const args = Object.fromEntries(process.argv.slice(2).reduce((a, x, i, all) => (x.startsWith('--') ? [...a, [x.slice(2), all[i + 1]]] : a), []));
const MODEL = args.model ?? 'before';
if (args.pace) balance.xp.pace = JSON.parse(fs.readFileSync(args.pace, 'utf8')); // try a pace curve without editing balance.js
if (args.cap) P.incomeCapQuantile = Number(args.cap);
if (args.milestones) P.milestoneLevels = args.milestones.split(',').map(Number);
const SEEDS = Number(args.seeds ?? 5);

// ---- the two XP models. "before" is the v4c formula, copied here so it can always be re-measured. ----
const legacy = {
  xpForNext: (level) => Math.floor(6.5 * Math.pow(level, 1.28)),
  maxLevel: 1000,
  catchXp: ({ tier }) => [10, 25, 60, 150, 400, 1500, 5000][tier],
  questXp: () => 0,
  achievementXp: () => 0,
};
async function loadModel() {
  if (MODEL === 'before') return legacy;
  return (await import('../../src/systems/xp.js')).xpModel;
}

function rng32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const rodScore = (r) => r.luck + P.rodScoreSlotWeight * r.slots;
const buyable = (r) => !r.unlock && !r.friendship && !r.shop && !r.calendar && !r.gift && !r.admin && r.price > 0; // event rods are not part of the normal pace

function run(model, seed) {
  const rng = rng32(seed);
  const startRod = args.rod ? rods.find((r) => r.id === args.rod) : rods[0]; // --rod firework2026 --luck 5: a player with the gift rod while the luck boost runs
  const s = { t: 0, level: 1, xp: 0, money: 0, earned: 0, sold: 0, caught: 0, byLoc: {}, book: {}, owned: new Set(['rusty', startRod.id]), rod: startRod, boats: new Set(), claimed: new Set(), earnedAch: new Set(), visited: ['shore'],
    stats: { caught: 0, mutated: 0, maxStack: 0, agonoic: 0, cosmic: 0, giants: 0, colossal: 0, tiny: 0, junk: 0, treasure: 0, sold: 0 } };
  // the part of the save that quest and achievement checks read
  const view = () => ({ ...s, stats: { ...s.stats, sold: s.sold, caught: s.caught }, book: Object.fromEntries(Object.entries(s.book).map(([k, n]) => [k, { caught: n }])), boats: [...s.boats], quests: Object.fromEntries([...s.claimed].map((id) => [id, { claimed: true }])) });
  const tLevel = {}, tAfford = {}, tBought = { rusty: 0 }, tMilestone = {}, iMilestone = {}, walletAtGate = {}; let fishIncome = 0; const catchLog = [];
  const bandXp = {}, bandSec = {};
  const bandOf = (lv) => { let b = P.xpBands[0]; for (const x of P.xpBands) if (lv >= x) b = x; return b; };
  const maxSec = P.hoursMax * 3600;

  const addXp = (n) => {
    const band = bandOf(s.level);
    bandXp[band] = (bandXp[band] ?? 0) + n;
    const next = model.advance ? model.advance(s, n) : (() => { let { xp, level } = s; xp += n; while (level < model.maxLevel && xp >= model.xpForNext(level)) { xp -= model.xpForNext(level); level += 1; } return { xp: level >= model.maxLevel ? 0 : xp, level }; })();
    s.xp = next.xp; s.level = next.level;
  };

  const questProgress = (q) => {
    if (q.type === 'catch') return (q.loc ? s.byLoc[q.loc] ?? 0 : s.caught) >= q.n;
    if (q.type === 'catchFish') return !!s.book[q.fishId];
    if (q.type === 'sell') return s.sold >= q.n;
    if (q.type === 'level') return s.level >= q.n;
    return false;
  };

  const upkeep = () => {
    let again = true;
    while (again) {
      again = false;
      for (const a of achievements) {
        if (s.earnedAch.has(a.id) || !a.test(view())) continue;
        s.earnedAch.add(a.id); addXp(model.achievementXp(a, s.level)); again = true;
      }
      for (const q of quests) {
        if (s.claimed.has(q.id) || !questProgress(q)) continue;
        s.claimed.add(q.id); addXp(model.questXp(q, s.level)); again = true;
        s.money += q.reward.money ?? 0; s.earned += q.reward.money ?? 0;
        if (q.reward.rod && !s.owned.has(q.reward.rod)) s.owned.add(q.reward.rod);
      }
    }
    for (const b of boats) if (!s.boats.has(b.id) && s.level >= b.level && s.money >= b.price) { s.money -= b.price; s.boats.add(b.id); }
    for (const r of rods) if (walletAtGate[r.id] == null && s.level >= rodGate(r)) walletAtGate[r.id] = s.money; // D in hand the moment the gate opens
    const cur = rodScore(s.rod);
    const options = rods.filter((r) => buyable(r) && !s.owned.has(r.id) && (!r.requires || s.earnedAch.has(r.requires.achievement)) && s.level >= rodGate(r) && s.money >= r.price && rodScore(r) > cur);
    if (options.length) {
      const best = options.reduce((a, b) => (rodScore(b) > rodScore(a) ? b : a));
      s.money -= best.price; s.owned.add(best.id); tBought[best.id] = s.t; s.rod = best;
    }
    for (const r of rods) {
      if (tLevel[r.id] == null && s.level >= rodGate(r)) tLevel[r.id] = s.t;
      if (tAfford[r.id] == null && buyable(r) && s.money >= r.price) tAfford[r.id] = s.t; // first moment the D is in hand
    }
    for (const m of P.milestoneLevels) if (tMilestone[m] == null && s.level >= m) { tMilestone[m] = s.t; iMilestone[m] = fishIncome; }
  };

  upkeep();
  while (s.t < maxSec && s.level < model.maxLevel) {
    const c = conditionsAt(P.startMs + s.t * 1000);
    const place = [...P.places].reverse().find(([, lv]) => s.level >= lv)[0];
    const zone = s.boats.size ? 'far' : 'near';
    const rod = s.rod;
    const ctx = rodContext(rod, c, place);
    const f = pickFish({ luck: ctx.luck * Number(args.luck ?? 1), location: place, zone, rareBoost: ctx.rareBoost, exoticBoost: ctx.exoticBoost, conditions: c, revealHidden: !!rod.effects.revealHidden }, rng);
    const skip = rod.lure >= P.skipShakeLure || rod.effects.skipShake;
    const cycle = biteWait(rod, null, rng) + P.castOverheadSeconds + (skip ? 0 : P.shakeSeconds) + P.reelBaseSeconds + f.tier * P.reelSecondsPerTier + P.resultSeconds;
    const fail = Math.min(P.failMax, Math.max(P.failMin, P.failBase + f.tier * P.failPerTier - rod.control * P.failPerControl));
    const band = bandOf(s.level);
    bandSec[band] = (bandSec[band] ?? 0) + cycle;
    s.t += cycle;
    if (rng() < fail) { upkeep(); continue; }
    const { kg, size } = rollSize(f, rng);
    const muts = rollMutations(rod.slots, { tier: f.tier, location: place, boosts: ctx.boosts }, rng);
    const price = priceOf(f, muts, size, kg);
    const first = !s.book[f.id];
    s.book[f.id] = (s.book[f.id] ?? 0) + 1;
    s.caught += 1; s.byLoc[place] = (s.byLoc[place] ?? 0) + 1;
    if (!s.visited.includes(place)) s.visited.push(place);
    const st = s.stats;
    st.mutated += muts.length ? 1 : 0; st.maxStack = Math.max(st.maxStack, muts.length);
    st.agonoic += muts.includes('agonoic') ? 1 : 0; st.cosmic += muts.includes('cosmic') ? 1 : 0;
    st.giants += size === 'giant' || size === 'colossal' ? 1 : 0; st.colossal += size === 'colossal' ? 1 : 0; st.tiny += size === 'tiny' ? 1 : 0;
    s.money += price; s.earned += price; s.sold += price; fishIncome += price; catchLog.push([s.t, price]);
    addXp(model.catchXp({ tier: f.tier, secret: !!f.secret, mutations: muts, size, firstCatch: first, level: s.level }, rng));
    upkeep();
  }
  // typical income: inside each stretch between two milestone levels, cap every catch at that stretch's 95th percentile
  // so one huge mutated fish cannot inflate the rate, then divide by the minutes the stretch took
  const typical = {};
  const ms = P.milestoneLevels;
  for (let i = 1; i < ms.length; i++) {
    const t0 = tMilestone[ms[i - 1]] ?? 0, t1 = tMilestone[ms[i]];
    if (t1 == null) continue;
    const prices = catchLog.filter(([t]) => t > t0 && t <= t1).map(([, p]) => p).sort((a, b) => a - b);
    if (!prices.length) continue;
    const cap = prices[Math.min(prices.length - 1, Math.floor(prices.length * P.incomeCapQuantile))];
    typical[ms[i]] = prices.reduce((sum, p) => sum + Math.min(p, cap), 0) / ((t1 - t0) / 60);
  }
  const xpPerMin = {};
  for (const b of P.xpBands) if (bandSec[b]) xpPerMin[b] = bandXp[b] / (bandSec[b] / 60);
  return { typical, tMilestone, iMilestone, tLevel, tAfford, tBought, walletAtGate, xpPerMin, finalLevel: s.level, minutes: s.t / 60, types: Object.keys(s.book).length };
}

const median = (xs) => { const a = xs.filter((x) => x != null).sort((x, y) => x - y); if (!a.length) return null; return a.length < xs.length / 2 ? null : a[Math.floor(a.length / 2)]; };
const mins = (sec) => (sec == null ? null : Math.round((sec / 60) * 10) / 10);

const model = await loadModel();
const runs = Array.from({ length: SEEDS }, (_, i) => run(model, 1000 + i * 7919));
const out = {
  model: MODEL, seeds: SEEDS,
  milestones: Object.fromEntries(P.milestoneLevels.map((m) => [m, mins(median(runs.map((r) => r.tMilestone[m])))])),
  typicalIncome: Object.fromEntries(P.milestoneLevels.map((m) => [m, median(runs.map((r) => r.typical[m]))])),
  income: Object.fromEntries(P.milestoneLevels.map((m) => [m, median(runs.map((r) => r.iMilestone[m]))])),
  xpPerMin: Object.fromEntries(P.xpBands.map((b) => [b, Math.round(median(runs.map((r) => r.xpPerMin[b])) ?? 0) || null])),
  rods: rods.map((r) => ({
    id: r.id, name: r.name, price: r.price, level: r.level, special: r.unlock ? Object.keys(r.unlock).find((k) => k !== 'text') : null,
    minLevel: mins(median(runs.map((x) => x.tLevel[r.id]))),
    minAfford: buyable(r) ? mins(median(runs.map((x) => x.tAfford[r.id]))) : null,
    minBought: mins(median(runs.map((x) => x.tBought[r.id]))),
    walletAtGate: median(runs.map((x) => x.walletAtGate[r.id])),
  })),
  speciesAtEnd: median(runs.map((r) => r.types)), finalLevel: median(runs.map((r) => r.finalLevel)),
};
if (args.out) { fs.mkdirSync(args.out.replace(/[^/\\]+$/, ''), { recursive: true }); fs.writeFileSync(args.out, JSON.stringify(out, null, 1)); }

const fmt = (m) => (m == null ? '  never' : m >= 120 ? `${(m / 60).toFixed(1)}h` : `${m.toFixed(0)}m`);
console.log(`\n== ${MODEL.toUpperCase()} (median of ${SEEDS} runs, up to ${P.hoursMax}h, final level ${out.finalLevel}) ==`);
console.log('Minutes to reach level:', P.milestoneLevels.map((m) => `L${m}: ${fmt(out.milestones[m])}`).join('  '));
console.log('XP per minute by level band:', P.xpBands.map((b) => `${b}+: ${out.xpPerMin[b] ?? '-'}`).join('  '));
console.log('\nrod'.padEnd(22), 'price'.padStart(15), 'gate'.padStart(5), 'afford'.padStart(8), 'level'.padStart(8), 'gap'.padStart(8));
for (const r of out.rods) {
  const gap = r.minAfford != null && r.minLevel != null ? r.minLevel - r.minAfford : null;
  console.log(r.name.padEnd(21), (r.special ? `(${r.special})` : r.price.toLocaleString('en')).padStart(15), String(r.level).padStart(5), fmt(r.minAfford).padStart(8), fmt(r.minLevel).padStart(8), (gap == null ? '' : (gap > 0 ? '+' : '') + fmt(Math.abs(gap) * Math.sign(gap || 1))).padStart(8));
}
