import { store } from '../systems/store.js';
import { bus } from '../systems/bus.js';
import { checkAchievements } from '../systems/actions.js';
import { rodById } from '../data/rods.js';
import { wishPrice, checkWish } from '../../shared/newyear.js';
import { giftActive, wishActive } from '../systems/nyclock.js';
import { ensureIdentity } from './identity.js';
import { request } from './api.js';

// The New Year gift and the wish. The server keeps one of each per player and repeats its answer when asked again;
// this file puts an answer into the save exactly once, in one change, so a lost connection or a second tap costs nothing.
const withRod = (s, id) => (s.ownedRods.includes(id) ? {} : { ownedRods: [...s.ownedRods, id], legit: { ...s.legit, rods: [...s.legit.rods, id] } });

export const giftWaiting = () => giftActive() && !store.get().newyear.gift && !store.isModified();
export const wishWaiting = () => wishActive() && !store.get().newyear.wish && !store.isModified();

// Returns false when this save already has the gift.
export function applyGiftAnswer(gift) {
  const s = store.get();
  if (s.newyear.gift) return false;
  store.set({ ...withRod(s, gift.rod), money: s.money + gift.money, titles: s.titles.includes(gift.title) ? s.titles : [...s.titles, gift.title], newyear: { ...s.newyear, gift: true } });
  checkAchievements();
  return true;
}

// Takes the D, hands over the rod and puts the two enchants on it. Returns false when this save already has a wish.
export function applyWishAnswer(wish) {
  const s = store.get();
  if (s.newyear.wish) return false;
  const cost = wishPrice(rodById(wish.rodId), s.ownedRods.includes(wish.rodId)) ?? 0;
  store.set({
    ...withRod(s, wish.rodId), money: Math.max(0, s.money - cost),
    wishEnchants: { ...s.wishEnchants, [wish.rodId]: [...wish.enchants] }, newyear: { ...s.newyear, wish: { rodId: wish.rodId, enchants: [...wish.enchants] } },
  });
  checkAchievements();
  return true;
}

// Can this player wish for this rod right now?
export function wishAccess(rod, s = store.get()) {
  const price = wishPrice(rod, s.ownedRods.includes(rod.id));
  if (price === null) return { ok: false, price, reason: 'Cannot be wished for' };
  return s.money >= price ? { ok: true, price } : { ok: false, price, reason: 'Not enough D' };
}

const REASONS = {
  closed: 'This has ended.', flagged: 'This account cannot take part.', bad_rod: 'That rod cannot be wished for.', bad_enchants: 'Pick two different enchants.',
  slow_down: 'Too fast. Wait a moment and try again.',
};
const reasonOf = (r) => REASONS[r.data?.error] ?? 'Could not reach the server. Nothing was taken. Try again.';

let busy = false;
async function ask(path, body) {
  if (busy) return { ok: false, reason: 'One moment' };
  busy = true;
  try {
    await ensureIdentity();
    const r = await request('POST', path, { body });
    return r.ok ? { ok: true, data: r.data } : { ok: false, reason: reasonOf(r) };
  } finally { busy = false; }
}

export async function claimGift() {
  const r = await ask('/api/newyear/gift', {});
  if (!r.ok) return r;
  const applied = applyGiftAnswer(r.data.gift);
  bus.emit('newyear', {});
  return { ok: true, applied, gift: r.data.gift };
}

export async function makeWish(rodId, enchants) {
  if (store.get().newyear.wish) return { ok: false, reason: 'You already made your wish' };
  const check = checkWish({ rodId, enchants });
  if (check.error) return { ok: false, reason: REASONS[check.error] };
  const access = wishAccess(rodById(rodId));
  if (!access.ok) return { ok: false, reason: access.reason };
  const r = await ask('/api/newyear/wish', { rodId, enchants });
  if (!r.ok) return r;
  const applied = applyWishAnswer(r.data.wish);
  bus.emit('newyear', {});
  return { ok: true, applied, wish: r.data.wish, earlier: !!r.data.again }; // `earlier`: the server already had a wish from this player
}
