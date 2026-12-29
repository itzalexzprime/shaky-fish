// The chest every ten levels. Money follows what a player earns in about two minutes at that level.
import type { Counts } from '../../shared/types.ts';

export const CHEST: { every: number; money: [number, number][]; bait: [number, Counts][]; relics: [string, number][]; enchantChance: number } = {
  every: 10,
  money: [[10, 500], [50, 9000], [100, 14000], [200, 20000], [300, 150000], [600, 2500000], [1000, 15000000]],
  bait: [[10, { worm: 3, shiny: 2 }], [50, { worm: 3, shiny: 3, golden: 1 }], [200, { shiny: 5, golden: 3 }], [500, { golden: 8 }]], // from this level on
  relics: [['pebble', 55], ['stardust', 30], ['halo', 5], ['bloodshard', 5], ['meteorfrag', 5]], // id and weight
  enchantChance: 0.04,
};
