import type { Dict, Save } from '../../shared/types.ts';
import { fishById } from './fish.ts';
import { locations } from './locations.ts';
import { quests } from './quests.ts';

// Each achievement can give a title and unlock a rod skin. test(state) must be cheap and pure.
const types = (s: Save) => Object.keys(s.book).length;
const caughtTier = (s: Save, tier: number) => Object.keys(s.book).some((id) => fishById[id]?.tier >= tier);
const level = (n: number) => (s: Save) => s.level >= n;

export interface Achievement { id: string; name: string; text: string; title: string; skin?: string; test: (s: Save) => boolean }
export const achievements: Achievement[] = [
  { id: 'firstCatch', name: 'First catch', text: 'Catch your first fish.', title: 'Newcomer', test: (s) => s.stats.caught >= 1 },
  { id: 'types10', name: 'Ten kinds', text: 'Catch 10 different fish types.', title: 'Collector', test: (s) => types(s) >= 10 },
  { id: 'types25', name: 'Twenty-five kinds', text: 'Catch 25 different fish types.', title: 'Naturalist', skin: 'frost', test: (s) => types(s) >= 25 },
  { id: 'types50', name: 'Fifty kinds', text: 'Catch 50 different fish types.', title: 'Ichthyologist', skin: 'aurora', test: (s) => types(s) >= 50 },
  { id: 'mythic', name: 'Myth hunter', text: 'Catch your first Mythic fish.', title: 'Myth Hunter', test: (s) => caughtTier(s, 5) },
  { id: 'exotic', name: 'Beyond rare', text: 'Catch an Exotic fish.', title: 'Legend Seeker', test: (s) => Object.keys(s.book).some((id) => fishById[id]?.tier === 6) },
  { id: 'mutation', name: 'Something different', text: 'Catch a fish with a mutation.', title: 'Lucky Strike', test: (s) => s.stats.mutated >= 1 },
  { id: 'zeus', name: 'Stormtamer', text: 'Catch the Zeus Fish.', title: 'Stormtamer', skin: 'storm', test: (s) => !!s.book.zeusfish },
  { id: 'triple', name: 'Triple threat', text: 'Catch a fish with 3 mutations.', title: 'Triple Threat', skin: 'prism', test: (s) => s.stats.maxStack >= 3 },
  { id: 'agonoic', name: 'The impossible one', text: 'Catch a fish with the Agonoic mutation.', title: 'Agonoic Survivor', skin: 'shadow', test: (s) => s.stats.agonoic >= 1 },
  { id: 'cosmic', name: 'Star fisher', text: 'Catch a fish with the Cosmic mutation.', title: 'Starfisher', skin: 'cosmic', test: (s) => s.stats.cosmic >= 1 },
  { id: 'colossal', name: 'Colossal', text: 'Catch a Colossal fish (the top 1% of its weight).', title: 'Colossal Catcher', test: (s) => (s.stats.colossal ?? 0) >= 1 },
  { id: 'giant', name: 'Big one', text: 'Catch a Giant fish.', title: 'Big Fish', test: (s) => s.stats.giants >= 1 },
  { id: 'catch100', name: 'Regular', text: 'Catch 100 fish.', title: 'Regular', test: (s) => s.stats.caught >= 100 },
  { id: 'catch1000', name: 'Veteran', text: 'Catch 1,000 fish.', title: 'Veteran', skin: 'gold', test: (s) => s.stats.caught >= 1000 },
  { id: 'wanderer', name: 'Wanderer', text: 'Visit every location.', title: 'Wanderer', test: (s) => locations.filter((l) => !l.eventOnly && !l.biome).every((l) => s.visited.includes(l.id)) }, // event places come and go, so they are not required
  { id: 'skipper', name: 'Skipper', text: 'Buy a boat.', title: 'Skipper', test: (s) => s.boats.length > 0 },
  { id: 'treasure', name: 'X marks the spot', text: 'Find a treasure chest.', title: 'Treasure Hunter', test: (s) => s.stats.treasure >= 1 },
  { id: 'junk20', name: 'Trash collector', text: 'Fish up 20 pieces of junk.', title: 'Trash Collector', test: (s) => s.stats.junk >= 20 },
  { id: 'quests', name: 'Friend of the lake', text: 'Finish every fisherman\'s quests.', title: 'Friend of the Lake', skin: 'ember', test: (s) => quests.filter((q) => q.type !== 'invite').every((q) => s.quests[q.id]?.claimed) }, // the invite quest needs other players, so it is not required
  { id: 'lvl15', name: 'Level 15', text: 'Reach level 15.', title: 'Deckhand', test: level(15) },
  { id: 'lvl50', name: 'Level 50', text: 'Reach level 50.', title: 'Veteran Angler', test: level(50) },
  { id: 'lvl150', name: 'Level 150', text: 'Reach level 150.', title: 'Shaky Master', test: level(150) },
  { id: 'lvl300', name: 'Level 300', text: 'Reach level 300.', title: 'Lake Legend', test: level(300) },
];

// Cosmetic rod looks. Each one changes the colours and adds a little particle trail at the rod tip.
export interface Skin { id: string; name: string; shaft: number; tip: number; particles: number[]; kind: string; prize?: string }
export const skins: Skin[] = [
  { id: 'ember', name: 'Ember', shaft: 0xc8553d, tip: 0xf2b84b, particles: [0xf2b84b, 0xe9806a, 0xc8553d], kind: 'rise' },
  { id: 'frost', name: 'Frost', shaft: 0x9cc0d6, tip: 0xffffff, particles: [0xffffff, 0xcdeffc], kind: 'fall' },
  { id: 'gold', name: 'Gold', shaft: 0xc9a23a, tip: 0xfff0b8, particles: [0xf2b84b, 0xfff0b8], kind: 'rise' },
  { id: 'aurora', name: 'Aurora', shaft: 0x2f6a5a, tip: 0x9bf0d4, particles: [0x6fd6b2, 0xb9a8f0, 0x9bf0d4], kind: 'rise' },
  { id: 'storm', name: 'Storm', shaft: 0x56607a, tip: 0xf2e06a, particles: [0xf2e06a, 0xffffff], kind: 'spark' },
  { id: 'shadow', name: 'Shadow', shaft: 0x2a2540, tip: 0x7a6aa0, particles: [0x7a6aa0, 0x3a3158], kind: 'fall' },
  { id: 'prism', name: 'Prism', shaft: 0xa56fd0, tip: 0xffffff, particles: [0xe9806a, 0xf2e06a, 0x6fd6b2, 0x4f9fd0, 0xa56fd0], kind: 'spark' },
  { id: 'cosmic', name: 'Cosmic', shaft: 0x1b1f3a, tip: 0xede9e0, particles: [0xede9e0, 0x9fe4ff, 0xe6c8ff], kind: 'star' },
  // prizes for the top 3 of the weekly tournament
  { id: 'champion', name: 'Champion', shaft: 0xe5a52c, tip: 0xfff0b8, particles: [0xf2b84b, 0xfff0b8, 0xffffff], kind: 'star', prize: 'Weekly tournament, 1st place' },
  { id: 'runnerup', name: 'Runner-up', shaft: 0xb8c2cc, tip: 0xffffff, particles: [0xffffff, 0xcdd6de], kind: 'spark', prize: 'Weekly tournament, 2nd place' },
  // from the Christmas Advent calendar
  { id: 'frostedwood', name: 'Frosted Wood', shaft: 0x8a7a6a, tip: 0xe8f6ff, particles: [0xffffff, 0xcdeffc], kind: 'fall', prize: 'Advent calendar, door 3' },
  { id: 'candystripe', name: 'Candy Stripe', shaft: 0xd8303a, tip: 0xffffff, particles: [0xffffff, 0xd8303a], kind: 'rise', prize: 'Advent calendar, door 8' },
  { id: 'gingerbread', name: 'Gingerbread', shaft: 0xb06a32, tip: 0xfff0d8, particles: [0xfff0d8, 0xc8303a, 0x4a9a5a], kind: 'spark', prize: 'Advent calendar, door 13' },
  { id: 'third', name: 'Bronze', shaft: 0xb87333, tip: 0xf3c08a, particles: [0xf3c08a, 0xd9985a], kind: 'rise', prize: 'Weekly tournament, 3rd place' },
];

export const skinById: Dict<Skin> = Object.fromEntries(skins.map((s) => [s.id, s]));
