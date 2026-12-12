import { balance } from '../data/balance.js';
import { mutations } from '../data/mutations.js';

// All XP maths in one place, with no game state, so the game and tools/sim use exactly the same rules.
// Every number comes from balance.xp.
const X = balance.xp;
const MUTATION_KIND = Object.fromEntries(mutations.map((m) => [m.id, m.kind]));

export const maxLevel = X.maxLevel;
export const xpForNext = (level) => Math.floor(X.base * Math.pow(level, X.power));

// The pace multiplier for a level: straight lines between anchors on a log scale (so it stays smooth).
export function paceAt(level, pace = X.pace) {
  if (level <= pace[0][0]) return pace[0][1];
  for (let i = 1; i < pace.length; i++) {
    const [l1, m1] = pace[i];
    if (level <= l1) {
      const [l0, m0] = pace[i - 1];
      const t = (Math.log(level) - Math.log(l0)) / (Math.log(l1) - Math.log(l0));
      return Math.exp(Math.log(m0) + t * (Math.log(m1) - Math.log(m0)));
    }
  }
  return pace[pace.length - 1][1];
}

// Multiplier from a fish's mutations: each good one multiplies, bad ones do nothing.
export function mutationXpMult(ids = []) {
  let m = 1;
  for (const id of ids) {
    if (X.mutationMult[id]) m *= X.mutationMult[id];
    else if (MUTATION_KIND[id] === 'good') m *= 1.5;
  }
  return Math.min(X.maxMutationMult, m);
}

const toXp = (level, pct) => Math.max(1, Math.round((xpForNext(level) * pct * paceAt(level)) / 100));
const capped = (level, xp) => Math.min(xp, Math.round(xpForNext(level) * X.maxLevelsPerCatch));

// ctx: { tier, secret, mutations, size, firstCatch, level, xpMult, boost }  (xpMult is for events such as XP Rush; boost stacks on top, after the cap)
export function catchXp(ctx, rng = Math.random) {
  const [lo, hi] = ctx.secret ? [X.secretPct, X.secretPct] : X.catchPct[ctx.tier];
  let pct = lo + (hi - lo) * rng();
  if (ctx.firstCatch) pct += X.firstCatchPct[ctx.secret ? 6 : ctx.tier];
  pct *= mutationXpMult(ctx.mutations) * (X.sizeMult[ctx.size] ?? 1) * (ctx.xpMult ?? 1);
  return Math.round(capped(ctx.level, toXp(ctx.level, pct)) * (ctx.boost ?? 1));
}

const cappedReward = (level, xp) => Math.min(xp, Math.round(xpForNext(level) * X.maxLevelsPerReward));
// `boost` is an event multiplier (the Christmas Event). It is applied after the caps, so it always shows.
export const questXp = (q, level, boost = 1) => Math.round(cappedReward(level, toXp(level, X.questPct[q.type] ?? X.questPct.catch)) * boost);
export const achievementXp = (a, level, boost = 1) => Math.round(cappedReward(level, toXp(level, X.achievementPct * (a.skin ? X.achievementSkinMult : 1))) * boost);

// Adds XP and rolls over levels. Never lowers a level. Returns the new { xp, level } and how many levels were gained.
export function advance({ xp, level }, amount) {
  const start = level;
  xp += amount;
  while (level < X.maxLevel && xp >= xpForNext(level)) {
    xp -= xpForNext(level);
    level += 1;
  }
  if (level >= X.maxLevel) xp = 0;
  return { xp, level, gained: level - start };
}

// Every XP point a player has ever earned, from their level and the XP inside it (used by the save checks).
const TOTAL_BEFORE = (() => { const t = [0, 0]; for (let l = 1; l <= X.maxLevel; l++) t.push(t[l] + xpForNext(l)); return t; })();
export const totalXp = (level, xp) => (TOTAL_BEFORE[Math.min(Math.max(1, level), X.maxLevel)] ?? 0) + Math.max(0, xp);

export const xpModel = { xpForNext, maxLevel, catchXp, questXp, achievementXp, advance };
