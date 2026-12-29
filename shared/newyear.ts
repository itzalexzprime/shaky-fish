import { rodById } from '../src/data/rods.ts';
import { enchantById } from '../src/data/enchants.ts';
import type { Rod } from './types.ts';

// The New Year event. Every date and number about it lives here; the game, the Worker and the admin panel read this file.
// Dates are Moscow time (UTC+3) with the last day included, so "until January 3" ends at 21:00 UTC on January 3.
const at = (iso: string) => Date.parse(iso);

export const NEWYEAR = {
  id: 'ny2026',
  wish: [at('2026-12-28T21:00:00Z'), at('2027-01-01T21:00:00Z')],
  boost: [at('2026-12-28T21:00:00Z'), at('2027-01-03T21:00:00Z')],
  giftTime: [at('2026-12-28T21:00:00Z'), at('2027-01-03T21:00:00Z')],
  snowUntil: at('2027-01-14T21:00:00Z'),
  xmasEnd: at('2026-12-31T18:00:00Z'),
  luckMult: 5,
  barMult: 2,
  gift: { money: 300000, rod: 'firework2026', title: '2026' },
  wishEnchants: 2,
};

const within = ([from, until]: number[], now: number) => now >= from && now < until;
export const wishOpen = (now: number) => within(NEWYEAR.wish, now);
export const boostOn = (now: number) => within(NEWYEAR.boost, now);
export const giftOpen = (now: number) => within(NEWYEAR.giftTime, now);
export const snowOn = (now: number) => now < NEWYEAR.snowUntil;

// What a wish for this rod costs in D, or null when it cannot be wished for.
// A rod with `wishPrice` has no price in the shop (the Candy Cane Rod). A rod the player already owns is free: they come for the enchants.
export function wishPrice(rod: Rod | null | undefined, owned = false): number | null {
  if (!rod || rod.admin || rod.gift || rod.friendship) return null;
  const price = rod.wishPrice ?? rod.price;
  if (!(price > 0) && rod.id !== 'rusty') return null;
  return owned ? 0 : price;
}

// Checks a wish before anything is paid or recorded.
export function checkWish({ rodId, enchants }: { rodId?: unknown; enchants?: unknown } = {}): { ok: true; error?: undefined } | { ok?: undefined; error: 'bad_rod' | 'bad_enchants' } {
  const rod = typeof rodId === 'string' && rodById(rodId).id === rodId ? rodById(rodId) : null; // rodById falls back to the first rod
  if (wishPrice(rod) === null) return { error: 'bad_rod' };
  const ok = Array.isArray(enchants) && enchants.length === NEWYEAR.wishEnchants && new Set(enchants).size === enchants.length
    && enchants.every((id) => typeof id === 'string' && Object.hasOwn(enchantById, id));
  return ok ? { ok: true } : { error: 'bad_enchants' };
}
