// Reserved for a later version. Titan Scales come from the Sea Titan fight (v3). The recipes below are
// only placeholders so the data has a home; nothing in the game crafts them yet.
export const materials = [
  { id: 'titanScale', name: 'Titan Scale', text: 'A scale from the Sea Titan. It hums when you hold it.' },
  { id: 'orcaTooth', name: 'Orca Tooth', text: 'Dropped by a global Orca, once the server confirms your catch.' },
  { id: 'megalodonTooth', name: 'Megalodon Tooth', text: 'Dropped by a global Megalodon, once the server confirms your catch.' },
  { id: 'narwhalTusk', name: 'Narwhal Tusk', text: 'Dropped by a global Narwhal, once the server confirms your catch.' },
  { id: 'abyssPearl', name: 'Abyss Pearl', text: 'A black pearl from the dark. Found by catching fish in the Abyss and the Depths.' },
  { id: 'krakenInk', name: 'Kraken Ink', text: 'Thick, cold ink. Found on big catches in the Depths.' },
];

export const recipes = [
  { id: 'titanspine', name: "Titan's Spine", needs: { titanScale: 25 }, comingSoon: true, text: 'A rod made from the Titan. Not craftable yet.' },
];
