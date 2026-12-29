import { advance } from './xp.ts';
import { store } from './store.ts';
import { checkAchievements } from './actions.ts';
import type { BagFish, Fish, Rng } from '../../shared/types.ts';

export type Surprise = 'double' | 'gull' | 'frenzy';

// Small events after a catch. The catch has already counted (book, quests, XP) when one starts: it can only add a bonus or take the fish
// out of the bag, and closing the game halfway leaves the fish where it is.
export const SURPRISE = {
  chance: 0.25, // on every catch after the free one that follows a surprise, so about every fifth catch
  firstAt: 4, // a new player gets to know the game first
  frenzyCasts: 3,
  gullTaps: 3,
  gullSeconds: 8,
  gullBonus: 0.5, // share of the fish's price
};

// The rarest fish and the ones that are not ordinary property are never taken.
const canLose = (f: Fish, item: BagFish) => f.tier < 5 && !f.secret && !item.nullFish && !item.admin;

export function createSurprises(rng: Rng = Math.random) {
  let rested = true, frenzy = 0;
  return {
    // Which surprise follows this catch: 'double', 'gull', 'frenzy' or null.
    next({ f, item, caught, global = false }: { f: Fish; item: BagFish; caught: number; global?: boolean }): Surprise | null {
      if (global || frenzy > 0 || caught < SURPRISE.firstAt) return null;
      if (!rested) { rested = true; return null; }
      if (rng() >= SURPRISE.chance) return null;
      rested = false;
      const kinds: Surprise[] = canLose(f, item) ? ['double', 'gull', 'frenzy'] : ['frenzy'];
      return kinds[Math.floor(rng() * kinds.length)];
    },
    startFrenzy() { frenzy = SURPRISE.frenzyCasts; },
    // Called on a cast: how many frenzy casts there are, counting this one (0 = an ordinary cast).
    takeFrenzy() { const n = frenzy; frenzy = Math.max(0, frenzy - 1); return n; },
  };
}

const inBag = (uid: number) => store.get().bag.some((i) => i.uid === uid);

// The buoy hid a second helping: the fish's D and XP once more.
export function winDouble({ item, xpGain }: { item: BagFish; xpGain: number }) {
  if (!inBag(item.uid)) return { money: 0, xp: 0 };
  const s = store.get();
  const grown = advance({ xp: s.xp, level: s.level }, xpGain);
  store.set({ money: s.money + item.price, xp: grown.xp, level: grown.level });
  checkAchievements();
  return { money: item.price, xp: xpGain };
}

export function saveFromGull({ item }: { item: BagFish }) {
  if (!inBag(item.uid)) return { money: 0 };
  const money = Math.max(1, Math.round(item.price * SURPRISE.gullBonus));
  store.set({ money: store.get().money + money });
  return { money };
}

export function loseFish(uid: number) {
  store.set({ bag: store.get().bag.filter((i) => i.uid !== uid) });
}
