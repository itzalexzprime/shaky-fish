// One enchant per rod. Effects are plain data merged into the rod (see systems/magic.ts).
//   cost: { relicId: n } plus money (D). Joke enchants cost only money.
//   effect fields: luckMul, control, haste (added), mutBoost {mutationId: x}, dayLuck, nightLuck, gust, grip, exoticDeep
import type { Counts, Dict } from '../../shared/types.ts';

export const enchantGroups = [
  { id: 'normal', label: 'Normal' },
  { id: 'space', label: 'Space' },
  { id: 'celestial', label: 'Celestial' },
  { id: 'event', label: 'Event' },
  { id: 'joke', label: 'Joke' },
];

export interface EnchantEffect { luckMul?: number; control?: number; haste?: number; mutBoost?: Counts; dayLuck?: number; nightLuck?: number; gust?: number; grip?: boolean; exoticDeep?: number }
export interface Enchant { id: string; group: string; name: string; text: string; cost: Counts; money: number; effect: EnchantEffect }
export const enchants: Enchant[] = [
  // Normal
  { id: 'lucky', group: 'normal', name: 'Lucky', text: '+25% Luck', cost: { pebble: 3 }, money: 5000000, effect: { luckMul: 1.25 } },
  { id: 'steady', group: 'normal', name: 'Steady', text: '+25 Control', cost: { pebble: 3 }, money: 5000000, effect: { control: 25 } },
  { id: 'swift', group: 'normal', name: 'Swift', text: '+25 Haste', cost: { pebble: 3 }, money: 5000000, effect: { haste: 25 } },
  { id: 'greedytouch', group: 'normal', name: 'Greedy Touch', text: 'Greedy mutation 3x more likely', cost: { pebble: 4 }, money: 8000000, effect: { mutBoost: { greedy: 3 } } },
  { id: 'toughline', group: 'normal', name: 'Tough Line', text: 'The reel progress drains 50% slower', cost: { pebble: 5 }, money: 10000000, effect: { grip: true } },
  { id: 'sunny', group: 'normal', name: 'Sunny', text: '+30% Luck by day', cost: { pebble: 3 }, money: 5000000, effect: { dayLuck: 1.3 } },
  // Space
  { id: 'starlit', group: 'space', name: 'Starlit', text: '+50% Luck at night', cost: { stardust: 3 }, money: 30000000, effect: { nightLuck: 1.5 } },
  { id: 'cosmictouch', group: 'space', name: 'Cosmic Touch', text: 'Cosmic mutation 4x more likely', cost: { stardust: 4 }, money: 50000000, effect: { mutBoost: { cosmic: 4 } } },
  { id: 'weightless', group: 'space', name: 'Weightless', text: 'The white bar is bigger for the first 3 seconds', cost: { stardust: 3 }, money: 30000000, effect: { gust: 3 } },
  { id: 'comet', group: 'space', name: 'Comet', text: '+50 Haste and +10% Luck', cost: { stardust: 4 }, money: 40000000, effect: { haste: 50, luckMul: 1.1 } },
  // Celestial
  { id: 'celestialluck', group: 'celestial', name: 'Celestial Luck', text: 'Double Luck', cost: { halo: 3 }, money: 300000000, effect: { luckMul: 2 } },
  { id: 'divine', group: 'celestial', name: 'Divine', text: 'Golden, Prismatic and Shocked mutations more likely', cost: { halo: 4 }, money: 400000000, effect: { mutBoost: { golden: 4, prismatic: 4, shocked: 3 } } },
  { id: 'seasage', group: 'celestial', name: 'Sea Sage', text: 'Exotic fish 2x more likely in the Abyss and the Depths', cost: { halo: 3 }, money: 300000000, effect: { exoticDeep: 2 } },
  // Event
  { id: 'bloodpact', group: 'event', name: 'Blood Pact', text: 'Cursed mutation much more likely, -10% Luck', cost: { bloodshard: 3 }, money: 100000000, effect: { mutBoost: { cursed: 30 }, luckMul: 0.9 } },
  { id: 'starfall', group: 'event', name: 'Starfall', text: '+30% Luck at night, Shaky mutation 3x', cost: { meteorfrag: 3 }, money: 100000000, effect: { nightLuck: 1.3, mutBoost: { shaky: 3 } } },
  // Joke: no relics, just money
  { id: 'soggy', group: 'joke', name: 'Soggy', text: '-30% Luck. Unlucky mutation 6x more likely. Squelch.', cost: {}, money: 1000000, effect: { luckMul: 0.7, mutBoost: { unlucky: 6 } } },
  { id: 'slippery', group: 'joke', name: 'Slippery', text: '+60% Luck, but -30 Control', cost: {}, money: 1000000, effect: { luckMul: 1.6, control: -30 } },
  { id: 'gambler', group: 'joke', name: 'Gambler', text: 'Golden and Unlucky both 6x more likely', cost: {}, money: 2000000, effect: { mutBoost: { golden: 6, unlucky: 6 } } },
  { id: 'chaos', group: 'joke', name: 'Chaos', text: 'Small and Greedy both 8x more likely', cost: {}, money: 2000000, effect: { mutBoost: { small: 8, greedy: 8 } } },
];
export const enchantById: Dict<Enchant> = Object.fromEntries(enchants.map((e) => [e.id, e]));
