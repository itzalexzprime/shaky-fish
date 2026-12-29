// Bait is used up one per cast while it is selected. lure/luck add to your rod for that cast.
import type { Dict } from '../../shared/types.ts';

export interface Bait { id: string; name: string; lure: number; luck: number; desc: string; shop?: string; price?: number; nullPrice?: number; pack?: number }
export const baits: Bait[] = [
  { id: 'worm', name: 'Worm', lure: 20, luck: 0, desc: 'Wiggly. Bites come sooner.' },
  { id: 'shiny', name: 'Shiny Lure', lure: 0, luck: 40, desc: 'Fish like shiny things. So do you.' },
  { id: 'golden', name: 'Golden Bait', lure: 10, luck: 120, desc: 'Very fancy. Very rare. Very worth it.' },
  // Santa's baits: sold in Frozen Spikes only while the Christmas Event runs, in packs. What you buy stays yours.
  { id: 'candycanebait', name: 'Candy Cane Bait', lure: 35, luck: 60, desc: 'Minty. Bites come quickly.', shop: 'christmas', price: 1500, pack: 5 },
  { id: 'gingercrumb', name: 'Gingerbread Crumb', lure: 10, luck: 200, desc: 'Smells of Christmas. Rare fish agree.', shop: 'christmas', price: 12000, pack: 5 },
  { id: 'auroraworm', name: 'Aurora Glowworm', lure: 25, luck: 350, desc: 'It glows. Legends come to look.', shop: 'christmas', price: 80000, pack: 5 },
  // The NULL Trader's baits: sold for N$ in the NULL biome only, in packs of ten. What you buy stays yours.
  { id: 'nullworm', name: 'Null Worm', lure: 40, luck: 600, desc: 'Not there, and yet it wiggles.', shop: 'null', nullPrice: 100, pack: 10 },
  { id: 'glitchlure', name: 'Glitch Lure', lure: 60, luck: 1400, desc: 'Flickers. Fish cannot look away.', shop: 'null', nullPrice: 300, pack: 10 },
  { id: 'voidpearl', name: 'Void Pearl', lure: 80, luck: 3000, desc: 'A hole shaped like a pearl. Mythic fish come for it.', shop: 'null', nullPrice: 800, pack: 10 },
];

export const baitById: Dict<Bait> = Object.fromEntries(baits.map((b) => [b.id, b]));
