import { CHEST } from '../data/chests.ts';
import { enchants } from '../data/enchants.ts';
import { store } from './store.ts';
import type { Counts, Rng } from '../../shared/types.ts';

// Straight lines between the money points on a log-log scale, rounded to two digits.
export function chestMoney(level: number) {
  const C = CHEST.money;
  if (level <= C[0][0]) return C[0][1];
  let i = C.findIndex(([l]) => level <= l);
  if (i === -1) i = C.length - 1;
  const [l0, m0] = C[i - 1], [l1, m1] = C[i];
  const n = m0 * (m1 / m0) ** (Math.log(level / l0) / Math.log(l1 / l0));
  const digits = 10 ** (Math.floor(Math.log10(n)) - 1);
  return Math.round(n / digits) * digits;
}


function pickRelic(rng: Rng) {
  const total = CHEST.relics.reduce((n, [, w]) => n + w, 0);
  let x = rng() * total;
  return (CHEST.relics.find(([, w]) => (x -= w) < 0) ?? CHEST.relics[0])[0];
}
const add = (into: Counts, more: Counts): Counts => Object.entries(more).reduce((o, [k, n]) => ({ ...o, [k]: (o[k] ?? 0) + n }), into);

// Opens every chest the player has reached and not opened yet. Returns what was inside all of them together, or null.
export function openChests(rng: Rng = Math.random) {
  const state = store.get();
  const levels: number[] = [];
  for (let l = state.chestLevel + CHEST.every; l <= state.level; l += CHEST.every) levels.push(l);
  if (!levels.length) return null;
  let money = 0, bait: Counts = {}, relics: Counts = {}, enchant: { rodId: string; id: string } | null = null;
  for (const level of levels) {
    money += chestMoney(level);
    bait = add(bait, (CHEST.bait.filter(([l]) => level >= l).at(-1) as [number, Counts])[1]);
    relics = add(relics, { [pickRelic(rng)]: 1 });
    // an enchant goes on the rod in hand, and only when its slot is free: a paid one is never lost
    if (!enchant && !state.enchants[state.rod] && rng() < CHEST.enchantChance) enchant = { rodId: state.rod, id: enchants[Math.floor(rng() * enchants.length)].id };
  }
  store.set({
    chestLevel: levels.at(-1) as number,
    money: state.money + money,
    bait: add(state.bait, bait),
    relics: add(state.relics, relics),
    ...(enchant ? { enchants: { ...state.enchants, [enchant.rodId]: enchant.id } } : {}),
  });
  return { levels, money, bait, relics, enchant };
}
