import { titleName } from '../../shared/title-names.ts';
import { balance } from '../data/balance.ts';
import { rollMaterialDrops } from './materials.ts';
import { enchantedRod, rollRelicDrops } from './magic.ts';
import { materials as materialList } from '../data/crafting.ts';
const materialName = (id: string) => materialList.find((m) => m.id === id)?.name ?? id;
import { fishById, fish } from '../data/fish.ts';
import { rods, rodById, rodInMode, rodGate } from '../data/rods.ts';
import { boatById } from '../data/boats.ts';
import { baitById } from '../data/bait.ts';
import { questById, loreById } from '../data/quests.ts';
import { achievements, skinById } from '../data/achievements.ts';
import { dailyRewards, MUTATION_SURPRISE_CHANCE } from '../data/daily.ts';
import { store } from './store.ts';
import { bus } from './bus.ts';
import { priceOf, itemPrice, rollMutations, rollSize, displayName, anyMutation } from './roll.ts';
import * as advent from './advent.ts';
import { cosmeticById } from '../data/cosmetics.ts';
import { skinById as skinNames } from '../data/achievements.ts';
import { fx } from './adminState.ts';
import { chaosRod } from './chaos.ts';
import { relicById } from '../data/relics.ts';
import { enchantById } from '../data/enchants.ts';
import { xpForNext as modelXpForNext, catchXp, questXp, achievementXp, advance } from './xp.ts';
import { rodContext } from './rodEffects.ts';
import { masteredRod, entryOf, goldenSkinFor, onCatch as masteryOnCatch, onRodChange } from './mastery.ts';
import { streakBonus } from './streak.ts';
import { xpBoost, isActive as xmasActive } from './christmas.ts';
import { isOpen as nullOpen, inBiome as inNull } from './nullbiome.ts';
import { nullValue } from '../../shared/null.ts';
import { conditions, conditionsHere } from './world.ts';
import { locationById } from '../data/locations.ts';
import { spotById } from '../../shared/world.ts';
import type { BagFish, BagJunk, Counts, Dict, Fish, Gift, Reward, Rng, Rod, Save, ShelfFish } from '../../shared/types.ts';
import type { JunkRoll } from './roll.ts';
import type { MasteryResult } from './mastery.ts';
import type { Achievement } from '../data/achievements.ts';
import type { Bait } from '../data/bait.ts';
import type { Boat } from '../data/boats.ts';
import type { DailyReward } from '../data/daily.ts';
import type { Place } from '../data/locations.ts';
import type { Lore, Quest } from '../data/quests.ts';

/** Whether something can be done, and if not, why. */
export interface Result { ok: boolean; reason?: string; kind?: string }
/** A Result that carries more once it worked: check `ok` first. */
export type Outcome<T = unknown> = (Result & { ok: false }) | (T & { ok: true; reason?: undefined; kind?: string });
export type EarnedAchievement = Achievement & { xpGain: number };
export interface LocationResult extends Result { stairs?: boolean }
export interface CatchOptions { bonus?: boolean; duplicate?: boolean; fromGlobal?: boolean; bait?: Bait | null; xpMult?: number }
export interface CatchDone {
  mastery: MasteryResult | null; item: BagFish; firstCatch: boolean; newBest: boolean; xpGain: number; leveledUp: boolean; level: number; unlockedRods: Rod[];
  achievements: EarnedAchievement[]; drops: Counts; relicDrops: Counts;
}
export type DailyStatus = { available: false; streak: number; day: number; reward?: undefined } | { available: true; streak: number; day: number; reward: DailyReward };

export { rodById };
export const currentRod = (): Rod => {
  const s = store.get();
  const base = rodInMode(rodById(s.rod), s.rodModes?.[s.rod]);
  const enchanted = [s.enchants?.[s.rod], ...(s.wishEnchants?.[s.rod] ?? [])].reduce((r, id) => enchantedRod(r, id), base); // a wish adds two enchants beside the normal one
  const mastered = masteredRod(enchanted, entryOf(s.rod));
  const st = s.mastery.streak;
  const rod = mastered.effects.mastered ? { ...mastered, effects: { ...mastered.effects, streak: st.rod === s.rod ? st.n : 0 } } : mastered; // the streak rides on the rod, so rod maths stays pure
  const chaos = fx().chaos; // Itz's Chaos re-rolls the rod's stats on a timer
  return chaos ? chaosRod(rod, chaos) : rod;
};
export const typesCaught = (state: Save = store.get()) => Object.keys(state.book).length;

export const xpForNext = modelXpForNext; // the HUD bar still reads it from here

// ---------------- achievements ----------------
// Run after anything that could earn one. Returns the newly earned achievements.
export function checkAchievements(): EarnedAchievement[] {
  const all: EarnedAchievement[] = [];
  for (let pass = 0; pass < 5; pass++) { // XP from one achievement can open a level achievement, so look again
    const state = store.get();
    const fresh = achievements.filter((a) => !state.achievements[a.id] && a.test(state));
    if (!fresh.length) break;
    const now = Date.now();
    const titles = [...state.titles];
    const skins = [...state.skins];
    const earned = { ...state.achievements };
    let progress = { xp: state.xp, level: state.level };
    const paid: EarnedAchievement[] = [];
    for (const a of fresh) {
      earned[a.id] = now;
      if (a.title && !titles.includes(a.title)) titles.push(a.title);
      if (a.skin && !skins.includes(a.skin)) skins.push(a.skin);
      const gain = achievementXp(a, progress.level, xpBoost());
      progress = advance(progress, gain);
      paid.push({ ...a, xpGain: gain });
    }
    store.set({ achievements: earned, titles, skins, title: state.title ?? titles[0] ?? null, xp: progress.xp, level: progress.level });
    bus.emit('achievement', paid);
    all.push(...paid);
  }
  return all;
}

// ---------------- rods ----------------
// Can the player take this rod right now? Returns { ok, reason, kind }.
export function rodAccess(rod: Rod, state: Save = store.get()): Result {
  if (state.ownedRods.includes(rod.id)) return { ok: true, kind: 'owned' };
  if (rod.gift) return { ok: false, kind: 'locked', reason: 'The New Year gift' };
  if (rod.admin) return { ok: false, kind: 'locked', reason: 'Not for sale' };
  if (rod.calendar) return { ok: false, kind: 'locked', reason: 'Only from the Advent calendar' }; // never for sale
  if (rod.shop === 'null') { // the NULL Trader: N$, any level, only while standing in the open biome
    if (!inNull(state)) return { ok: false, kind: 'locked', reason: 'Sold by the Trader in the NULL biome' };
    if (state.nullCash < (rod.nullPrice as number)) return { ok: false, kind: 'money', reason: 'Not enough N$' };
    return { ok: true, kind: 'nullbuy' };
  }
  if (rod.shop === 'christmas' && !(xmasActive() && state.location === 'spikes')) return { ok: false, kind: 'locked', reason: 'Sold in Frozen Spikes during the Christmas Event' };
  if (rod.unlock?.quest) return { ok: false, kind: 'locked', reason: rod.unlock.text };
  if (rod.unlock?.craft) {
    const needs = Object.entries(rod.unlock.craft);
    const have = needs.map(([id, n]) => Math.min(n, state.materials?.[id] ?? 0));
    const done = needs.every(([, n], i) => have[i] >= n);
    const prog = needs.map(([id, n], i) => `${have[i]}/${n} ${materialName(id)}`).join(', ');
    if (state.level < rod.level) return { ok: false, kind: 'level', reason: `Reach level ${rod.level} first` };
    return done ? { ok: true, kind: 'craft' } : { ok: false, kind: 'locked', reason: `${rod.unlock.text} (${prog})` };
  }
  if (rod.unlock) {
    const have = typesCaught(state);
    return have >= (rod.unlock.types as number)
      ? { ok: true, kind: 'unlock' }
      : { ok: false, kind: 'locked', reason: `${rod.unlock.text} (${have}/${rod.unlock.types})` };
  }
  if (rod.friendship) return friendshipAccess(rod as FriendshipRod, state);
  if (state.level < rodGate(rod)) return { ok: false, kind: 'level', reason: `Reach level ${rodGate(rod)} first` };
  if (rod.requires?.achievement && !state.achievements[rod.requires.achievement]) return { ok: false, kind: 'locked', reason: rod.requires.text };
  if (state.money < rod.price) return { ok: false, kind: 'money', reason: 'Not enough D' };
  return { ok: true, kind: 'buy' };
}

// The Friendship Rod. The invited player needs level 25 and an inviter; the inviter needs level 40 and the invite quest done (one counted invite).
// What the server has recorded is cached in save.friendship (see online/friendship.ts); the price is the same on both paths.
type FriendshipRod = Rod & { friendship: NonNullable<Rod['friendship']> };
function friendshipAccess(rod: FriendshipRod, state: Save): Result {
  const f = state.friendship;
  const invited = !!f?.invitedBy && state.level >= rod.friendship.invitedLevel;
  const inviter = (f?.counted ?? 0) >= 1 && state.level >= rod.friendship.inviterLevel;
  if (!invited && !inviter) {
    const reason = f?.invitedBy ? `Reach level ${rod.friendship.invitedLevel} (you were invited)`
      : (f?.counted ?? 0) >= 1 ? `Reach level ${rod.friendship.inviterLevel} (you invited a friend)`
        : `Get invited and reach level ${rod.friendship.invitedLevel}, or invite a friend and reach level ${rod.friendship.inviterLevel}`;
    return { ok: false, kind: 'locked', reason };
  }
  if (state.money < rod.price) return { ok: false, kind: 'money', reason: 'Not enough D' };
  return { ok: true, kind: 'buy' };
}

export function buyRod(id: string): Result {
  const state = store.get();
  const rod = rodById(id);
  const access = rodAccess(rod, state);
  if (access.kind === 'owned') return { ok: false, reason: 'You already own this rod' };
  if (!access.ok) return { ok: false, reason: access.reason };
  const cost = access.kind === 'buy' ? rod.price : 0;
  const nullCost = access.kind === 'nullbuy' ? rod.nullPrice as number : 0;
  const materials = { ...state.materials };
  if (access.kind === 'craft') for (const [m, n] of Object.entries((rod.unlock as NonNullable<Rod['unlock']>).craft as Counts)) materials[m] = (materials[m] ?? 0) - n;
  store.set({ money: state.money - cost, nullCash: state.nullCash - nullCost, ownedRods: [...state.ownedRods, id], rod: id, materials });
  onRodChange(id);
  checkAchievements();
  return { ok: true };
}

export function equipRod(id: string) {
  const state = store.get();
  if (!state.ownedRods.includes(id)) return false;
  const rod = rodById(id);
  if (rod.calendar && state.level < rod.level && state.newyear.wish?.rodId !== id) return false; // a gift from the calendar, usable from its level (a wished rod always is)
  store.set({ rod: id });
  onRodChange(id);
  return true;
}

// Rods with modes (the Firework 2026 Rod). Changing the mode does not count as changing rods.
export function setRodMode(id: string, modeId: string) {
  const state = store.get();
  const rod = rodById(id);
  if (!state.ownedRods.includes(id) || !rod.modes || !Object.hasOwn(rod.modes, modeId)) return false;
  store.set({ rodModes: { ...state.rodModes, [id]: modeId } });
  return true;
}

// ---------------- catching ----------------
// Builds a catch from a hooked fish and stores it. Returns what the player gets to see.
// Teeth and tusks from the three global fish, used to craft the online rods. Only a server-confirmed catch gives one.
const GLOBAL_DROPS: Dict<string> = { orca: 'orcaTooth', megalodon: 'megalodonTooth', narwhal: 'narwhalTusk' };

export function recordCatch(f: Fish, rod: Rod, opts: CatchOptions = {}): CatchDone {
  const { bonus = false } = opts;
  const state = store.get();
  const c = conditionsHere(state.location);
  const rolled = rollSize(f, Math.random, rod.effects?.sizeBoost ?? 1);
  const kg = rolled.kg, size = f.secret ? null : rolled.size;
  const rc = rodContext(rod, c, state.location);
  const rolledMutations = f.secret ? [] : rollMutations(rod.slots, { tier: f.tier, location: state.location, boosts: rc.boosts, fixed: rc.fixed });
  const mutationIds = rod.effects?.sureMutation && !f.secret && !rolledMutations.length ? [anyMutation(f.tier, state.location)] : rolledMutations;
  const sweet = !!rod.effects?.snowSell && c.weather === 'snow';
  const price = itemPrice(f, { mutations: mutationIds, size, kg, sweet });
  const drops = { ...rollMaterialDrops({ location: state.location, tier: f.tier, size }), ...(GLOBAL_DROPS[f.id] && opts.fromGlobal ? { [GLOBAL_DROPS[f.id]]: 1 } : {}) };
  const relicDrops: Counts = bonus ? {} : rollRelicDrops({ tier: f.tier, c });
  const item = { uid: state.nextUid, fishId: f.id, kg, size, mutations: mutationIds, price, ...(sweet ? { sweet } : {}), ...(state.location === 'null' && f.loc.includes('null') ? { nullFish: true } : {}), ...(rod.admin ? { admin: true } : {}) }; // NULL fish pay N$, never D. Fish from an admin rod stay out of trades and leaderboards

  const prev = state.book[f.id];
  const firstCatch = !prev;
  const entry = {
    caught: (prev?.caught ?? 0) + 1,
    bestKg: Math.max(prev?.bestKg ?? 0, kg),
    mutations: [...new Set([...(prev?.mutations ?? []), ...mutationIds])],
  };

  const xpGain = bonus ? 0 : catchXp({ tier: f.tier, secret: !!f.secret, mutations: mutationIds, size, firstCatch, level: state.level, xpMult: (opts.xpMult ?? fx().xpMult) * (rod.effects?.mastered ? streakBonus(rod.effects.streak ?? 0).xpMul : 1), boost: xpBoost() });
  const leveled = advance(state, xpGain);
  const book = { ...state.book, [f.id]: entry };

  // Rods that open when you have caught enough different fish are handed over automatically.
  const grants = rods.filter((r) => r.unlock && !state.ownedRods.includes(r.id) && Object.keys(book).length >= (r.unlock.types as number)).map((r) => r.id);

  const s = state.stats;
  const stats = {
    ...s,
    caught: s.caught + 1,
    byLoc: { ...s.byLoc, [state.location]: (s.byLoc[state.location] ?? 0) + 1 },
    byZone: { ...s.byZone, [state.zone]: (s.byZone[state.zone] ?? 0) + 1 },
    mutated: s.mutated + (mutationIds.length ? 1 : 0),
    maxStack: Math.max(s.maxStack, mutationIds.length),
    agonoic: s.agonoic + (mutationIds.includes('agonoic') ? 1 : 0),
    cosmic: s.cosmic + (mutationIds.includes('cosmic') ? 1 : 0),
    giants: s.giants + (size === 'giant' || size === 'colossal' ? 1 : 0),
    colossal: (s.colossal ?? 0) + (size === 'colossal' ? 1 : 0),
    tiny: s.tiny + (size === 'tiny' ? 1 : 0),
  };

  store.set({
    bag: [...state.bag, item],
    nextUid: state.nextUid + 1,
    book,
    stats,
    xp: leveled.xp,
    level: leveled.level,
    ownedRods: grants.length ? [...state.ownedRods, ...grants] : state.ownedRods,
    materials: Object.entries(drops).reduce((m, [k, n]) => ({ ...m, [k]: (m[k] ?? 0) + n }), state.materials ?? {}),
    relics: Object.entries(relicDrops).reduce((m, [k, n]) => ({ ...m, [k]: (m[k] ?? 0) + n }), state.relics ?? {}),
  });
  const achievementsEarned = checkAchievements();
  advent.onCatch({ location: state.location, weather: c.weather, night: c.night, tier: f.tier, mutated: mutationIds.length > 0, bait: !!opts.bait, size, fishId: f.id });

  // Rod mastery: quests and the streak. Bonus fish and Double Trouble copies are not counted.
  const mastery = bonus || opts.duplicate ? null : masteryOnCatch({ rodId: rod.id, tier: f.tier, mutated: mutationIds.length > 0, size, night: c.night, weather: c.weather, location: state.location, fishId: f.id });

  return {
    mastery,
    item, firstCatch, newBest: !firstCatch && kg > (prev?.bestKg ?? 0), xpGain,
    leveledUp: leveled.gained > 0, level: leveled.level, unlockedRods: grants.map((id) => rodById(id)),
    achievements: achievementsEarned, drops, relicDrops,
  };
}

// Junk goes in the bag to sell. Treasure pays out straight away.
export function recordJunk(result: JunkRoll): JunkRoll & { achievements: EarnedAchievement[] } {
  const state = store.get();
  const id = result.item.id;
  const junkBook = { ...state.junkBook, [id]: (state.junkBook[id] ?? 0) + 1 };
  if (result.kind === 'junk') {
    const item: BagJunk = { uid: state.nextUid, kind: 'junk', junkId: id, price: result.item.price };
    store.set({ bag: [...state.bag, item], nextUid: state.nextUid + 1, junkBook, stats: { ...state.stats, junk: state.stats.junk + 1 } });
  } else {
    const bait = { ...state.bait };
    for (const [b, n] of Object.entries(result.bait)) bait[b] = (bait[b] ?? 0) + n;
    store.set({ money: state.money + result.money, bait, junkBook, stats: { ...state.stats, treasure: state.stats.treasure + 1 } });
  }
  return { ...result, achievements: checkAchievements() };
}

// ---------------- selling ----------------
export function sellOne(uid: number) {
  const state = store.get();
  const item = state.bag.find((i) => i.uid === uid);
  if (!item || item.nullFish) return 0; // NULL fish pay N$ (sellNullOne)
  const paid = Math.round(item.price * fx().sellMult); // Coin Rain pays more than the tag says
  store.set({ bag: state.bag.filter((i) => i.uid !== uid), money: state.money + paid, stats: { ...state.stats, sold: state.stats.sold + paid } });
  checkAchievements();
  return paid;
}

export function sellAll() {
  const state = store.get();
  const selling = state.bag.filter((i) => !i.nullFish);
  const total = Math.round(selling.reduce((sum, i) => sum + i.price, 0) * fx().sellMult);
  if (!selling.length) return 0;
  store.set({ bag: state.bag.filter((i) => i.nullFish), money: state.money + total, stats: { ...state.stats, sold: state.stats.sold + total } });
  checkAchievements();
  return total;
}

// NULL fish pay N$, and only while you stand in the open biome. When it closes the rest turn into N$ by themselves (nullbiome.ts).
export function sellNullOne(uid: number) {
  const state = store.get();
  const item = state.bag.find((i) => i.uid === uid && i.nullFish);
  if (!item || !inNull(state)) return 0;
  const paid = nullValue(item);
  store.set({ bag: state.bag.filter((i) => i.uid !== uid), nullCash: state.nullCash + paid });
  return paid;
}

export function sellNullAll() {
  const state = store.get();
  const items = state.bag.filter((i) => i.nullFish);
  if (!items.length || !inNull(state)) return 0;
  const paid = items.reduce((n, i) => n + nullValue(i), 0);
  store.set({ bag: state.bag.filter((i) => !i.nullFish), nullCash: state.nullCash + paid });
  return paid;
}

// ---------------- places and boats ----------------
// Can the player go to this place? Some places open by weather (the stairs), some by level and quests.
export function locationAccess(loc: Place, state: Save = store.get()): LocationResult {
  const r = loc.requires;
  if (!r) return { ok: true };
  if (r.stairs) {
    if (state.unlocked.includes(loc.id)) return { ok: true };
    if (conditions().weather === 'rainbow') return { ok: false, kind: 'stairs', stairs: true, reason: 'The Rainbow Stairs are up right now' };
    return { ok: false, kind: 'weather', reason: 'Climb the Rainbow Stairs when they appear: spring, right after rain' };
  }
  if (r.nullBiome && !nullOpen()) return { ok: false, kind: 'event', reason: r.text };
  if (r.event && !xmasActive()) return { ok: false, kind: 'event', reason: r.text };
  if (r.area && !locationAccess(locationById(r.area), state).ok) return { ok: false, kind: 'area', reason: r.text };
  if (r.level && state.level < r.level) return { ok: false, kind: 'level', reason: r.text ?? `Reach level ${r.level}` };
  if (r.night && !conditions().night) return { ok: false, kind: 'night', reason: `${loc.name} is only open at night` };
  if (r.elevator && !state.elevator.pass && state.elevator.tokens < 1 && !fx().elevatorFree) return { ok: false, kind: 'elevator', reason: 'You need an elevator token (4,000 D) or the unlimited pass (100,000 D)' };
  const missing = (r.quests ?? []).filter((id) => !state.quests[id]?.claimed);
  if (missing.length) return { ok: false, kind: 'quests', reason: r.text };
  return { ok: true };
}

// Climbing the Rainbow Stairs: the islands are yours for good, even after the rainbow fades.
export function climbStairs(): Result {
  const state = store.get();
  if (conditions().weather !== 'rainbow') return { ok: false, reason: 'The rainbow is gone' };
  if (!state.unlocked.includes('rainbow')) store.set({ unlocked: [...state.unlocked, 'rainbow'] });
  travelTo('rainbow');
  return { ok: true };
}

export function travelTo(locationId: string): Result {
  const state = store.get();
  const access = locationAccess(locationById(locationId), state);
  if (!access.ok) return { ok: false, reason: access.reason };
  const loc = locationById(locationId);
  const elevator = loc.requires?.elevator && !state.elevator.pass && !fx().elevatorFree && state.location !== locationId ? { ...state.elevator, tokens: state.elevator.tokens - 1 } : state.elevator;
  store.set({
    elevator,
    location: locationId,
    zone: 'near',
    spot: null,
    visited: state.visited.includes(locationId) ? state.visited : [...state.visited, locationId],
  });
  checkAchievements();
  return { ok: true };
}

export function boatAccess(boat: Boat, state: Save = store.get()): Result {
  if (state.boats.includes(boat.id)) return { ok: true, kind: 'owned' };
  if (state.level < boat.level) return { ok: false, kind: 'level', reason: `Reach level ${boat.level} first` };
  if (state.money < boat.price) return { ok: false, kind: 'money', reason: 'Not enough D' };
  return { ok: true, kind: 'buy' };
}

export function buyBoat(id: string): Result {
  const state = store.get();
  const boat = boatById(id);
  if (!boat) return { ok: false, reason: 'No such boat' };
  const access = boatAccess(boat, state);
  if (access.kind === 'owned') return { ok: false, reason: 'You already own this boat' };
  if (!access.ok) return { ok: false, reason: access.reason };
  store.set({ money: state.money - boat.price, boats: [...state.boats, id], boat: id });
  checkAchievements();
  return { ok: true };
}

export function equipBoat(id: string) {
  const state = store.get();
  if (!state.boats.includes(id)) return false;
  store.set({ boat: id });
  return true;
}

export const currentBoat = (state: Save = store.get()) => (state.boat ? boatById(state.boat) : null);

// Can the player go out to the far zone, or come back, right now?
export function zoneChange(to: Save['zone'], state: Save = store.get()): Outcome<{ travelSeconds: number }> {
  if (to === state.zone) return { ok: false, reason: 'You are already there' };
  if (to === 'near') return { ok: true, travelSeconds: currentBoat(state)?.travelSeconds ?? 1.5 };
  const boat = currentBoat(state);
  if (!boat) return { ok: false, reason: 'You need a boat to go out there' };
  if (conditionsHere(state.location).weather === 'storm' && !boat.stormSafe) return { ok: false, reason: 'Too stormy for the rowboat' };
  return { ok: true, travelSeconds: boat.travelSeconds };
}

export function setZone(to: Save['zone']) {
  const check = zoneChange(to);
  if (!check.ok) return check;
  store.set({ zone: to, ...(to === 'near' ? { spot: null } : {}) });
  return check;
}

// ---------------- bait ----------------
export function selectBait(id: string | null) {
  const state = store.get();
  if (id && (state.bait[id] ?? 0) <= 0) return false;
  store.set({ activeBait: id });
  return true;
}

// Uses up one of the selected bait. Returns the bait (for its bonuses) or null.
export function consumeBait() {
  const state = store.get();
  const id = state.activeBait;
  if (!id || (state.bait[id] ?? 0) <= 0) return null;
  const left = state.bait[id] - 1;
  store.set({ bait: { ...state.bait, [id]: left }, activeBait: left > 0 ? id : null });
  return baitById[id];
}

// Santa's limited baits, sold by the pack in Frozen Spikes while the event runs.
export function buyBait(id: string): Outcome<{ pack?: number }> {
  const state = store.get();
  const b = baitById[id];
  if (!b?.shop) return { ok: false, reason: 'That bait is not for sale' };
  if (b.shop === 'null') { // the NULL Trader's baits: N$, only while standing in the open biome
    if (!inNull(state)) return { ok: false, reason: 'Sold by the Trader in the NULL biome' };
    if (state.nullCash < (b.nullPrice as number)) return { ok: false, reason: 'Not enough N$' };
    store.set({ nullCash: state.nullCash - (b.nullPrice as number), bait: { ...state.bait, [id]: (state.bait[id] ?? 0) + (b.pack as number) } });
    return { ok: true, pack: b.pack };
  }
  if (!(xmasActive() && state.location === 'spikes')) return { ok: false, reason: 'Sold in Frozen Spikes during the Christmas Event' };
  if (state.money < (b.price as number)) return { ok: false, reason: 'Not enough D' };
  store.set({ money: state.money - (b.price as number), bait: { ...state.bait, [id]: (state.bait[id] ?? 0) + (b.pack as number) } });
  return { ok: true, pack: b.pack };
}

// The NULL Trader's relic: one per player, for N$. A quest in the next update will ask for it.
export function buyRelic(id: string): Result {
  const state = store.get();
  const r = relicById[id];
  if (r?.shop !== 'null') return { ok: false, reason: 'That relic is not for sale' };
  if (!inNull(state)) return { ok: false, reason: 'Sold by the Trader in the NULL biome' };
  if ((state.relics?.[id] ?? 0) >= 1) return { ok: false, reason: 'You already have one' };
  if (state.nullCash < (r.nullPrice as number)) return { ok: false, reason: 'Not enough N$' };
  store.set({ nullCash: state.nullCash - (r.nullPrice as number), relics: { ...state.relics, [id]: 1 } });
  return { ok: true };
}

// ---------------- quests and lore ----------------
export function questProgress(q: Quest, state: Save = store.get()): { value: number; target: number; done: boolean } {
  switch (q.type) {
    case 'catch': {
      const value = q.loc ? state.stats.byLoc[q.loc] ?? 0 : state.stats.caught;
      return { value: Math.min(value, q.n as number), target: q.n as number, done: value >= (q.n as number) };
    }
    case 'catchFish': {
      const done = (state.book[q.fishId as string]?.caught ?? 0) > 0;
      return { value: done ? 1 : 0, target: 1, done };
    }
    case 'sell':
      return { value: Math.min(state.stats.sold, q.n as number), target: q.n as number, done: state.stats.sold >= (q.n as number) };
    case 'level':
      return { value: Math.min(state.level, q.n as number), target: q.n as number, done: state.level >= (q.n as number) };
    case 'invite': { // counted by the server (shared/friends.ts), cached in the save
      const n = state.friendship?.counted ?? 0;
      return { value: Math.min(n, q.n as number), target: q.n as number, done: n >= (q.n as number) };
    }
    default:
      return { value: 0, target: 1, done: false };
  }
}

export function claimQuest(id: string): Outcome<{ reward: Quest['reward']; xpGain: number; leveledUp: boolean; level: number; lore: Lore | null; achievements: EarnedAchievement[] }> {
  const state = store.get();
  const q = questById[id];
  if (!q) return { ok: false, reason: 'No such quest' };
  if (state.quests[id]?.claimed) return { ok: false, reason: 'Already claimed' };
  if (!questProgress(q, state).done) return { ok: false, reason: 'Not finished yet' };
  const r = q.reward;
  const bait = { ...state.bait };
  for (const [b, n] of Object.entries(r.bait ?? {})) bait[b] = (bait[b] ?? 0) + n;
  const titles = r.title && !state.titles.includes(r.title) ? [...state.titles, r.title] : state.titles;
  const lore = q.lore && !state.lore.includes(q.lore) ? [...state.lore, q.lore] : state.lore;
  const ownedRods = r.rod && !state.ownedRods.includes(r.rod) ? [...state.ownedRods, r.rod] : state.ownedRods;
  const xpGain = questXp(q, state.level, xpBoost());
  const leveled = advance(state, xpGain);
  store.set({
    ownedRods,
    money: state.money + (r.money ?? 0), bait, titles, lore, title: state.title ?? r.title ?? null,
    quests: { ...state.quests, [id]: { claimed: true } },
    xp: leveled.xp, level: leveled.level,
  });
  return { ok: true, reward: r, xpGain, leveledUp: leveled.gained > 0, level: leveled.level, lore: q.lore ? loreById[q.lore] : null, achievements: checkAchievements() };
}

// ---------------- profile: titles, skins, trophy shelf ----------------
export function setTitle(title: string | null) {
  const state = store.get();
  if (title !== null && !state.titles.includes(title)) return false;
  store.set({ title });
  return true;
}

export function setSkin(id: string | null) {
  const state = store.get();
  if (id !== null && !state.skins.includes(id)) return false;
  store.set({ skin: id });
  return true;
}

// A skin the player picked wins; otherwise a mastered rod shows its golden skin.
export const activeSkin = (state: Save = store.get()) => {
  if (state.skin) return skinById[state.skin] ?? null;
  return entryOf(state.rod)?.status === 'mastered' ? goldenSkinFor(rodById(state.rod)) : null;
};

export const SHELF_SIZE = 5;

// Copies a fish from the bag onto the shelf, so it stays even after you sell it.
export function shelfAdd(uid: number): Result {
  const state = store.get();
  const item = state.bag.find((i) => i.uid === uid);
  if (!item || item.kind === 'junk') return { ok: false, reason: 'Only fish go on the shelf' };
  if (state.shelf.length >= SHELF_SIZE) return { ok: false, reason: 'The shelf is full' };
  const shelved: ShelfFish = { fishId: item.fishId, kg: item.kg, size: item.size ?? null, mutations: item.mutations, price: item.price };
  store.set({ shelf: [...state.shelf, shelved] });
  return { ok: true };
}

export function shelfRemove(index: number) {
  const state = store.get();
  store.set({ shelf: state.shelf.filter((_, i) => i !== index) });
}

// ---------------- daily login streak (uses the local date) ----------------
const pad = (n: number) => String(n).padStart(2, '0');
export const dateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayStr = () => dateKey(new Date());
const addDays = (key: string, n: number) => { const [y, m, d] = key.split('-').map(Number); return dateKey(new Date(y, m - 1, d + n)); };

export function dailyStatus(today = todayStr(), state: Save = store.get()): DailyStatus {
  const { last, streak } = state.daily;
  if (last === today) return { available: false, streak, day: ((streak - 1) % 7) + 1 };
  const nextStreak = last === addDays(today, -1) ? streak + 1 : 1;
  const day = ((nextStreak - 1) % 7) + 1;
  return { available: true, streak: nextStreak, day, reward: dailyRewards[day - 1] };
}

export function claimDaily(today = todayStr(), rng: Rng = Math.random): Outcome<{ day: number; streak: number; reward: DailyReward; surprise: BagFish | null }> {
  const state = store.get();
  const status = dailyStatus(today, state);
  if (!status.available) return { ok: false, reason: 'Already claimed today' };
  const r = status.reward;
  const bait = { ...state.bait };
  for (const [b, n] of Object.entries(r.bait ?? {})) bait[b] = (bait[b] ?? 0) + n;
  let bag = state.bag;
  let nextUid = state.nextUid;
  let surprise: BagFish | null = null;
  if (r.mutation || rng() < MUTATION_SURPRISE_CHANCE) {
    const f = fish.filter((x) => x.tier === 0 && !x.req && !x.hidden)[Math.floor(rng() * 8)] ?? fishById.cod;
    const mut = ['golden', 'greedy', 'shaky'][Math.floor(rng() * 3)];
    const [min, max] = f.kg;
    const kg = Math.round((min + (max - min) * rng() * 0.5) * 100) / 100;
    surprise = { uid: nextUid, fishId: f.id, kg, size: null, mutations: [mut], price: priceOf(f, [mut]) };
    bag = [...bag, surprise];
    nextUid += 1;
  }
  store.set({ money: state.money + r.money, bait, bag, nextUid, daily: { last: today, streak: status.streak } });
  return { ok: true, day: status.day, streak: status.streak, reward: r, surprise };
}



// ---------------- the world map: sail to a named far spot ----------------
export function sailToSpot(spotId: string): Outcome<{ travelSeconds: number; spot: (typeof spotById)[string] }> {
  const spot = spotById[spotId];
  if (!spot) return { ok: false, reason: 'Unknown spot' };
  const state = store.get();
  const boat = currentBoat(state);
  if (!boat) return { ok: false, reason: 'You need a boat to go out there' };
  if (conditionsHere(state.location).weather === 'storm' && !boat.stormSafe) return { ok: false, reason: 'Too stormy for the rowboat' };
  store.set({
    location: spot.loc, zone: 'far', spot: spotId,
    visited: state.visited.includes(spot.loc) ? state.visited : [...state.visited, spot.loc],
  });
  checkAchievements();
  return { ok: true, travelSeconds: boat.travelSeconds, spot };
}

// ---------------- rewards handed out by the server (Sea Titan, tournament) ----------------
export function applyReward(r: Reward = {}) {
  const s = store.get();
  const bait = { ...s.bait };
  for (const [id, n] of Object.entries(r.bait ?? {})) bait[id] = (bait[id] ?? 0) + n;
  const titles = [...s.titles];
  for (const t of r.titles ?? (r.title ? [r.title] : [])) if (typeof t === 'string' && !titles.includes(t)) titles.push(t);
  const skins = [...s.skins];
  for (const k of r.skins ?? (r.skin ? [r.skin] : [])) if (skinById[k] && !skins.includes(k)) skins.push(k);
  const materials = { ...s.materials };
  for (const [k, n] of Object.entries(r.materials ?? {})) materials[k] = (materials[k] ?? 0) + n;
  store.set({ money: s.money + (r.money ?? 0), bait, titles, skins, materials, title: s.title ?? titles[0] ?? null });
  return checkAchievements();
}

// ---------------- the Advent calendar: titles, bait, rod skins and cosmetics ----------------
// Returns one line per thing given, for the popup.
export function applyAdventExtras(reward: Reward) {
  const s = store.get();
  const bait = { ...s.bait };
  for (const [id, n] of Object.entries(reward.bait ?? {})) bait[id] = (bait[id] ?? 0) + n;
  const titles = [...new Set([...s.titles, ...(reward.titles ?? [])])];
  const skins = [...new Set([...s.skins, ...(reward.skins ?? [])])];
  const owned = [...new Set([...s.cosmetics.owned, ...(reward.cosmetics ?? [])])];
  store.set({ bait, titles, skins, cosmetics: { ...s.cosmetics, owned }, title: s.title ?? titles[0] ?? null });
  return [
    ...(reward.titles ?? []).map((t) => `Title: ${titleName(t)}`),
    ...(reward.skins ?? []).map((id) => `Rod skin: ${skinNames[id]?.name ?? id}`),
    ...(reward.cosmetics ?? []).map((id) => `${cosmeticById[id]?.name ?? id}`),
    ...Object.entries(reward.bait ?? {}).map(([id, n]) => `${n} ${baitById[id]?.name ?? id}`),
  ];
}

// One item per category can be worn; tapping the worn one takes it off.
export function wearCosmetic(id: string) {
  const s = store.get();
  const item = cosmeticById[id];
  if (!item || !s.cosmetics.owned.includes(id)) return false;
  store.set({ cosmetics: { ...s.cosmetics, [item.kind]: s.cosmetics[item.kind] === id ? null : id } });
  return true;
}

// ---------------- gifts from the admin panel ----------------
// The one place a gift becomes part of the save. Everything given is recorded in save.legit, so the fair-play checks let it through.
// Returns { title, lines } for the "A gift from Itz!" popup.
export function applyGift(g: Gift): { title: string; lines: string[] } {
  const s = store.get();
  const fmtN = (n: number) => Math.round(n).toLocaleString('en-US');
  switch (g.kind) {
    case 'money':
      store.set({ money: s.money + (g.amount as number) });
      return { title: `${fmtN(g.amount as number)} D`, lines: ['Added to your wallet'] };
    case 'xp': {
      const grown = advance(s, g.amount as number);
      store.set({ xp: grown.xp, level: grown.level });
      checkAchievements();
      return { title: `${fmtN(g.amount as number)} XP`, lines: [grown.gained ? `You reached level ${grown.level}` : 'Added to your level'] };
    }
    case 'rod': {
      const rod = rodById(g.rodId);
      if (s.ownedRods.includes(g.rodId as string)) return { title: rod.name, lines: ['You already own this rod'] };
      store.set({ ownedRods: [...s.ownedRods, g.rodId as string], legit: { ...s.legit, rods: [...s.legit.rods, g.rodId as string] } });
      checkAchievements();
      return { title: rod.name, lines: ['A new rod. Find it in the Rods tab'] };
    }
    case 'fish': {
      const f = fishById[g.fishId as string];
      const uid = s.nextUid;
      const item = { uid, fishId: f.id, kg: g.kg as number, size: g.size ?? null, mutations: g.mutations ?? [], price: priceOf(f, g.mutations ?? [], g.size ?? null, g.kg as number) };
      const prev = s.book[f.id];
      const book = { ...s.book, [f.id]: { caught: (prev?.caught ?? 0) + 1, bestKg: Math.max(prev?.bestKg ?? 0, g.kg as number), mutations: [...new Set([...(prev?.mutations ?? []), ...item.mutations])] } };
      store.set({ bag: [...s.bag, item], nextUid: uid + 1, book, legit: { ...s.legit, uids: [...s.legit.uids, uid], fish: s.legit.fish + 1 } });
      checkAchievements();
      return { title: displayName(f, item.mutations), lines: [`${g.kg} kg, worth ${fmtN(item.price)} D`, 'Added to your bag'] };
    }
    case 'relic': {
      store.set({ relics: { ...s.relics, [g.relicId as string]: (s.relics?.[g.relicId as string] ?? 0) + (g.count as number) } });
      return { title: `${g.count} ${relicById[g.relicId as string]?.name ?? g.relicId}`, lines: ['Added to your relics'] };
    }
    case 'enchant': {
      store.set({ enchants: { ...s.enchants, [s.rod]: g.enchantId as string } });
      return { title: enchantById[g.enchantId as string]?.name ?? g.enchantId, lines: [`Put on ${rodById(s.rod).name}, the rod in your hands`] };
    }
    default:
      return { title: 'A gift', lines: [] };
  }
}
