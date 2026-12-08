// Relics are rare finds that Owl's Land turns into enchants. Four groups: Normal, Space, Celestial and Event.
//   dropChance: per catch (before the rod and event adjustments in systems/magic.js)
export const relicGroups = [
  { id: 'normal', label: 'Normal' },
  { id: 'space', label: 'Space' },
  { id: 'celestial', label: 'Celestial' },
  { id: 'event', label: 'Event' },
];

export const relics = [
  { id: 'pebble', group: 'normal', name: 'Lucky Pebble', text: 'A smooth stone that was in the right place. Any catch can drop one.', chance: 0.02 },
  { id: 'stardust', group: 'space', name: 'Stardust', text: 'Falls to the lake at night. Night catches can drop it, and meteors bring a lot.', chance: 0.012, night: true },
  { id: 'halo', group: 'celestial', name: 'Halo Shard', text: 'A chip of something holy. Only Mythic and Exotic fish carry them.', chance: 0.03, minTier: 5 },
  { id: 'bloodshard', group: 'event', name: 'Blood Shard', text: 'Cold and red. Drops during a Blood Moon.', chance: 0.12, event: 'bloodmoon' },
  { id: 'meteorfrag', group: 'event', name: 'Meteor Fragment', text: 'Still warm. Drops during a Meteor Shower.', chance: 0.12, event: 'meteor' },
];
export const relicById = Object.fromEntries(relics.map((r) => [r.id, r]));
