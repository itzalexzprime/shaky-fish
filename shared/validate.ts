import { fishById } from '../src/data/fish.ts';
import { mutations } from '../src/data/mutations.ts';
import { balance } from '../src/data/balance.ts';
import { priceOf } from '../src/systems/roll.ts';
import { KNOWN_TITLES } from './titles.ts';
import { rods } from '../src/data/rods.ts';
import { cosmeticOf } from '../src/data/cosmetics.ts';
import { frameById } from '../src/data/frames.ts';
import { characterById } from '../src/data/characters.ts';
import { BANNER, sceneById } from './banner.ts';
import type { BannerChoice, Claim, Fish, Profile, Size } from './types.ts';

/** What a client claims, before anything is checked. */
interface RawCatch { fishId?: unknown; kg?: unknown; size?: unknown; mutations?: unknown; rod?: unknown }
interface RawProfile { level?: unknown; titles?: unknown; title?: unknown; rarest?: unknown; shelf?: unknown; nameColor?: unknown; frame?: unknown; character?: unknown; rod?: unknown; types?: unknown; banner?: { scene?: unknown; fish?: unknown; photo?: unknown } | null }
export type Failure = { ok: false; reason: string };
export type CatchResult = Failure | { ok: true; fish: Fish; price: number; claim: Claim };
export type ProfileResult = Failure | { ok: true; profile: Profile };

// The server cannot see how a catch was rolled, but it can check that what a client claims is possible:
// a real fish, a weight inside its range, valid mutations, and the right price for them.

const MUTATION_IDS = new Set(mutations.map((m) => m.id));
const ROD_SLOTS = Object.fromEntries(rods.map((r) => [r.id, r.slots]));
export const MACHINE_MAX_MUTATIONS = 3; // the mutation machine can reach this many on any rod
// Reasons that an honest game can never produce. Only these count as strikes; 'size' is soft because weights are rounded to 0.01.
export const HARD_REASONS = new Set(['shape', 'fish', 'weight', 'secret', 'mutations', 'rod']);
const fail = (reason: string): Failure => ({ ok: false, reason });

// Where a weight sits in its fish's range on the same 0..1 scale as the size roll.
function rollPosition(f: Fish, kg: number) {
  const [min, max] = f.kg;
  return Math.pow(Math.max(0, Math.min(1, (kg - min) / (max - min))), 1 / balance.weight.skew);
}

export function validateCatch(input: unknown): CatchResult {
  if (!input || typeof input !== 'object') return fail('shape');
  const c = input as RawCatch;
  const f = typeof c.fishId === 'string' && Object.hasOwn(fishById, c.fishId) ? fishById[c.fishId] : null; // hasOwn: 'constructor' and friends are not fish
  if (!f) return fail('fish');
  const kg = c.kg;
  if (typeof kg !== 'number' || !Number.isFinite(kg) || kg < f.kg[0] - 0.01 || kg > f.kg[1] + 0.01) return fail('weight');
  if (f.secret && ((c.size ?? null) !== null || ((c.mutations ?? []) as { length?: number }).length)) return fail('secret');
  const size = c.size ?? null;
  if (size !== null && size !== 'tiny' && size !== 'giant' && size !== 'colossal') return fail('size');
  const muts = (c.mutations ?? []) as string[]; // checked to be an array of known ids below
  if (c.rod != null && !(typeof c.rod === 'string' && Object.hasOwn(ROD_SLOTS, c.rod))) return fail('rod'); // not `in`: 'toString' would pass and turn the slot cap into NaN
  // the rod that made the catch limits the mutations (an older game sends no rod, so it only gets the global cap)
  const cap = c.rod != null ? Math.max(ROD_SLOTS[c.rod as string], MACHINE_MAX_MUTATIONS) : 5;
  if (!Array.isArray(muts) || muts.length > cap) return fail('mutations');
  if (new Set(muts).size !== muts.length) return fail('mutations');
  for (const id of muts) {
    if (!MUTATION_IDS.has(id)) return fail('mutations');
    const m = mutations.find((x) => x.id === id)!; // MUTATION_IDS has it
    if (m.onlyTiers && !m.onlyTiers.includes(f.tier)) return fail('mutations');
    if (m.onlyLocations && !f.loc.some((l) => m.onlyLocations!.includes(l)) && f.zone !== 'global') return fail('mutations');
  }
  const u = rollPosition(f, kg);
  if (size === 'giant' && u < balance.size.giantAbove - 0.03) return fail('size');
  if (size === 'colossal' && u < balance.size.colossalAbove - 0.03) return fail('size');
  if (size === 'tiny' && u > balance.size.tinyBelow + 0.03) return fail('size');
  return { ok: true, fish: f, price: priceOf(f, muts, size as Parameters<typeof priceOf>[2], kg), claim: { fishId: f.id, kg: Math.round(kg * 100) / 100, size: size as Size | null, mutations: [...muts], ...(c.rod != null ? { rod: c.rod as string } : {}) } };
}

export function validateProfile(input: unknown): ProfileResult {
  if (!input || typeof input !== 'object') return fail('shape');
  const p = input as RawProfile;
  const level = p.level as number;
  if (!Number.isInteger(level) || level < 1 || level > balance.xp.maxLevel) return fail('level');
  const titles = Array.isArray(p.titles) ? p.titles : null;
  if (!titles || titles.length > 60 || new Set(titles).size !== titles.length) return fail('titles');
  if (!titles.every((t) => typeof t === 'string' && KNOWN_TITLES.has(t))) return fail('titles');
  const title = p.title ?? null;
  if (title !== null && !titles.includes(title)) return fail('title');
  let rarest: Claim | null = null;
  if (p.rarest != null) {
    const r = validateCatch(p.rarest);
    if (!r.ok) return fail('rarest');
    rarest = { ...r.claim, price: r.price };
  }
  const shelfIn = p.shelf ?? [];
  if (!Array.isArray(shelfIn) || shelfIn.length > 5) return fail('shelf');
  const shelf: Claim[] = [];
  for (const item of shelfIn) {
    const r = validateCatch(item);
    if (!r.ok) return fail('shelf');
    shelf.push({ ...r.claim, price: r.price });
  }
  const nameColor = cosmeticOf('nameColor', p.nameColor);
  const known = (map: object, id: unknown) => (typeof id === 'string' && Object.hasOwn(map, id) ? id : null);
  const frame = known(frameById, p.frame) ?? cosmeticOf('frame', p.frame);
  // the parts added for New Year 2026: an older game does not send them, and anything unknown is simply left out
  const character = known(characterById, p.character);
  const rod = known(ROD_SLOTS, p.rod);
  const types = Number.isInteger(p.types) && (p.types as number) >= 0 && (p.types as number) <= Object.keys(fishById).length ? p.types as number : null;
  const scene = known(sceneById, p.banner?.scene);
  const banner = scene ? { scene, fish: (Array.isArray(p.banner!.fish) ? p.banner!.fish : []).slice(0, BANNER.fish).filter((id: unknown) => known(fishById, id)), photo: p.banner!.photo === true } : null; // a known scene came from p.banner
  return { ok: true, profile: { level, title: title as string | null, titles: titles as string[], rarest, shelf, ...(nameColor ? { nameColor } : {}), ...(frame ? { frame } : {}), ...(character ? { character } : {}), ...(rod ? { rod } : {}), ...(types !== null ? { types } : {}), ...(banner ? { banner: banner as BannerChoice } : {}) } };
}
