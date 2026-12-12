// Bait is used up one per cast while it is selected. lure/luck add to your rod for that cast.
export const baits = [
  { id: 'worm', name: 'Worm', lure: 20, luck: 0, desc: 'Wiggly. Bites come sooner.' },
  { id: 'shiny', name: 'Shiny Lure', lure: 0, luck: 40, desc: 'Fish like shiny things. So do you.' },
  { id: 'golden', name: 'Golden Bait', lure: 10, luck: 120, desc: 'Very fancy. Very rare. Very worth it.' },
  // Santa's baits: sold in Frozen Spikes only while the Christmas Event runs, in packs. What you buy stays yours.
  { id: 'candycanebait', name: 'Candy Cane Bait', lure: 35, luck: 60, desc: 'Minty. Bites come quickly.', shop: 'christmas', price: 1500, pack: 5 },
  { id: 'gingercrumb', name: 'Gingerbread Crumb', lure: 10, luck: 200, desc: 'Smells of Christmas. Rare fish agree.', shop: 'christmas', price: 12000, pack: 5 },
  { id: 'auroraworm', name: 'Aurora Glowworm', lure: 25, luck: 350, desc: 'It glows. Legends come to look.', shop: 'christmas', price: 80000, pack: 5 },
];

export const baitById = Object.fromEntries(baits.map((b) => [b.id, b]));
