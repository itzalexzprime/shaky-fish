import { store } from '../systems/store.ts';
import { bus } from '../systems/bus.ts';
import { checkAchievements } from '../systems/actions.ts';
import { rodById } from '../data/rods.ts';
import { wishPrice, checkWish } from '../../shared/newyear.ts';
import { giftActive, wishActive } from '../systems/nyclock.ts';
import { ensureIdentity } from './identity.ts';
import { request } from './api.ts';
import type { ApiResult } from './api.ts';
import type { NEWYEAR } from '../../shared/newyear.ts';
import type { Rod, Save, Wish } from '../../shared/types.ts';

type NewYearGift = typeof NEWYEAR.gift;

// The New Year gift and the wish. The server keeps one of each per player and repeats its answer when asked again;
// this file puts an answer into the save exactly once, in one change, so a lost connection or a second tap costs nothing.
const withRod = (s: Save, id: string) => (s.ownedRods.includes(id) ? {} : { ownedRods: [...s.ownedRods, id], legit: { ...s.legit, rods: [...s.legit.rods, id] } });

// A request that never got its answer can still be asked about after the event: the server remembers it.
export const giftWaiting = () => { const n = store.get().newyear; return !n.gift && (giftActive() || n.asked) && !store.isModified(); };
export const wishWaiting = () => { const n = store.get().newyear; return !n.wish && (wishActive() || !!n.pending) && !store.isModified(); };

// Returns false when this save already has the gift.
export function applyGiftAnswer(gift: NewYearGift) {
  const s = store.get();
  if (s.newyear.gift) return false;
  store.set({ ...withRod(s, gift.rod), money: s.money + gift.money, titles: s.titles.includes(gift.title) ? s.titles : [...s.titles, gift.title], newyear: { ...s.newyear, gift: true, asked: false } });
  checkAchievements();
  return true;
}

// Takes the D, hands over the rod and puts the two enchants on it. Returns false when this save already has a wish or cannot pay for it.
export function applyWishAnswer(wish: Wish) {
  const s = store.get();
  if (s.newyear.wish) return false;
  const cost = wishPrice(rodById(wish.rodId), s.ownedRods.includes(wish.rodId)) ?? 0;
  if (s.money < cost) return false;
  store.set({
    ...withRod(s, wish.rodId), money: s.money - cost,
    wishEnchants: { ...s.wishEnchants, [wish.rodId]: [...wish.enchants] }, newyear: { ...s.newyear, wish: { rodId: wish.rodId, enchants: [...wish.enchants] }, pending: null },
  });
  checkAchievements();
  return true;
}

// Can this player wish for this rod right now?
export function wishAccess(rod: Rod, s: Save = store.get()): { ok: boolean; price: number | null; reason?: string } {
  const price = wishPrice(rod, s.ownedRods.includes(rod.id));
  if (price === null) return { ok: false, price, reason: 'Cannot be wished for' };
  return s.money >= price ? { ok: true, price } : { ok: false, price, reason: 'Not enough D' };
}

const REASONS: Record<string, string> = {
  closed: 'This has ended.', flagged: 'This account cannot take part.', bad_rod: 'That rod cannot be wished for.', bad_enchants: 'Pick two different enchants.',
  slow_down: 'Too fast. Wait a moment and try again.',
};
const reasonOf = (r: ApiResult) => REASONS[r.data?.error] ?? 'Could not reach the server. Nothing was taken. Try again.';

let busy = false;
async function ask(path: string, body: unknown): Promise<{ ok: true; data: ApiResult['data']; reason?: undefined; refused?: undefined } | { ok: false; reason: string; refused?: boolean; data?: undefined }> {
  if (busy) return { ok: false, reason: 'One moment' };
  busy = true;
  try {
    await ensureIdentity();
    const r = await request('POST', path, { body });
    return r.ok ? { ok: true, data: r.data } : { ok: false, reason: reasonOf(r), refused: r.status >= 400 && r.status < 429 };
  } finally { busy = false; }
}

export async function claimGift(): Promise<{ ok: true; applied: boolean; gift: NewYearGift; reason?: undefined } | { ok: false; reason: string; refused?: boolean }> {
  store.set({ newyear: { ...store.get().newyear, asked: true } });
  const r = await ask('/api/newyear/gift', {});
  if (!r.ok) return r;
  const applied = applyGiftAnswer(r.data.gift);
  bus.emit('newyear', {});
  return { ok: true, applied, gift: r.data.gift };
}

const sameWish = (a: Wish, b: Wish) => a.rodId === b.rodId && a.enchants.length === b.enchants.length && a.enchants.every((e) => b.enchants.includes(e));

// The server keeps the first wish it ever got from a player. If that is not the one just asked for (its answer was lost), nothing is
// taken: the result says `earlier` and the player decides with acceptWish().
export async function makeWish(rodId: string, enchants: string[]): Promise<{ ok: true; applied: boolean; wish: Wish; reason?: undefined; earlier?: undefined } | { ok: false; reason?: string; refused?: boolean; earlier?: Wish; wish?: undefined }> {
  if (store.get().newyear.wish) return { ok: false, reason: 'You already made your wish' };
  const check = checkWish({ rodId, enchants });
  if (check.error) return { ok: false, reason: REASONS[check.error] };
  const access = wishAccess(rodById(rodId));
  if (!access.ok) return { ok: false, reason: access.reason };
  const wanted = { rodId, enchants: [...enchants] };
  if (!store.get().newyear.pending) store.set({ newyear: { ...store.get().newyear, pending: wanted } });
  const r = await ask('/api/newyear/wish', wanted);
  if (!r.ok) {
    if (r.refused) store.set({ newyear: { ...store.get().newyear, pending: null } }); // the server said no, so nothing is on its way
    return r;
  }
  if (!sameWish(r.data.wish, wanted)) {
    store.set({ newyear: { ...store.get().newyear, pending: r.data.wish } });
    return { ok: false, earlier: r.data.wish, reason: `You already wished for the ${rodById(r.data.wish.rodId).name}` };
  }
  return acceptWish(r.data.wish);
}

export function acceptWish(wish: Wish): { ok: true; applied: boolean; wish: Wish; reason?: undefined; earlier?: undefined } | { ok: false; earlier: Wish; reason?: string; wish?: undefined } {
  const access = wishAccess(rodById(wish.rodId));
  if (!access.ok) return { ok: false, earlier: wish, reason: access.reason };
  const applied = applyWishAnswer(wish);
  bus.emit('newyear', {});
  return { ok: true, applied, wish };
}
