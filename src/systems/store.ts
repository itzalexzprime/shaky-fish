// One versioned save in localStorage. State is replaced, never edited in place.
// Old saves are upgraded step by step (v1 -> v2 -> ... -> v12) every time they load.
import type { Save, Stats } from '../../shared/types.ts';
import { storageKey } from './storageKey.ts';
import { advance, maxLevel, totalXp } from './xp.ts';
import { signText, checkState, defaultFlags, defaultLedger, defaultLegit } from './integrity.ts';
import { bus } from './bus.ts';

const KEY = storageKey('shakyfish.save.v1'); // key stays the same so old saves are found and migrated
export const SAVE_VERSION = 12;
const SIGNED_SINCE = 8; // saves from this version on carry a seal that must match

const defaultStats = (): Stats => ({
  caught: 0, byLoc: {}, byZone: { near: 0, far: 0 }, sold: 0,
  mutated: 0, maxStack: 0, agonoic: 0, cosmic: 0, giants: 0, colossal: 0, tiny: 0, junk: 0, treasure: 0,
});

export const defaults = (): Save => ({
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
  friendship: null, // v4.2: what the server has recorded about my invites (who invited me, who I invited, my linked friend); see online/friendship.ts
  // v8 (game v4.1): fair play. See systems/integrity.ts.
  ledger: defaultLedger(), // everything ever earned (D, XP), so a save cannot hold more than was possible
  flags: defaultFlags(), // modified: the save failed a check. Online features stay off until a backup is restored
  legit: defaultLegit(), // gifts from the admin panel, which the checks must let through
  // v9 (Christmas)
  xmas: null, // the event run as last heard from the server (systems/christmas.ts)
  hints: {}, // one-time tips already shown
  advent: {}, // runId -> quest progress and claimed doors (systems/advent.ts)
  cosmetics: { owned: [], trail: null, frame: null, nameColor: null, splash: null },
  // v10 (Xmas part 2): rod mastery and streaks (systems/mastery.ts); N$ is for the NULL biome that follows
  mastery: { rods: {}, streak: { n: 0, rod: null, best: 0 } }, // rods: rodId -> { status: 'active'|'mastered', times, seed, quests, buff }
  nullCash: 0, // N$: the NULL biome's money. Only NULL fish pay it, only inside the biome
  // v11 (the NULL biome): the run as this game last heard it from the server (systems/nullbiome.ts), like `xmas`. The bump makes an older game
  // refuse this save, because it would sell NULL fish for D.
  nullb: null,
  // v12 (New Year 2026): the once-per-player gift and wish (systems/newyear.ts), and rods with modes
  // wish: { rodId, enchants: [id, id] } once the server has granted it. asked / pending: a gift or wish was sent and no answer has arrived yet
  newyear: { gift: false, wish: null, asked: false, pending: null },
  wishEnchants: {}, // rod id -> [enchant id, enchant id], beside the normal enchant in `enchants`
  rodModes: {}, // rod id -> the chosen mode
  friendsImported: false, // the friend list has been handed to the server (online/friends.ts)
  trades: { out: {}, got: [], sent: [] }, // fish on their way to a trade, and deliveries already received (online/trades.ts)
  chestLevel: 0, // the last level whose chest was opened (systems/chests.ts)
});

const asObject = (v: unknown): Record<string, any> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, any>) : {});
const asArray = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

// Mastery data comes from old saves and from other devices, so it is rebuilt field by field. Junk is dropped, never thrown on.
function cleanMastery(raw: unknown): Save['mastery'] {
  const m = asObject(raw);
  const rods: Save['mastery']['rods'] = {};
  for (const [id, e] of Object.entries(asObject(m.rods))) if (e && typeof e === 'object' && !Array.isArray(e)) rods[id] = e as Save['mastery']['rods'][string];
  const st = asObject(m.streak);
  return { rods, streak: { n: count(st.n), rod: typeof st.rod === 'string' ? st.rod : null, best: count(st.best) } };
}

// Upgrades any older save to the current shape. Never throws on odd data.
export function migrate(raw: unknown): Save {
  if (!raw || typeof raw !== 'object') return defaults();
  let d: Record<string, any> = { ...raw };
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

  // v8 (game v4.1): signed saves and the fair-play ledger. Whatever a save holds at this moment is taken as the starting point.
  if (from < 8) {
    const caughtInBook = Object.values(asObject(d.book)).reduce((n, e) => n + (Number(e?.caught) || 0), 0);
    d = { ...d, flags: defaultFlags(), legit: defaultLegit(), ledger: {
      earned: Math.max(0, Number(d.money) || 0), xp: totalXp(d.level, d.xp), trustedUid: Math.max(0, (Number(d.nextUid) || 1) - 1),
      slackCaught: Math.max(0, caughtInBook - (Number(asObject(d.stats).caught) || 0)), baseRods: asArray(d.ownedRods).length ? [...d.ownedRods] : ['rusty'],
    } };
  }

  const base = defaults();
  const out: Save = { ...base, ...d, version: SAVE_VERSION };
  out.ledger = { ...base.ledger, ...asObject(d.ledger) };
  out.flags = { ...base.flags, ...asObject(d.flags) };
  out.legit = { ...base.legit, ...asObject(d.legit) };
  for (const k of ['rods', 'uids'] as const) out.legit[k] = asArray(out.legit[k]);
  out.stats = { ...base.stats, ...asObject(d.stats), byLoc: asObject(d.stats?.byLoc), byZone: { ...base.stats.byZone, ...asObject(d.stats?.byZone) } };
  out.bait = { ...base.bait, ...asObject(d.bait) };
  out.daily = { ...base.daily, ...asObject(d.daily) };
  out.materials = { ...base.materials, ...asObject(d.materials) };
  out.online = { ...base.online, ...asObject(d.online) };
  out.hints = asObject(d.hints);
  out.advent = asObject(d.advent);
  out.cosmetics = { ...base.cosmetics, ...asObject(d.cosmetics) };
  out.cosmetics.owned = asArray(out.cosmetics.owned);
  out.xmas = d.xmas && typeof d.xmas === 'object' && Number.isFinite(d.xmas.endTime) ? d.xmas : null;
  out.relics = asObject(d.relics);
  out.enchants = asObject(d.enchants);
  out.newyear = { gift: d.newyear?.gift === true, wish: d.newyear?.wish && typeof d.newyear.wish === 'object' ? d.newyear.wish : null,
    asked: d.newyear?.asked === true, pending: d.newyear?.pending && typeof d.newyear.pending === 'object' ? d.newyear.pending : null };
  out.wishEnchants = Object.fromEntries(Object.entries(asObject(d.wishEnchants)).filter(([, v]) => Array.isArray(v)));
  out.rodModes = asObject(d.rodModes);
  out.trades = { out: asObject(d.trades?.out), got: asArray(d.trades?.got), sent: asArray(d.trades?.sent) };
  out.friendsImported = d.friendsImported === true;
  out.chestLevel = Number.isInteger(d.chestLevel) && d.chestLevel >= 0 ? d.chestLevel : Math.floor((Number(out.level) || 1) / 10) * 10; // a player from before the chests gets only the ones ahead
  out.mastery = cleanMastery(d.mastery);
  out.nullCash = Number.isFinite(d.nullCash) && d.nullCash > 0 ? Math.floor(d.nullCash) : 0;
  out.nullb = d.nullb && typeof d.nullb === 'object' && Number.isFinite(d.nullb.endTime) ? d.nullb : null;
  out.elevator = { ...base.elevator, ...asObject(d.elevator) };
  out.elevator.tokens = Math.max(0, Math.floor(Number(out.elevator.tokens) || 0));
  out.elevator.pass = out.elevator.pass === true;
  if (!Array.isArray(out.online.claimedBoss)) out.online.claimedBoss = [];
  if (!Array.isArray(out.online.claimedWeeks)) out.online.claimedWeeks = [];
  out.ownedRods = asArray(d.ownedRods).length ? d.ownedRods : ['rusty'];
  if (!out.ownedRods.includes(out.rod)) out.rod = out.ownedRods[0];
  for (const k of ['bag', 'boats', 'visited', 'lore', 'titles', 'skins', 'shelf', 'friends', 'unlocked'] as const) out[k] = asArray(out[k]);
  for (const k of ['book', 'quests', 'junkBook', 'achievements'] as const) out[k] = asObject(out[k]);
  if (!out.visited.includes(out.location)) out.visited = [...out.visited, out.location];
  if (out.boat && !out.boats.includes(out.boat)) out.boat = out.boats[0] ?? null;
  if (out.zone === 'far' && !out.boat) out.zone = 'near';
  if (out.zone !== 'far') out.spot = null;
  if (out.skin && !out.skins.includes(out.skin)) out.skin = null;
  return out;
}

const SIG_KEY = `${KEY}:sig`;
const BACKUP_KEY = `${KEY}:backup`;
const BACKUP_EVERY_MS = 2 * 60 * 1000;
const WRITE_DELAY_MS = 800;
const withFlag = (st: Save, reasons: string[]): Save => ({ ...st, flags: { modified: true, reasons, at: Date.now() } });

function load(): Save {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaults();
    const parsed = JSON.parse(raw);
    const version = Number.isInteger(parsed?.version) ? parsed.version : 1;
    const legacy = version < SIGNED_SINCE; // saves from before signing had no seal
    if (version < SAVE_VERSION) { try { localStorage.setItem(`${KEY}:before-v${SAVE_VERSION}`, raw); } catch { /* storage full: carry on */ } }
    let st = migrate(parsed);
    if (!legacy && localStorage.getItem(SIG_KEY) !== signText(raw)) st = withFlag(st, ['the save file was changed outside the game']);
    const problems = st.flags.modified ? [] : checkState(st);
    if (problems.length) st = withFlag(st, problems);
    return st;
  } catch (err) {
    console.warn('Could not read save, starting fresh', err);
    return defaults();
  }
}

let state = load();
const listeners = new Set<(s: Save) => void>();
let dirty = false;
let writeTimer: ReturnType<typeof setTimeout> | undefined;
let lastBackupAt = 0;
let frozen = false; // set once the save in storage belongs to someone else: nothing more may be written
try { lastBackupAt = JSON.parse(localStorage.getItem(BACKUP_KEY) ?? 'null')?.at ?? 0; } catch { lastBackupAt = 0; }

// Writes the save with its seal. A save that passes every check is also copied to a backup every couple of minutes.
function write() {
  clearTimeout(writeTimer);
  writeTimer = undefined;
  dirty = false;
  if (frozen) return;
  try {
    const text = JSON.stringify(state);
    const sig = signText(text);
    localStorage.setItem(KEY, text);
    localStorage.setItem(SIG_KEY, sig);
    if (!state.flags.modified && Date.now() - lastBackupAt >= BACKUP_EVERY_MS && checkState(state).length === 0) {
      lastBackupAt = Date.now();
      localStorage.setItem(BACKUP_KEY, JSON.stringify({ at: lastBackupAt, text, sig }));
    }
  } catch (err) {
    console.warn('Could not write save', err);
  }
}

// Writes are batched: a catch changes the save several times in a second. They go to storage a moment later,
// when something important happens (a purchase) and whenever the tab is hidden or closed.
function persist(now = false): void {
  dirty = true;
  if (now) return write();
  if (!writeTimer) writeTimer = setTimeout(write, WRITE_DELAY_MS);
}

const notify = () => listeners.forEach((fn) => fn(state));

// Keeps the current save and its backup under another name, and clears the backup so it cannot be restored over a
// different game.
function setAside(suffix: string | null): () => void {
  const raw = localStorage.getItem(KEY), sig = localStorage.getItem(SIG_KEY), backup = localStorage.getItem(BACKUP_KEY);
  const undo = () => {
    for (const [k, v] of [[KEY, raw], [SIG_KEY, sig], [BACKUP_KEY, backup]] as [string, string | null][]) {
      if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v);
    }
    frozen = false;
  };
  try {
    if (raw && suffix) localStorage.setItem(`${KEY}:${suffix}`, JSON.stringify({ at: Date.now(), text: raw, sig, backup }));
    localStorage.removeItem(BACKUP_KEY);
  } catch (err) { undo(); throw err; }
  return undo;
}

// Why a save from another device cannot be used here, or null if it can.
export interface SignedSave { save: string; sig: string }
export function incomingProblem({ save, sig }: { save?: unknown; sig?: unknown } = {}): 'damaged' | 'newer_game' | 'modified' | null {
  if (typeof save !== 'string' || signText(save) !== sig) return 'damaged';
  try {
    const data = JSON.parse(save);
    if (data.version > SAVE_VERSION) return 'newer_game';
    if (data.flags?.modified) return 'modified';
    return null;
  } catch { return 'damaged'; }
}
const IMPORTANT = ['ownedRods', 'boats', 'flags', 'achievements', 'quests', 'newyear', 'trades'];

export const store = {
  get: () => state,
  set(patch: Partial<Save>): void {
    // The ledger records everything ever earned, so a save cannot hold more than the game could have given.
    let ledger = state.ledger;
    if (patch.money !== undefined && patch.money > state.money) ledger = { ...ledger, earned: ledger.earned + (patch.money - state.money) };
    if (patch.xp !== undefined || patch.level !== undefined) {
      const gain = totalXp(patch.level ?? state.level, patch.xp ?? state.xp) - totalXp(state.level, state.xp);
      if (gain > 0) ledger = { ...ledger, xp: ledger.xp + gain };
    }
    if (patch.nullCash !== undefined && patch.nullCash > state.nullCash) ledger = { ...ledger, nullEarned: (ledger.nullEarned ?? 0) + (patch.nullCash - state.nullCash) };
    state = { ...state, ...patch, ledger };
    persist(IMPORTANT.some((k) => k in patch));
    notify();
  },
  subscribe(fn: (s: Save) => void): () => void {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  reset() {
    state = defaults();
    persist(true);
    notify();
  },
  flush() { if (dirty) write(); },
  // Runs the sanity checks now. A failed check marks the save modified (and keeps it that way).
  audit() {
    if (state.flags.modified) return state.flags;
    const problems = checkState(state);
    if (problems.length) { store.set({ flags: { modified: true, reasons: problems, at: Date.now() } }); bus.emit('integrity', state.flags); }
    return state.flags;
  },
  isModified: () => !!state.flags.modified,
  isFrozen: () => frozen, // another tab has taken the game over (or the page is about to reload): nothing here may be saved or claimed

  // The save as the previous version of the game left it, kept when this version first loaded it.
  beforeUpgrade: () => localStorage.getItem(`${KEY}:before-v${SAVE_VERSION}`),

  // A shared account (online/cloud.ts). exportSave is what gets uploaded. importSave takes another device's save
  // and stops all further writing, because the page reloads right after; it returns an undo.
  exportSave(): { save: string | null; sig: string | null } {
    write();
    return { save: localStorage.getItem(KEY), sig: localStorage.getItem(SIG_KEY) };
  },
  // keep: leave the game that was here under another name (joining an account, choosing the other game after both were played).
  importSave({ save, sig }: SignedSave, { keep = false } = {}): () => void {
    write();
    frozen = true;
    const undo = setAside(keep ? 'replaced' : null);
    try {
      localStorage.setItem(KEY, save);
      localStorage.setItem(SIG_KEY, sig);
    } catch (err) { undo(); throw err; }
    return undo;
  },
  // The last save that passed every check, or null. The game offers it when a save has been modified.
  backupInfo() {
    try { const b = JSON.parse(localStorage.getItem(BACKUP_KEY) ?? 'null'); return b && signText(b.text) === b.sig ? { at: b.at } : null; } catch { return null; }
  },
  restoreBackup() {
    try {
      const b = JSON.parse(localStorage.getItem(BACKUP_KEY) ?? 'null');
      if (!b || signText(b.text) !== b.sig) return false;
      state = { ...migrate(JSON.parse(b.text)), flags: defaultFlags() };
      persist(true);
      notify();
      bus.emit('integrity', state.flags);
      return true;
    } catch { return false; }
  },
};

if (!state.flags.modified) persist(true); // writes the migrated, signed save straight away
else write();

// The game may be open in two tabs. Each would write its whole save over the other's, so the tab that wrote last (the one just
// opened or taken over) keeps playing and this one stops writing. ui/integrity.ts shows it and offers to play here instead.
const versionOf = (text: string): number => { try { return Number(JSON.parse(text).version) || 1; } catch { return SAVE_VERSION; } };
const TAB_KEY = `${KEY}:tab`; // changes whenever a tab opens the game, so the others notice at once
try { localStorage.setItem(TAB_KEY, `${Date.now()}-${Math.random()}`); } catch { /* storage blocked: nothing is saved anyway */ }
globalThis.addEventListener?.('storage', (e) => {
  if ((e.key !== KEY && e.key !== TAB_KEY) || e.newValue === null || frozen) return;
  // A tab left open on an older version of the game does not know this rule and writes its old save over ours: put ours back.
  if (e.key === KEY && versionOf(e.newValue) < SAVE_VERSION) return write();
  frozen = true;
  bus.emit('other-tab', {});
});

// Never lose the last moments: flush when the tab is hidden or closed.
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.hidden) store.flush(); });
  globalThis.addEventListener?.('pagehide', () => store.flush());
}
