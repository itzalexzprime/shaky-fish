import { fishById } from '../src/data/fish.js';
import { SWEET_MULT } from '../src/systems/roll.js';
import { validateCatch } from './validate.js';

// The rules of a trade, read by the Worker (which decides) and the game (which explains them before asking).
export const TRADE = {
  maxFish: 5, // on each side
  lowLevel: 50, // up to this level the cheaper side must be worth lowShare of the other, above it highShare
  lowShare: 0.1,
  highShare: 0.03,
  lifeMs: 24 * 3600000, // an unanswered offer gives everything back after this long
  openPerPlayer: 10,
  offersPerDay: 40,
  keepMs: 60 * 86400000, // how long a finished trade is remembered, so a late repeat of a request is recognised
};
export const TRADE_KEY_RE = /^[a-f0-9]{24}$/;

// Can this item from the bag be offered at all? Returns null or the reason.
export function tradeProblem(item) {
  if (!item || item.kind === 'junk' || !item.fishId) return 'not_a_fish';
  if (item.admin) return 'admin_fish';
  return null;
}

// Only what describes the fish travels. The receiver's game makes its own uid.
export const packFish = ({ fishId, kg, size, mutations, sweet, nullFish, admin }) => ({ fishId, kg, size: size ?? null, mutations: [...(mutations ?? [])], ...(sweet ? { sweet: true } : {}), ...(nullFish ? { nullFish: true } : {}), ...(admin ? { admin: true } : {}) });

// Checks a list of fish and works out the prices. The price a client sends is never used.
export function checkFish(list, { min = 1 } = {}) {
  if (!Array.isArray(list) || list.length < min || list.length > TRADE.maxFish) return { error: 'bad_fish', reason: 'count' };
  const items = [];
  for (const raw of list) {
    const problem = raw && typeof raw === 'object' ? tradeProblem(raw) : 'not_a_fish';
    if (problem) return { error: problem };
    const v = validateCatch({ fishId: raw.fishId, kg: raw.kg, size: raw.size, mutations: raw.mutations });
    if (!v.ok) return { error: 'bad_fish', reason: v.reason };
    if (raw.nullFish && !v.fish.loc.includes('null')) return { error: 'bad_fish', reason: 'null' };
    items.push({ ...v.claim, price: Math.round(v.price * (raw.sweet ? SWEET_MULT : 1)), ...(raw.sweet ? { sweet: true } : {}), ...(raw.nullFish ? { nullFish: true } : {}) });
  }
  return { items, value: valueOf(items) };
}
export const valueOf = (items) => items.reduce((n, i) => n + i.price, 0);

// Which fish the other side would like: a list of species, possibly with repeats, possibly empty ("make me an offer").
export function checkWant(list) {
  if (!Array.isArray(list) || list.length > TRADE.maxFish) return { error: 'bad_want' };
  if (!list.every((id) => typeof id === 'string' && Object.hasOwn(fishById, id))) return { error: 'bad_want' };
  return { want: [...list] };
}
// Do these fish give exactly what was asked for?
export const matchesWant = (items, want) => want.length > 0 && JSON.stringify(items.map((i) => i.fishId).sort()) === JSON.stringify([...want].sort());

// The cheaper side must be worth a share of the other. The share depends on the level of whoever gives the cheaper side.
export function fairness(a, b) {
  const [low, high] = a.value <= b.value ? [a, b] : [b, a];
  const share = low.level <= TRADE.lowLevel ? TRADE.lowShare : TRADE.highShare;
  const needed = Math.ceil(high.value * share);
  return { ok: low.value >= needed, needed, share };
}
