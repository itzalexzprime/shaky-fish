import { balance } from '../data/balance.ts';
import { fish, fishAvailable } from '../data/fish.ts';
import { mutations } from '../data/mutations.ts';
import { locationById } from '../data/locations.ts';
import { junk, treasure } from '../data/junk.ts';
import { rodById } from '../data/rods.ts';
import { fx } from './adminState.ts';
import type { Conditions, Counts, Fish, Mutation, Rng, Size } from '../../shared/types.ts';
import type { JunkItem, TreasureItem } from '../data/junk.ts';

/** Where and how a cast is being made. */
export interface SpotContext { luck?: number; location: string; conditions: Conditions; revealHidden?: boolean; zone?: 'near' | 'far'; rareBoost?: number; exoticBoost?: number; maxTier?: number | null }
export interface MutationOptions { tier?: number; location?: string; boosts?: Counts; fixed?: Counts }
export type JunkRoll = { kind: 'junk'; item: JunkItem } | { kind: 'treasure'; item: TreasureItem; money: number; bait: Counts };

// Tier weights for a spot, with luck applied. Tiers with nothing to catch right now get weight 0,
// so a rare tier that has no fish here simply does not exist instead of stealing a lower fish.
export function tierWeightsFor({ luck = 0, location, conditions, revealHidden = false, zone = 'near', rareBoost = 1, exoticBoost = 1 }: SpotContext): number[] {
  const loc = locationById(location);
  const base = (zone === 'far' ? loc.far?.tierWeights : loc.tierWeights) ?? balance.tierWeights;
  const present = new Set(fish.filter((f) => fishAvailable(f, { location, conditions, revealHidden, zone })).map((f) => f.tier));
  const tierMult = fx().tierMult; // admin events such as Mythic Madness
  return base.map((w, i) => (present.has(i) ? w * (1 + (luck / 100) * i * balance.luckTierScale) * (i >= 2 ? rareBoost : 1) * (i === 6 ? exoticBoost : 1) * (tierMult[i] ?? 1) : 0));
}

export function rollTier(weights: number[], rng: Rng = Math.random) {
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0) return 0;
  let r = rng() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r <= 0) return i;
  }
  return weights.findIndex((w) => w > 0);
}

// Places with `weightedFish` give every fish its own base weight. Luck raises a fish by its tier exactly as it
// raises a tier elsewhere; a fish whose conditions are not met is simply left out, so the others share its weight.
export function fishWeightsFor(ctx: SpotContext) {
  const { luck = 0, rareBoost = 1, exoticBoost = 1, maxTier = null } = ctx;
  const tierMult = fx().tierMult;
  return fish.filter((f) => f.w && fishAvailable(f, ctx) && (maxTier == null || f.tier <= maxTier)).map((f) => ({
    fish: f,
    weight: (f.w as number) * (1 + (luck / 100) * f.tier * balance.luckTierScale) * (f.tier >= 2 ? rareBoost : 1) * (f.tier === 6 ? exoticBoost : 1) * (tierMult[f.tier] ?? 1),
  }));
}

// ctx: { luck, location, conditions, revealHidden, maxTier, zone }
export function pickFish(ctx: SpotContext, rng: Rng = Math.random): Fish {
  if (locationById(ctx.location).weightedFish) {
    const list = fishWeightsFor(ctx);
    let r = rng() * list.reduce((s, x) => s + x.weight, 0);
    const hit = list.find((x) => (r -= x.weight) <= 0) ?? list[0];
    if (hit) return hit.fish;
  }
  const weights = tierWeightsFor(ctx);
  if (ctx.maxTier != null) weights.forEach((_, i) => { if (i > (ctx.maxTier as number)) weights[i] = 0; });
  const tier = rollTier(weights, rng);
  const pool = fish.filter((f) => f.tier === tier && fishAvailable(f, ctx));
  if (!pool.length) { // nothing that common lives here (the late places): the most common fish that does
    const here = fish.filter((f) => fishAvailable(f, { ...ctx, revealHidden: false }) && !f.secret && !f.global);
    const lowest = Math.min(...here.map((f) => f.tier));
    const common = here.filter((f) => f.tier === lowest);
    return common.length ? common[Math.floor(rng() * common.length)] : fish[0];
  }
  return pool[Math.floor(rng() * pool.length)];
}

export function rollWeight(f: Fish, rng: Rng = Math.random) {
  return rollSize(f, rng).kg;
}

// Tiny is the bottom 10 percent, Giant the top 10 percent, Colossal the top 1 percent.
export const sizeFromRoll = (u: number): Size | null => (u < balance.size.tinyBelow ? 'tiny' : u > balance.size.colossalAbove ? 'colossal' : u > balance.size.giantAbove ? 'giant' : null);

// A weight inside the fish's range, plus its size class. Tiny is the bottom 10 percent of
// rolls and Giant the top 10 percent, so both are equally common whatever the fish.
// k is the "bigger fish" mastery buff: 1 changes nothing, higher pushes the roll toward the top of the range.
export function rollSize(f: Fish, rng: Rng = Math.random, k = 1) {
  const [min, max] = f.kg;
  const u0 = rng();
  const u = k === 1 ? u0 : 1 - Math.pow(1 - u0, k);
  const kg = Math.round((min + (max - min) * Math.pow(u, balance.weight.skew)) * 100) / 100;
  return { kg, size: sizeFromRoll(u) };
}

export function sizeClassOf(f: Fish, kg: number) {
  // for records: where a weight sits inside the fish's range
  const [min, max] = f.kg;
  const u = Math.pow(Math.max(0, Math.min(1, (kg - min) / (max - min))), 1 / balance.weight.skew);
  return sizeFromRoll(u);
}

// Each slot gets one chance per mutation; every extra slot is far rarer.
// opts: { tier, boosts: { mutationId: multiplier } }
export function rollMutations(slots: number, opts: MutationOptions = {}, rng: Rng = Math.random) {
  const got: string[] = [];
  for (let slot = 0; slot < slots; slot++) {
    const scale = Math.pow(balance.mutations.extraSlotChanceMult, slot);
    const hits = mutations.filter((m) => {
      if (got.includes(m.id)) return false;
      if (m.onlyTiers && !m.onlyTiers.includes(opts.tier as number)) return false;
      if (m.onlyLocations && !m.onlyLocations.includes(opts.location as string)) return false;
      if (m.needsBoost && !opts.boosts?.[m.id]) return false;
      const boost = opts.boosts?.[m.id] ?? 1;
      const fixed = opts.fixed?.[m.id]; // an event can set a mutation's chance outright (Cosmic Night)
      return rng() < (fixed != null ? Math.min(1, fixed * scale) : Math.min(1, (scale * boost) / m.oneIn));
    });
    if (!hits.length) break;
    got.push(hits[Math.floor(rng() * hits.length)].id);
  }
  return got;
}

// One good mutation that this fish can really have here (the Glitch Crown gives one on every catch).
export function anyMutation(tier: number, location: string, rng: Rng = Math.random) {
  const pool = mutations.filter((m) => m.kind === 'good' && !m.needsBoost && !m.onlyTiers && (!m.onlyLocations || m.onlyLocations.includes(location)) && m.id !== 'agonoic');
  return pool[Math.floor(rng() * pool.length)].id;
}

export function priceOf(f: Fish, mutationIds: string[], size: Size | null = null, kg = 0) {
  if (f.secret) return Math.max(balance.economy.minPrice, Math.round((f.perKg as number) * kg));
  let price = f.price;
  for (const id of mutationIds) {
    const m = mutations.find((x) => x.id === id);
    if (!m) continue;
    price = m.mult ? price * m.mult : price / (m.div as number);
  }
  if (size === 'tiny') price *= balance.size.tinyMult;
  if (size === 'giant') price *= balance.size.giantMult;
  if (size === 'colossal') price *= balance.size.colossalMult;
  return Math.max(balance.economy.minPrice, Math.round(price));
}

// Fish caught while it snows with the Candy Cane Rod are marked `sweet` and sell for more.
export const SWEET_MULT = rodById('candycanerod').effects.snowSell as number; // the number lives with the rod (rods.js)
export const itemPrice = (f: Fish, item: { mutations?: string[]; size?: Size | null; kg: number; sweet?: boolean }) => Math.round(priceOf(f, item.mutations ?? [], item.size ?? null, item.kg) * (item.sweet ? SWEET_MULT : 1));

// After a bite, sometimes the line brings up junk or a treasure chest instead of a fish.
// Returns null (a normal fish), or { kind: 'junk', item } or { kind: 'treasure', item, money, bait }.
export function rollJunk(rng: Rng = Math.random): JunkRoll | null {
  if (rng() >= balance.junk.chance) return null;
  if (rng() < balance.junk.treasureShare) {
    const total = treasure.reduce((s, t) => s + t.weight, 0);
    let x = rng() * total;
    const chest = treasure.find((t) => (x -= t.weight) <= 0) ?? treasure[0];
    const money = Math.round(chest.money[0] + rng() * (chest.money[1] - chest.money[0]));
    const bait: Counts = {};
    for (const [id, [lo, hi]] of Object.entries(chest.bait ?? {})) bait[id] = lo + Math.floor(rng() * (hi - lo + 1));
    return { kind: 'treasure', item: chest, money, bait };
  }
  return { kind: 'junk', item: junk[Math.floor(rng() * junk.length)] };
}

export function displayName(f: { name: string }, mutationIds: string[]) {
  const names = (mutationIds
    .map((id) => mutations.find((m) => m.id === id))
    .filter(Boolean) as Mutation[])
    .sort((a, b) => a.order - b.order)
    .map((m) => m.name);
  return [...names, f.name].join(' ');
}
