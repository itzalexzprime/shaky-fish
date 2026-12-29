// oneIn = "1 in N" for the first slot. order = position in the fish name (low = first).
// onlyTiers limits a mutation to some fish tiers.
import type { Mutation } from '../../shared/types.ts';

export const mutations: Mutation[] = [
  { id: 'golden', name: 'Golden', kind: 'good', mult: 8, oneIn: 50, order: 1 },
  { id: 'greedy', name: 'Greedy', kind: 'good', mult: 5, oneIn: 30, order: 2 },
  { id: 'shaky', name: 'Shaky', kind: 'good', mult: 6, oneIn: 40, order: 3 },
  { id: 'electric', name: 'Electric', kind: 'good', mult: 10, oneIn: 150, order: 4 },
  { id: 'ghost', name: 'Ghost', kind: 'good', mult: 12, oneIn: 250, order: 5 },
  { id: 'prismatic', name: 'Prismatic', kind: 'good', mult: 20, oneIn: 800, order: 6 },
  { id: 'cosmic', name: 'Cosmic', kind: 'good', mult: 50, oneIn: 400, order: 7, onlyTiers: [5, 6] },
  // v4: Shocked comes from Olymp water (the Zeus Rod pushes it hard); Cursed only appears with a boost (the Hades Hook at night, the Blood Moon event).
  { id: 'shocked', name: 'Shocked', kind: 'good', mult: 7.5, oneIn: 60, order: 4.5, onlyLocations: ['olymp', 'forge', 'helios', 'underworld', 'palace'] },
  { id: 'cursed', name: 'Cursed', kind: 'good', mult: 25, oneIn: 1000, order: 6.5, needsBoost: true },
  // Xmas part 2: Flamy comes only from a long streak with a mastered rod. NULL is dormant until the NULL biome ships (it needs a boost and a location called 'null').
  { id: 'flamy', name: 'Flamy', kind: 'good', mult: 7.7, oneIn: 60, order: 6.7, needsBoost: true },
  { id: 'null', name: 'NULL', kind: 'good', mult: 20, oneIn: 100, order: 7.5, needsBoost: true, onlyLocations: ['null'] },
  { id: 'unlucky', name: 'Unlucky', kind: 'bad', div: 2, oneIn: 20, order: 8 },
  { id: 'small', name: 'Small', kind: 'bad', div: 4, oneIn: 50, order: 9 },
  { id: 'agonoic', name: 'Agonoic', kind: 'bad', div: 3838384838, oneIn: 10000000, order: 10 },
];
