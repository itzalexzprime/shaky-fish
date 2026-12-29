// A 7-day login streak. Day 8 starts the cycle again. Every day has a small chance of a mutation surprise.
import type { Counts } from '../../shared/types.ts';

export interface DailyReward { day: number; money: number; bait: Counts; mutation?: boolean }
export const dailyRewards: DailyReward[] = [
  { day: 1, money: 100, bait: { worm: 2 } },
  { day: 2, money: 250, bait: { shiny: 1 } },
  { day: 3, money: 500, bait: { worm: 3 } },
  { day: 4, money: 1000, bait: { shiny: 2 } },
  { day: 5, money: 2000, bait: { golden: 1 } },
  { day: 6, money: 4000, bait: { shiny: 3 } },
  { day: 7, money: 8000, bait: { golden: 2 }, mutation: true },
];

export const MUTATION_SURPRISE_CHANCE = 0.08; // on days that do not already include one
