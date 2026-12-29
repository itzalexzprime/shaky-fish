// The online world: which global fish exist, where they can be, and the schedule they follow.
// Pure functions only, so the game, the server and the tests all get the same answers.

import type { Dict } from './types.ts';

export interface Species { id: string; name: string; plural: string; total: number }
export interface Spot { id: string; name: string; loc: string; x: number; y: number }

export const GLOBAL_SPECIES: Species[] = [
  { id: 'orca', name: 'Orca', plural: 'Orcas', total: 50 },
  { id: 'megalodon', name: 'Megalodon', plural: 'Megalodons', total: 50 },
  { id: 'narwhal', name: 'Narwhal', plural: 'Narwhals', total: 50 },
];
export const speciesById: Dict<Species> = Object.fromEntries(GLOBAL_SPECIES.map((s) => [s.id, s]));

// Far spots on the map. Each belongs to one place's far zone, so a boat is needed to reach it.
// x and y are positions on the world map screen (0 to 100).
export const SPOTS: Spot[] = [
  { id: 'kelp-shoals', name: 'Kelp Shoals', loc: 'shore', x: 18, y: 62 },
  { id: 'gull-rock', name: 'Gull Rock', loc: 'shore', x: 30, y: 78 },
  { id: 'sunken-pier', name: 'Sunken Pier', loc: 'shore', x: 12, y: 84 },
  { id: 'icebreaker-gap', name: 'Icebreaker Gap', loc: 'frost', x: 52, y: 18 },
  { id: 'aurora-deep', name: 'Aurora Deep', loc: 'frost', x: 66, y: 28 },
  { id: 'floe-edge', name: 'Floe Edge', loc: 'frost', x: 44, y: 34 },
  { id: 'drowned-grove', name: 'Drowned Grove', loc: 'murk', x: 78, y: 66 },
  { id: 'lantern-reach', name: 'Lantern Reach', loc: 'murk', x: 88, y: 52 },
  { id: 'moss-maw', name: 'Moss Maw', loc: 'murk', x: 70, y: 84 },
];
export const spotById: Dict<Spot> = Object.fromEntries(SPOTS.map((s) => [s.id, s]));

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Every moveMinutes the global fish pick new spots. The spots come from a seeded shuffle of the time block,
// so everybody gets the same answer with no server call, and two species never share a spot.
export function spotsAt(now: number, moveMinutes = 30) {
  const blockMs = moveMinutes * 60000;
  const block = Math.floor(now / blockMs);
  const rnd = mulberry32(Math.imul(block ^ 0x5bd1e995, 2654435761));
  const order = SPOTS.map((s) => s.id);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  // Only one global fish shows up per block, and sometimes none: each species is around for one block (30 minutes)
  // roughly every 90 minutes, and two species are never out at the same time.
  const roll = rnd();
  const active = roll < 0.96 ? GLOBAL_SPECIES[Math.floor(roll / 0.32)] : null;
  const out: Dict<string | null> = {};
  GLOBAL_SPECIES.forEach((s) => { out[s.id] = active && active.id === s.id ? order[0] : null; });
  return { spots: out, block, nextMoveAt: (block + 1) * blockMs };
}

const aOrAn = (word: string) => (/^[aeiou]/i.test(word) ? 'an' : 'a');
export const withArticle = (word: string) => `${aOrAn(word)} ${word}`;

// The wording of announcements lives here so the server and the tests agree.
export const announce = {
  globalCatch: (player: string, species: Species, left: number) => `${player} caught ${withArticle(species.name)}! ${left} ${species.plural.toLowerCase()} left.`,
  lastOne: (player: string, species: Species) => `${player} caught the last ${species.name}! The ${species.plural.toLowerCase()} are gone.`,
  agonoic: (player: string, fishName: string) => `${player} caught an Agonoic ${fishName}!`,
  secret: (player: string, fishName: string) => `${player} caught ${fishName}, a Secret fish!`,
  restock: (species: Species, n: number) => `${n} ${species.plural.toLowerCase()} have returned to the sea.`,
  bossAwake: () => 'The Sea Titan has awoken! Join the fight.',
  bossEscaped: () => 'The Sea Titan sank back into the deep.',
  bossDefeated: (names: string[]) => `The Sea Titan was defeated! Final catch by ${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0]}.`,
};
