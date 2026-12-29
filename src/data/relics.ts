// Relics are rare finds that Owl's Land turns into enchants. Four groups: Normal, Space, Celestial and Event.
//   dropChance: per catch (before the rod and event adjustments in systems/magic.ts)
import type { Dict } from '../../shared/types.ts';

export const relicGroups = [
  { id: 'normal', label: 'Normal' },
  { id: 'space', label: 'Space' },
  { id: 'celestial', label: 'Celestial' },
  { id: 'event', label: 'Event' },
  { id: 'null', label: 'NULL' },
];

export interface Relic { id: string; group: string; name: string; text: string; chance: number; night?: boolean; minTier?: number; event?: string; shop?: string; nullPrice?: number }
export const relics: Relic[] = [
  { id: 'pebble', group: 'normal', name: 'Lucky Pebble', text: 'A smooth stone that was in the right place. Any catch can drop one.', chance: 0.02 },
  { id: 'stardust', group: 'space', name: 'Stardust', text: 'Falls to the lake at night. Night catches can drop it, and meteors bring a lot.', chance: 0.012, night: true },
  { id: 'halo', group: 'celestial', name: 'Halo Shard', text: 'A chip of something holy. Only Mythic and Exotic fish carry them.', chance: 0.03, minTier: 5 },
  { id: 'bloodshard', group: 'event', name: 'Blood Shard', text: 'Cold and red. Drops during a Blood Moon.', chance: 0.12, event: 'bloodmoon' },
  // Sold only by the NULL Trader for N$. It never drops (chance 0). A quest in the next update will ask for it.
  { id: 'nullrelic', group: 'null', name: 'NULL Relic', text: 'Found nowhere else. It is not really there. A later quest will ask for it.', chance: 0, shop: 'null', nullPrice: 25000 },
  { id: 'meteorfrag', group: 'event', name: 'Meteor Fragment', text: 'Still warm. Drops during a Meteor Shower.', chance: 0.12, event: 'meteor' },
];
export const relicById: Dict<Relic> = Object.fromEntries(relics.map((r) => [r.id, r]));
