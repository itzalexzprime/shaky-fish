import { DOORS, REWARDS, bandOf, RARITY_BY_BAND, claimable, hasOpened, doorById, needsServer } from '../../shared/advent.ts';
import { XMAS } from '../../shared/christmas.ts';
import { locationById, locations } from '../data/locations.ts';
import { balance } from '../data/balance.ts';
import { store } from './store.ts';
import { bus } from './bus.ts';
import { run, serverNow, isActive } from './christmas.ts';
import type { EventRun, Save, Size } from '../../shared/types.ts';
import type { Door } from '../../shared/advent.ts';

export type DoorProgress = { main: number; alt: number; spare: number; seen: string[]; base: { caught: number; level: number } };
export type RunState = { doors: Record<string, DoorProgress>; claimed: Record<string, boolean>; pending: number[] };
/** One catch, as the doors see it. */
export interface AdventCatch { location: string; weather: string; night: boolean; tier: number; mutated: boolean; bait: boolean; size: Size | null; fishId: string }

// Quest progress and claimed doors, kept per run in the save:
//   save.advent[runId] = { doors: { n: progress }, claimed: { n: true }, pending: [n] }
//   progress = { main, alt, spare, seen: [species or places], base: { caught, level } }
// Progress counts for every open door at once, from the moment the door opens.
const KEEP_RUNS = 3;
const emptyRun = (): RunState => ({ doors: {}, claimed: {}, pending: [] });
export const runState = (): RunState => (run() ? store.get().advent?.[(run() as EventRun).runId] as RunState | undefined ?? emptyRun() : emptyRun());

function saveRun(next: RunState) {
  const all = { ...store.get().advent, [(run() as EventRun).runId]: next };
  const ids = Object.keys(all).sort().slice(-KEEP_RUNS); // run ids start with their start time, so this keeps the newest
  store.set({ advent: Object.fromEntries(ids.map((id) => [id, all[id]])) });
}

const fresh = (state: Save): DoorProgress => ({ main: 0, alt: 0, spare: 0, seen: [], base: { caught: state.stats.caught, level: state.level } });
const openDoors = () => { const x = run(); return x ? DOORS.filter((d) => hasOpened(x, d.door, serverNow())) : []; };

// Gives every newly opened door its starting point. Cheap enough to call often.
export function tick() {
  if (!run()) return;
  const mine = runState();
  const added = openDoors().filter((d) => !mine.doors[d.door]);
  if (!added.length) return;
  const state = store.get();
  saveRun({ ...mine, doors: { ...mine.doors, ...Object.fromEntries(added.map((d) => [d.door, fresh(state)])) } });
  bus.emit('advent', {});
}

const openPlaces = (state: Save) => locations.filter((l) => !l.requires || (l.eventOnly && isActive()) || (l.requires.level && !l.requires.quests && state.level >= l.requires.level)).length;

function altApplies(when: string, state: Save) {
  if (when === 'eventOver') return !isActive();
  if (when === 'maxLevel') return state.level >= balance.xp.maxLevel;
  if (when === 'noBait') return Object.values(state.bait).every((n) => !n);
  if (when === 'fewPlaces') return openPlaces(state) < 3;
  return when === 'always';
}

// What one catch adds to one door. c: { location, weather, night, tier, mutated, bait, size, fishId }
function advanceDoor(d: Door, p: DoorProgress, c: AdventCatch, state: Save): DoorProgress {
  const spikes = c.location === 'spikes';
  const one = (yes: boolean) => (yes ? { ...p, main: p.main + 1 } : p);
  const unique = (key: string, yes: boolean) => (yes && !p.seen.includes(key) ? { ...p, seen: [...p.seen, key], main: p.seen.length + 1 } : p);
  switch (d.type) {
    case 'spikes': return one(spikes);
    case 'catch': return one(true);
    case 'levels': return { ...p, main: Math.max(p.main, state.level - p.base.level) };
    case 'snow': return one(c.weather === 'snow');
    case 'mutated': return one(c.mutated);
    case 'streak': { // a repeated species starts the streak again from that fish
      const seen = p.seen.includes(c.fishId) ? [c.fishId] : [...p.seen, c.fishId];
      return { ...p, seen, main: Math.max(p.main, seen.length) };
    }
    case 'rarity': return one(c.tier >= RARITY_BY_BAND[bandOf(p.base.level)]);
    case 'spikesNight': return { ...one(spikes && c.night), spare: p.spare + (spikes ? 1 : 0) };
    case 'bait': return one(c.bait);
    case 'giant': return one(c.size === 'giant' || c.size === 'colossal');
    case 'places': return unique(c.location, true);
    case 'fog': return one(c.weather === 'fog');
    case 'spikesEpic': return one(spikes && c.tier >= 3);
    case 'spikesLegendary': return { ...one(spikes && c.tier === 4), spare: p.spare + (spikes ? 1 : 0) };
    case 'spikesSpecies': return unique(c.fishId, spikes);
    default: return p;
  }
}

// Called after every catch (the save already counts it).
export function onCatch(c: AdventCatch) {
  if (!run()) return;
  const mine = runState();
  const state = store.get();
  const doors = { ...mine.doors };
  let ready = false;
  for (const d of openDoors()) {
    if (mine.claimed[d.door]) continue;
    const before = doors[d.door] ?? { ...fresh(state), base: { caught: state.stats.caught - 1, level: state.level } };
    let p = advanceDoor(d, before, c, state);
    if (d.alt && altApplies(d.alt.when, state)) p = { ...p, alt: p.alt + 1 };
    doors[d.door] = p;
    if (!isDone(d, before, state) && isDone(d, p, state)) ready = true;
  }
  saveRun({ ...mine, doors });
  if (ready) bus.emit('advent-ready', {});
  bus.emit('advent', {});
}

export const goalOf = (d: Door, p?: DoorProgress) => d.n[bandOf(p?.base?.level ?? store.get().level)];
export const rarityName = (p?: DoorProgress) => balance.tiers[RARITY_BY_BAND[bandOf(p?.base?.level ?? store.get().level)]];
export const questText = (d: Door, p?: DoorProgress) => d.text.replace('{n}', goalOf(d, p) as unknown as string).replace('{rarity}', rarityName(p));

// How far along a door is: the real counter, never more than the catches made since it opened.
export function progressOf(d: Door, p: DoorProgress | undefined, state: Save = store.get()) {
  if (!p) return { value: 0, target: goalOf(d, p), alt: null };
  const since = Math.max(0, state.stats.caught - p.base.caught);
  const target = goalOf(d, p);
  const counted = d.type === 'levels' ? Math.max(0, state.level - p.base.level) : Math.min(p.main, since); // levels can also come from quests
  const alt = d.alt && p.alt > 0 ? { value: Math.min(p.alt, since, d.alt.n), target: d.alt.n } : null;
  const spare = d.spare && p.spare > 0 && (!d.spareBelow || p.base.level < d.spareBelow) ? { value: Math.min(p.spare, since, d.spare), target: d.spare } : null;
  return { value: Math.min(counted, target), target, alt: alt ?? spare };
}

export function isDone(d: Door, p: DoorProgress | undefined, state: Save = store.get()) {
  const g = progressOf(d, p, state);
  return g.value >= g.target || (!!g.alt && g.alt.value >= g.alt.target);
}

// 'locked' | 'open' | 'ready' | 'claimed' | 'closed'
export function doorStatus(door: number) {
  const x = run();
  if (!x) return 'closed';
  const mine = runState();
  if (mine.claimed[door]) return 'claimed';
  const now = serverNow();
  if (!hasOpened(x, door, now)) return 'locked';
  if (!claimable(x, door, now)) return 'closed';
  return isDone(doorById(door) as Door, mine.doors[door]) ? 'ready' : 'open';
}

export const anyReady = () => !!run() && DOORS.some((d) => doorStatus(d.door) === 'ready');
// Is there a calendar to show at all (an event that is running, or ended less than the grace period ago)?
export const visible = () => !!run() && serverNow() < (run() as EventRun).endTime + XMAS.claimGraceMs;

export function markClaimed(door: number, { pending = false } = {}) {
  const mine = runState();
  saveRun({ ...mine, claimed: { ...mine.claimed, [door]: true }, pending: pending ? [...mine.pending.filter((n) => n !== door), door] : mine.pending.filter((n) => n !== door) });
  bus.emit('advent', {});
}

export function dropPending(door: number) {
  const mine = runState();
  saveRun({ ...mine, pending: mine.pending.filter((n) => n !== door) });
}

export { REWARDS, DOORS, needsServer, locationById };
