// One versioned save in localStorage. State is replaced, never edited in place.
// Old saves are upgraded step by step (v1 -> v2 -> ... -> v7) every time they load.
import { storageKey } from './storageKey.js';
import { advance, maxLevel } from './xp.js';

const KEY = storageKey('shakyfish.save.v1'); // key stays the same so old saves are found and migrated
export const SAVE_VERSION = 7;

const defaultStats = () => ({
  caught: 0, byLoc: {}, byZone: { near: 0, far: 0 }, sold: 0,
  mutated: 0, maxStack: 0, agonoic: 0, cosmic: 0, giants: 0, colossal: 0, tiny: 0, junk: 0, treasure: 0,
});

export const defaults = () => ({
  version: SAVE_VERSION,
  money: 0,
  xp: 0,
  level: 1,
  ownedRods: ['rusty'],
  rod: 'rusty',
  location: 'shore',
  zone: 'near', // near = from the pier, far = from a boat
  bag: [], // fish: { uid, fishId, kg, size, mutations:[ids], price }   junk: { uid, kind:'junk', junkId, price }
  book: {}, // fishId -> { caught, bestKg, mutations:[ids] }
  nextUid: 1,
  // v3
  boats: [], // owned boat ids
  boat: null, // boat in use
  bait: { worm: 0, shiny: 0, golden: 0 },
  activeBait: null,
  stats: defaultStats(),
  visited: ['shore'],
  quests: {}, // questId -> { claimed: true }
  lore: [], // unlocked lore ids
  junkBook: {}, // junk or treasure id -> times found
  achievements: {}, // id -> time earned
  titles: [], // earned titles
  title: null, // title shown on the profile
  skins: [], // unlocked rod skins
  skin: null, // rod skin in use
  shelf: [], // up to 5 trophy fish { fishId, kg, size, mutations }
  daily: { last: null, streak: 0 },
  // v4: the online world
  spot: null, // a named far spot (set by sailing there from the world map), null for ordinary fishing
  friends: [], // [{ id, name }] friend codes you added
  materials: { titanScale: 0, abyssPearl: 0, krakenInk: 0, orcaTooth: 0, megalodonTooth: 0, narwhalTusk: 0 }, // crafting materials: Titan Scale (Sea Titan), Abyss Pearl and Kraken Ink (deep water)
  // v5 (game v4a)
  unlocked: [], // places opened for good, such as the Rainbow Islands once you have climbed the stairs
  // v6 (game v4c)
  relics: {}, // relic id -> count, found while fishing and spent at the enchant table in Owl's Land
  enchants: {}, // rod id -> enchant id (one per rod)
  elevator: { pass: false, tokens: 0 }, // the Owl's Land elevator
  online: { bestWeek: null, rarest: null, claimedBoss: [], claimedWeeks: [], titanFights: 0 }, // bestWeek: { week, score, claim, sent }; rarest: your priciest catch ever
});

const asObject = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const asArray = (v) => (Array.isArray(v) ? v : []);

// Upgrades any older save to the current shape. Never throws on odd data.
export function migrate(raw) {
  if (!raw || typeof raw !== 'object') return defaults();
  let d = { ...raw };
  const from = Number.isInteger(d.version) ? d.version : 1;

  if (from < 2) d = { ...d, location: d.location ?? 'shore' };
  if (from < 3) {
    const book = asObject(d.book);
    const caught = Object.values(book).reduce((sum, e) => sum + (Number(e?.caught) || 0), 0);
    d = { ...d, stats: { ...defaultStats(), caught }, visited: [d.location ?? 'shore'] };
  }

  // v7 (game v4.1): XP was retuned. A level is never lowered: if stored XP is now enough for more levels, they are granted.
  // Money, rods, fish, quests and everything else are copied across untouched.
  if (from < 7 || !Number.isFinite(d.xp) || !Number.isInteger(d.level)) {
    const level = Math.min(maxLevel, Math.max(1, Math.floor(Number(d.level) || 1)));
    const grown = advance({ xp: Math.max(0, Number(d.xp) || 0), level }, 0);
    d = { ...d, xp: grown.xp, level: Math.max(level, grown.level) };
  }

  const base = defaults();
  const out = { ...base, ...d, version: SAVE_VERSION };
  out.stats = { ...base.stats, ...asObject(d.stats), byLoc: asObject(d.stats?.byLoc), byZone: { ...base.stats.byZone, ...asObject(d.stats?.byZone) } };
  out.bait = { ...base.bait, ...asObject(d.bait) };
  out.daily = { ...base.daily, ...asObject(d.daily) };
  out.materials = { ...base.materials, ...asObject(d.materials) };
  out.online = { ...base.online, ...asObject(d.online) };
  out.relics = asObject(d.relics);
  out.enchants = asObject(d.enchants);
  out.elevator = { ...base.elevator, ...asObject(d.elevator) };
  out.elevator.tokens = Math.max(0, Math.floor(Number(out.elevator.tokens) || 0));
  out.elevator.pass = out.elevator.pass === true;
  if (!Array.isArray(out.online.claimedBoss)) out.online.claimedBoss = [];
  if (!Array.isArray(out.online.claimedWeeks)) out.online.claimedWeeks = [];
  out.ownedRods = asArray(d.ownedRods).length ? d.ownedRods : ['rusty'];
  if (!out.ownedRods.includes(out.rod)) out.rod = out.ownedRods[0];
  for (const k of ['bag', 'boats', 'visited', 'lore', 'titles', 'skins', 'shelf', 'friends', 'unlocked']) out[k] = asArray(out[k]);
  for (const k of ['book', 'quests', 'junkBook', 'achievements']) out[k] = asObject(out[k]);
  if (!out.visited.includes(out.location)) out.visited = [...out.visited, out.location];
  if (out.boat && !out.boats.includes(out.boat)) out.boat = out.boats[0] ?? null;
  if (out.zone === 'far' && !out.boat) out.zone = 'near';
  if (out.zone !== 'far') out.spot = null;
  if (out.skin && !out.skins.includes(out.skin)) out.skin = null;
  return out;
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaults();
    return migrate(JSON.parse(raw));
  } catch (err) {
    console.warn('Could not read save, starting fresh', err);
    return defaults();
  }
}

let state = load();
const listeners = new Set();

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('Could not write save', err);
  }
}

export const store = {
  get: () => state,
  set(patch) {
    state = { ...state, ...patch };
    persist();
    listeners.forEach((fn) => fn(state));
  },
  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  reset() {
    state = defaults();
    persist();
    listeners.forEach((fn) => fn(state));
  },
  // Writes the current state back through migrate (used by tests and the debug tools).
  reload() {
    state = load();
    persist();
    listeners.forEach((fn) => fn(state));
  },
};
persist(); // writes the migrated save straight away
