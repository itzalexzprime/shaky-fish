import { locationById } from '../data/locations.js';

// Crafting materials that drop from catches in deep water.
//   Abyss Pearl: any catch in the Abyss or the Depths (more often for Mythic and Exotic fish)
//   Kraken Ink: Mythic and Exotic catches in the Depths, and always from a Colossal catch there
// Returns { materialId: count } (possibly empty). rng is injectable so tests can pin the result.
export function rollMaterialDrops({ location, tier, size }, rng = Math.random) {
  const loc = locationById(location);
  const out = {};
  if (!loc.deep) return out;
  if (rng() < (tier >= 5 ? 0.35 : 0.15)) out.abyssPearl = tier >= 6 ? 2 : 1;
  if (location === 'depths') {
    if (size === 'colossal') out.krakenInk = 1;
    else if (tier >= 5 && rng() < 0.3) out.krakenInk = 1;
  }
  return out;
}
