import { relics } from '../data/relics.ts';
import { enchantById } from '../data/enchants.ts';
import { itemPrice } from './roll.ts';
import { fx } from './adminState.ts';
import { fishById } from '../data/fish.ts';
import { store } from './store.ts';
import type { Conditions, Counts, Rng, Rod, Save } from '../../shared/types.ts';
import type { Outcome, Result } from './actions.ts';

// ---------------- enchanted rods ----------------
// An enchant is plain data merged into the rod, so everything that reads a rod (rolls, reel, mutations) just works.
export function enchantedRod(rod: Rod, enchantId: string | null | undefined): Rod {
  const en = enchantById[enchantId as string];
  if (!en) return rod;
  const f = en.effect;
  const e = rod.effects ?? {};
  const mutBoost = { ...(e.mutBoost ?? {}) };
  for (const [id, x] of Object.entries(f.mutBoost ?? {})) mutBoost[id] = (mutBoost[id] ?? 1) * x;
  return {
    ...rod,
    luck: Math.round(rod.luck * (f.luckMul ?? 1)),
    control: Math.max(0, rod.control + (f.control ?? 0)),
    haste: Math.max(0, rod.haste + (f.haste ?? 0)),
    effects: {
      ...e,
      mutBoost,
      grip: e.grip || f.grip || undefined,
      gust: Math.max(e.gust ?? 0, f.gust ?? 0) || undefined,
      dayLuck: f.dayLuck ? (e.dayLuck ?? 1) * f.dayLuck : e.dayLuck,
      nightLuck: f.nightLuck ? (e.nightLuck ?? 1) * f.nightLuck : e.nightLuck,
      exoticDeep: f.exoticDeep ? (e.exoticDeep ?? 1) * f.exoticDeep : e.exoticDeep,
    },
  };
}

export function enchantStatus(state: Save, rodId: string, enchantId: string): Outcome<{ replaces: string | null }> & { replaces?: string | null } {
  const en = enchantById[enchantId];
  if (!en) return { ok: false, reason: 'No such enchant' };
  if (!state.ownedRods.includes(rodId)) return { ok: false, reason: 'You do not own that rod' };
  if (state.enchants[rodId] === enchantId) return { ok: false, reason: 'Already on this rod' };
  const missing = Object.entries(en.cost).filter(([id, n]) => (state.relics[id] ?? 0) < n);
  if (missing.length) return { ok: false, reason: `Needs ${missing.map(([id, n]) => `${n} ${relics.find((r) => r.id === id)?.name ?? id}`).join(', ')}` };
  if (state.money < en.money) return { ok: false, reason: 'Not enough D' };
  return { ok: true, replaces: state.enchants[rodId] ?? null };
}

// Puts an enchant on a rod. A rod holds one: a new enchant replaces the old one, and the old one is lost.
export function applyEnchant(rodId: string, enchantId: string): Outcome<{ replaced: string | null }> {
  const state = store.get();
  const st = enchantStatus(state, rodId, enchantId);
  if (!st.ok) return st;
  const en = enchantById[enchantId];
  const rel = { ...state.relics };
  for (const [id, n] of Object.entries(en.cost)) rel[id] -= n;
  store.set({ money: state.money - en.money, relics: rel, enchants: { ...state.enchants, [rodId]: enchantId } });
  return { ok: true, replaced: st.replaces };
}

// ---------------- relic drops ----------------
// c: world conditions (night, event). Returns { relicId: 1 } or {}. rng is injectable for tests.
export function rollRelicDrops({ tier, c }: { tier: number; c: Pick<Conditions, 'night' | 'event'> }, rng: Rng = Math.random): Counts {
  const out: Counts = {};
  for (const r of relics) {
    if (r.night && !c.night) continue;
    if (r.minTier != null && tier < r.minTier) continue;
    if (r.event && c.event?.id !== r.event) continue;
    let chance = r.chance;
    if (r.id === 'stardust' && c.event?.id === 'meteor') chance = 0.12;
    if (r.group !== 'event') chance = Math.min(1, chance * fx().relicMult); // Relic Rain leaves Event relics alone
    if (rng() < chance) out[r.id] = 1;
  }
  return out;
}

// ---------------- Mutation Machine ----------------
export const MACHINE = { level: 100, quests: ['h1', 'h2'], costShare: 0.25, maxMutations: 3, badShare: 0.3 };
const GOOD: [string, number][] = [['golden', 30], ['greedy', 30], ['shaky', 25], ['electric', 10], ['ghost', 5], ['prismatic', 2]];
const BAD: [string, number][] = [['unlucky', 20], ['small', 15]];

export function machineAccess(state: Save = store.get()): Outcome {
  if (state.level < MACHINE.level) return { ok: false, reason: `Reach level ${MACHINE.level}` };
  if (!MACHINE.quests.every((q) => state.quests[q]?.claimed)) return { ok: false, reason: "Finish Hermes's two quests at Olymp Shore" };
  return { ok: true };
}

export const machineCost = (item: { price: number }) => Math.max(1, Math.round(item.price * MACHINE.costShare));

function pick(list: [string, number][], rng: Rng, exclude: string[]) {
  const pool = list.filter(([id]) => !exclude.includes(id));
  const total = pool.reduce((s, [, w]) => s + w, 0);
  if (!total) return null;
  let x = rng() * total;
  return (pool.find(([, w]) => (x -= w) <= 0) ?? pool[0])[0];
}

// Costs about a quarter of the fish's value and adds one mutation. Usually a good one, sometimes a bad one.
export function useMachine(uid: number, rng: Rng = Math.random): Outcome<{ mutation: string; bad: boolean; cost: number; before: number; after: number }> {
  const state = store.get();
  const acc = machineAccess(state);
  if (!acc.ok) return acc;
  const item = state.bag.find((i) => i.uid === uid);
  if (!item || item.kind === 'junk' || !item.fishId) return { ok: false, reason: 'Pick a fish from your bag' };
  const f = fishById[item.fishId];
  if (f.secret) return { ok: false, reason: 'Secret fish refuse the machine' };
  if (item.mutations.length >= MACHINE.maxMutations) return { ok: false, reason: 'This fish already has the most mutations it can hold' };
  const cost = machineCost(item);
  if (state.money < cost) return { ok: false, reason: 'Not enough D' };
  const bad = rng() < MACHINE.badShare;
  const id = pick(bad ? BAD : GOOD, rng, item.mutations) ?? pick(bad ? GOOD : BAD, rng, item.mutations);
  if (!id) return { ok: false, reason: 'Nothing left to add' };
  const mutations = [...item.mutations, id];
  const price = itemPrice(f, { ...item, mutations });
  const entry = state.book[item.fishId];
  store.set({
    money: state.money - cost,
    bag: state.bag.map((i) => (i.uid === uid ? { ...i, mutations, price } : i)),
    book: entry ? { ...state.book, [item.fishId]: { ...entry, mutations: [...new Set([...entry.mutations, id])] } } : state.book,
  });
  return { ok: true, mutation: id, bad, cost, before: item.price, after: price };
}

// ---------------- Owl's Land elevator ----------------
export const ELEVATOR = { token: 4000, pass: 100000 };
export function buyElevatorToken(): Result {
  const s = store.get();
  if (s.elevator.pass) return { ok: false, reason: 'You already have the unlimited pass' };
  if (s.money < ELEVATOR.token) return { ok: false, reason: 'Not enough D' };
  store.set({ money: s.money - ELEVATOR.token, elevator: { ...s.elevator, tokens: s.elevator.tokens + 1 } });
  return { ok: true };
}
export function buyElevatorPass(): Result {
  const s = store.get();
  if (s.elevator.pass) return { ok: false, reason: 'You already have the pass' };
  if (s.money < ELEVATOR.pass) return { ok: false, reason: 'Not enough D' };
  store.set({ money: s.money - ELEVATOR.pass, elevator: { ...s.elevator, pass: true } });
  return { ok: true };
}
