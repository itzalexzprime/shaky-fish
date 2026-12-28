import { achievements } from '../src/data/achievements.js';
import { quests } from '../src/data/quests.js';
import { ADVENT_TITLES } from './advent.js';
import { NEWYEAR } from './newyear.js';

export const BOSS_TITLES = { fighter: 'Titan Fighter', breaker: 'Titan Breaker', slayer: 'Titan Slayer' };
export const TOURNAMENT_TITLES = ['Weekly Champion', 'Weekly Silver', 'Weekly Bronze'];
export const TOURNAMENT_SKINS = ['champion', 'runnerup', 'third'];

// Every title a player can legitimately have. The server rejects profiles that show anything else.
export const KNOWN_TITLES = new Set([
  ...achievements.map((a) => a.title),
  ...quests.map((q) => q.reward.title).filter(Boolean),
  ...Object.values(BOSS_TITLES),
  ...TOURNAMENT_TITLES,
  ...ADVENT_TITLES,
  NEWYEAR.gift.title,
]);
