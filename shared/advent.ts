// The Advent calendar of the Christmas Event: 15 doors, their quests and rewards, and the rules for when a door is open.
// The game and the Worker both read this, so they always agree. All times are server times.
import { XMAS } from './christmas.ts';
import type { Counts } from './types.ts';

export interface Door { door: number; type: string; n: number[]; text: string; alt?: { when: string; n: number }; spare?: number; spareBelow?: number }
export interface ServerReward { kind: string; relicId?: string; count?: number; tier?: number; rodId?: string }
export interface DoorReward { server?: ServerReward[]; titles?: string[]; bait?: Counts; skins?: string[]; cosmetics?: string[] }
/** The part of an event run that says when doors open. */
interface RunTimes { startTime: number; endTime: number }

// Quest sizes grow with the player's level: [levels 1-99, 100-399, 400+]
export const LEVEL_BANDS = [1, 100, 400];
export const bandOf = (level: number) => LEVEL_BANDS.reduce((band, from, i) => (level >= from ? i : band), 0);
export const RARITY_BY_BAND = [2, 3, 4]; // door 7: Rare, Epic, Legendary

// type: what is counted (see src/systems/advent.ts). n: how many, per level band.
// alt: a second way through, only when `when` is true at the time of the catch (or always):
//   eventOver  the event has ended, so Frozen Spikes and its snow are gone    noBait  you own no bait at all
//   maxLevel   no more levels to gain    fewPlaces  fewer than 3 places open to you    always
export const DOORS: Door[] = [
  { door: 1, type: 'spikes', n: [1, 1, 1], text: 'Visit Frozen Spikes and catch a fish', alt: { when: 'eventOver', n: 5 } },
  { door: 2, type: 'catch', n: [10, 13, 16], text: 'Catch {n} fish' },
  { door: 3, type: 'levels', n: [2, 2, 2], text: 'Gain {n} levels', alt: { when: 'maxLevel', n: 20 } },
  { door: 4, type: 'snow', n: [1, 2, 3], text: 'Catch {n} fish while it snows', alt: { when: 'eventOver', n: 15 } },
  { door: 5, type: 'mutated', n: [1, 2, 3], text: 'Catch {n} mutated fish' },
  { door: 6, type: 'streak', n: [3, 4, 5], text: 'Catch {n} different species in a row' },
  { door: 7, type: 'rarity', n: [1, 1, 1], text: 'Catch a fish of {rarity} rarity or better' },
  { door: 8, type: 'spikesNight', n: [1, 1, 1], text: 'Catch a fish at night in Frozen Spikes', alt: { when: 'eventOver', n: 15 }, spare: 25 },
  { door: 9, type: 'bait', n: [1, 2, 3], text: 'Catch {n} fish with a bait equipped', alt: { when: 'noBait', n: 15 } },
  { door: 10, type: 'giant', n: [1, 1, 2], text: 'Catch {n} Giant-size fish' },
  { door: 11, type: 'places', n: [3, 3, 3], text: 'Fish in {n} different locations', alt: { when: 'fewPlaces', n: 15 } },
  { door: 12, type: 'fog', n: [1, 2, 3], text: 'Catch {n} fish in the fog', alt: { when: 'eventOver', n: 15 } },
  { door: 13, type: 'spikesEpic', n: [2, 3, 4], text: 'Catch {n} Epic or better Frozen Spikes fish', alt: { when: 'eventOver', n: 20 } },
  { door: 14, type: 'spikesLegendary', n: [1, 1, 2], text: 'Catch {n} Legendary Frozen Spikes fish', alt: { when: 'eventOver', n: 25 }, spare: 20, spareBelow: 20 },
  { door: 15, type: 'spikesSpecies', n: [5, 6, 7], text: 'Catch {n} different Frozen Spikes species', alt: { when: 'eventOver', n: 30 } },
];
// `spare`: this many catches in Frozen Spikes also open the door. Door 8: for players who keep meeting daylight.
// Door 14, only below level `spareBelow`: a starting rod can rarely land a Legendary.

// What each door gives. `server` items (relics, fish, rods) are only granted after the Worker agrees.
// The rest (cosmetics, titles, bait) can be claimed offline and is synced later.
export const REWARDS: Record<number, DoorReward> = {
  1: { server: [{ kind: 'relic', relicId: 'pebble', count: 2 }, { kind: 'spikesFish', tier: 3 }] },
  2: { titles: ['Snowflake'], bait: { shiny: 3 } },
  3: { skins: ['frostedwood'] },
  4: { cosmetics: ['snowflakes'] },
  5: { cosmetics: ['evergreen'] },
  6: { cosmetics: ['candyred'] },
  7: { titles: ['Jingle Fisher'], bait: { golden: 1 } },
  8: { skins: ['candystripe'] },
  9: { cosmetics: ['sparklelights'] },
  10: { cosmetics: ['holly'] },
  11: { titles: ['Frozen Angler'], bait: { shiny: 2 } },
  12: { cosmetics: ['auroragreen'] },
  13: { skins: ['gingerbread'] },
  14: { cosmetics: ['snowsplash'] },
  15: { titles: ["Santa's Favorite"], server: [{ kind: 'relic', relicId: 'halo', count: 1 }, { kind: 'spikesFish', tier: 4 }, { kind: 'rod', rodId: 'candycanerod' }] },
};

export const ADVENT_TITLES = Object.values(REWARDS).flatMap((r) => r.titles ?? []);
export const needsServer = (door: number) => !!REWARDS[door]?.server;
export const doorById = (door: number): Door | null => DOORS[door - 1] ?? null;

export const opensAt = (run: RunTimes, door: number) => run.startTime + (door - 1) * XMAS.doorEveryMs;
// A door opens on its day if the event is still running then, and stays claimable for the grace period after the end.
export const hasOpened = (run: RunTimes | null | undefined, door: number, now: number) => !!run && opensAt(run, door) <= now && opensAt(run, door) < run.endTime;
export const claimable = (run: RunTimes | null | undefined, door: number, now: number) => hasOpened(run, door, now) && now < run!.endTime + XMAS.claimGraceMs;
