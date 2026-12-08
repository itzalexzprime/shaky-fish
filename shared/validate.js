import { fishById } from '../src/data/fish.js';
import { mutations } from '../src/data/mutations.js';
import { balance } from '../src/data/balance.js';
import { priceOf } from '../src/systems/roll.js';
import { KNOWN_TITLES } from './titles.js';

// The server cannot see how a catch was rolled, but it can check that what a client claims is possible:
// a real fish, a weight inside its range, valid mutations, and the right price for them.

const MUTATION_IDS = new Set(mutations.map((m) => m.id));
const fail = (reason) => ({ ok: false, reason });

// Where a weight sits in its fish's range on the same 0..1 scale as the size roll.
function rollPosition(f, kg) {
  const [min, max] = f.kg;
  return Math.pow(Math.max(0, Math.min(1, (kg - min) / (max - min))), 1 / balance.weight.skew);
}

export function validateCatch(c) {
  if (!c || typeof c !== 'object') return fail('shape');
  const f = fishById[c.fishId];
  if (!f) return fail('fish');
  const kg = c.kg;
  if (typeof kg !== 'number' || !Number.isFinite(kg) || kg < f.kg[0] - 0.01 || kg > f.kg[1] + 0.01) return fail('weight');
  if (f.secret && ((c.size ?? null) !== null || (c.mutations ?? []).length)) return fail('secret');
  const size = c.size ?? null;
  if (size !== null && size !== 'tiny' && size !== 'giant' && size !== 'colossal') return fail('size');
  const muts = c.mutations ?? [];
  if (!Array.isArray(muts) || muts.length > 3) return fail('mutations');
  if (new Set(muts).size !== muts.length) return fail('mutations');
  for (const id of muts) {
    if (!MUTATION_IDS.has(id)) return fail('mutations');
    const m = mutations.find((x) => x.id === id);
    if (m.onlyTiers && !m.onlyTiers.includes(f.tier)) return fail('mutations');
    if (m.onlyLocations && !f.loc.some((l) => m.onlyLocations.includes(l)) && f.zone !== 'global') return fail('mutations');
  }
  const u = rollPosition(f, kg);
  if (size === 'giant' && u < balance.size.giantAbove - 0.03) return fail('size');
  if (size === 'colossal' && u < balance.size.colossalAbove - 0.03) return fail('size');
  if (size === 'tiny' && u > balance.size.tinyBelow + 0.03) return fail('size');
  return { ok: true, fish: f, price: priceOf(f, muts, size, kg), claim: { fishId: f.id, kg: Math.round(kg * 100) / 100, size, mutations: [...muts] } };
}

export function validateProfile(p) {
  if (!p || typeof p !== 'object') return fail('shape');
  const level = p.level;
  if (!Number.isInteger(level) || level < 1 || level > balance.xp.maxLevel) return fail('level');
  const titles = Array.isArray(p.titles) ? p.titles : null;
  if (!titles || titles.length > 60 || new Set(titles).size !== titles.length) return fail('titles');
  if (!titles.every((t) => typeof t === 'string' && KNOWN_TITLES.has(t))) return fail('titles');
  const title = p.title ?? null;
  if (title !== null && !titles.includes(title)) return fail('title');
  let rarest = null;
  if (p.rarest != null) {
    const r = validateCatch(p.rarest);
    if (!r.ok) return fail('rarest');
    rarest = { ...r.claim, price: r.price };
  }
  const shelfIn = p.shelf ?? [];
  if (!Array.isArray(shelfIn) || shelfIn.length > 5) return fail('shelf');
  const shelf = [];
  for (const item of shelfIn) {
    const r = validateCatch(item);
    if (!r.ok) return fail('shelf');
    shelf.push({ ...r.claim, price: r.price });
  }
  return { ok: true, profile: { level, title, titles, rarest, shelf } };
}
