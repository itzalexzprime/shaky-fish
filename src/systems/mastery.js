import { MASTERY, QUEST_TEMPLATES, questTemplate } from '../data/mastery.js';
import { rods, rodById } from '../data/rods.js';
import { store } from './store.js';
import { pickFish } from './roll.js';

// Rod mastery: quests that only count while that rod is in hand, one random buff when they are all done, and streaks.
// State lives in save.mastery = { rods: { [rodId]: entry }, streak: { n, rod, best } }
//   entry = { status: 'active' | 'mastered', times, seed, quests: [{ type, n, tier?, progress, seen? }], buff }
// Everything here replaces objects instead of editing them (the save is replaced, never edited in place).

const knownRod = (id) => rods.some((r) => r.id === id);
const mulberry32 = (seed) => () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const between = ([lo, hi], rng) => lo + rng() * (hi - lo);
const round = (v, places) => Math.round(v * 10 ** places) / 10 ** places;

// ---------------- quests ----------------
// Picks the quests for a rod from a seed. Types never repeat. Templates in `avoid` are used only if the pool runs short,
// so a redo gives a different set.
export function pickQuests(rod, seed, avoid = []) {
  const rng = mulberry32(seed);
  const order = QUEST_TEMPLATES.map((t) => t.id);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const ranked = [...order.filter((id) => !avoid.includes(id)), ...order.filter((id) => avoid.includes(id))];
  return ranked.slice(0, MASTERY.questCount(rod)).map((id) => ({ type: id, ...questTemplate[id].target(rod), progress: 0, ...(questTemplate[id].distinct ? { seen: [] } : {}) }));
}

const newEntry = (rod, rng, times = 0, avoid = []) => ({
  status: 'active', times, seed: Math.floor(rng() * 2147483647), buff: null,
  quests: pickQuests(rod, Math.floor(rng() * 2147483647), avoid),
});

// An entry from an old or odd save may be half-formed. Anything unusable is rebuilt rather than trusted.
function usable(e) {
  if (!e || typeof e !== 'object') return null;
  if (e.status !== 'active' && e.status !== 'mastered') return null;
  const quests = Array.isArray(e.quests) ? e.quests.filter((q) => q && questTemplate[q.type] && Number.isFinite(q.n) && q.n > 0) : [];
  if (e.status === 'active' && !quests.length) return null;
  if (e.status === 'mastered' && !e.buff) return null;
  return { ...e, quests, times: Number.isInteger(e.times) && e.times >= 0 ? e.times : 0 };
}

export const entryOf = (rodId) => usable(store.get().mastery.rods[rodId]) ?? null;
const putEntry = (m, rodId, entry) => ({ ...m, rods: { ...m.rods, [rodId]: entry } });

// ---------------- buffs ----------------
// One buff, rolled when the last quest finishes. Rods with plenty of haste never roll the haste buff (it would do nothing).
export function rollBuff(rod, rng = Math.random) {
  const R = MASTERY.ranges;
  const weights = { ...MASTERY.buffWeights };
  if (rod.haste >= MASTERY.hasteBuffMaxBase) weights.haste = 0;
  const total = Object.values(weights).reduce((a, b) => a + b, 0);
  let x = rng() * total;
  let kind = MASTERY.buffKinds[MASTERY.buffKinds.length - 1];
  for (const k of MASTERY.buffKinds) {
    x -= weights[k];
    if (x < 0) { kind = k; break; }
  }
  switch (kind) {
    case 'luck': return { kind, mul: round(between(R.luckMul, rng), 2) };
    case 'haste': return { kind, points: Math.round(between(R.hastePoints, rng)) };
    case 'size': return { kind, k: round(between(R.sizeK, rng), 2) };
    case 'mutation': return { kind, mutation: MASTERY.mutationPool[Math.floor(rng() * MASTERY.mutationPool.length)], boost: round(between(R.mutationBoost, rng), 1) };
    case 'passives': {
      const pool = [...MASTERY.passivePool];
      const first = pool.splice(Math.floor(rng() * pool.length), 1)[0];
      return { kind, passives: [first, pool[Math.floor(rng() * pool.length)]] };
    }
    default: return { kind: 'null' };
  }
}

const luckWith = (rod, mul) => Math.round(Math.max(rod.luck * mul, rod.luck + (mul - 1) * 100)); // the floor keeps weak rods from gaining nothing
const PASSIVE = { fastBites: (e) => ({ ...e, fastBites: true }), slowDrift: (e) => ({ ...e, slowDrift: true }), grip: (e) => ({ ...e, grip: true }),
  gust: (e) => ({ ...e, gust: Math.max(e.gust ?? 0, 2) }), deepFreeze: (e) => ({ ...e, deepFreeze: true }), revealHidden: (e) => ({ ...e, revealHidden: true }),
  bonusFish: (e) => ({ ...e, bonusFish: true }), immuneLightning: (e) => ({ ...e, immuneLightning: true }) };

// The rod with its mastery buff merged in, like an enchant. A rod that is not mastered comes back as it was.
export function masteredRod(rod, entry) {
  const b = entry?.status === 'mastered' ? entry.buff : null;
  if (!b) return rod;
  let luck = rod.luck, haste = rod.haste, effects = { ...rod.effects, mastered: true };
  const boost = (id, x) => { effects = { ...effects, mutBoost: { ...(effects.mutBoost ?? {}), [id]: (effects.mutBoost?.[id] ?? 1) * x } }; };
  switch (b.kind) {
    case 'luck': luck = luckWith(rod, b.mul); break;
    case 'haste': haste += b.points; break;
    case 'mutation': boost(b.mutation, b.boost); break;
    case 'size': effects.sizeBoost = b.k; break;
    case 'passives': for (const p of b.passives) effects = PASSIVE[p]?.(effects) ?? effects; break;
    case 'null': luck = luckWith(rod, MASTERY.ranges.nullLuckMul); haste += MASTERY.ranges.nullHaste; effects.nullSwap = true; boost('null', 1); break;
    default: return rod;
  }
  return { ...rod, luck, haste, effects };
}

// ---------------- catching and streaks ----------------
const advance = (q, c) => {
  const t = questTemplate[q.type];
  if (t.distinct) {
    const seen = q.seen?.includes(c.fishId) ? q.seen : [...(q.seen ?? []), c.fishId];
    return { ...q, seen, progress: seen.length };
  }
  return t.counts(c, q) ? { ...q, progress: q.progress + 1 } : q;
};

// Called after every main catch. ctx = { rodId, tier, mutated, size, night, weather, location, fishId }.
// Returns { completed, streak, buff } so the screen can celebrate.
export function onCatch(ctx, rng = Math.random) {
  const s = store.get();
  if (!s.ownedRods.includes(ctx.rodId) || !knownRod(ctx.rodId)) return { completed: false, streak: 0, buff: null };
  const prev = s.mastery.streak;
  const rod = rodById(ctx.rodId);
  let entry = usable(s.mastery.rods[ctx.rodId]) ?? newEntry(rod, rng, Number.isInteger(s.mastery.rods[ctx.rodId]?.times) ? s.mastery.rods[ctx.rodId].times : 0);
  // A streak belongs to a rod that is already mastered. The catch that finishes the last quest is not part of one.
  const mastered = entry.status === 'mastered';
  const n = mastered ? (prev.rod === ctx.rodId ? prev.n + 1 : 1) : 0;
  const streak = mastered ? { n, rod: ctx.rodId, best: Math.max(prev.best, n) } : prev.rod === ctx.rodId && prev.n === 0 ? prev : { ...prev, n: 0, rod: ctx.rodId };
  let completed = false;
  if (entry.status === 'active') {
    const quests = entry.quests.map((q) => advance(q, ctx));
    entry = { ...entry, quests };
    if (quests.every((q) => q.progress >= q.n)) { entry = { ...entry, status: 'mastered', buff: rollBuff(rod, rng) }; completed = true; }
  }
  store.set({ mastery: { ...putEntry(s.mastery, ctx.rodId, entry), streak } });
  return { completed, streak: n, buff: completed ? entry.buff : null };
}

const setStreak = (patch) => { const m = store.get().mastery; store.set({ mastery: { ...m, streak: { ...m.streak, ...patch } } }); };
export const onEscape = () => { if (store.get().mastery.streak.n) setStreak({ n: 0 }); };
export function onRodChange(rodId) {
  const st = store.get().mastery.streak;
  if (st.rod !== rodId) setStreak({ n: 0, rod: rodId });
}

// Starts mastery over: the buff, the skin and all progress go, and the new quests share no template with the old ones.
export function redo(rodId, rng = Math.random) {
  if (!knownRod(rodId)) return null;
  const s = store.get();
  const old = usable(s.mastery.rods[rodId]);
  const entry = newEntry(rodById(rodId), rng, (old?.times ?? 0) + 1, (old?.quests ?? []).map((q) => q.type));
  const streak = s.mastery.streak.rod === rodId ? { ...s.mastery.streak, n: 0 } : s.mastery.streak;
  store.set({ mastery: { ...putEntry(s.mastery, rodId, entry), streak } });
  return entry;
}

// ---------------- the golden skin ----------------
// Every mastered rod turns gold: its own colours pulled most of the way toward gold, with gold sparkles at the tip.
const GOLD = 0xc9a23a;
const mix = (a, b, t) => [16, 8, 0].reduce((out, shift) => out | (Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t) << shift), 0);
const goldSkins = new Map();
export function goldenSkinFor(rod) {
  if (!goldSkins.has(rod.id)) goldSkins.set(rod.id, { id: 'golden', name: 'Golden', shaft: mix(rod.look.shaft, GOLD, 0.75), tip: mix(rod.look.tip, 0xfff0b8, 0.7), particles: [0xf2b84b, 0xfff0b8, 0xffffff], kind: 'star' });
  return goldSkins.get(rod.id);
}

// ---------------- streak bonuses ----------------
export { streakBonus, flamyBoost } from './streak.js';

// ---------------- the Null Rod swap ----------------
// The reel rerolls the fish at double luck and never gives a lower tier or the same fish. Returns null if nothing fits
// (and for secret fish), so the player keeps what they had. ctx is the same shape pickFish takes.
export function swapFish(current, ctx, rng = Math.random) {
  if (current.secret) return null;
  for (let i = 0; i < 30; i++) {
    const next = pickFish({ ...ctx, luck: (ctx.luck ?? 0) * 2 }, rng);
    if (next && !next.secret && next.id !== current.id && next.tier >= current.tier) return next;
  }
  return null;
}
