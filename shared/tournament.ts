import { TOURNAMENT_TITLES, TOURNAMENT_SKINS } from './titles.ts';
import type { Config } from './config.ts';

// The weekly tournament runs Monday 00:00 UTC to the next Monday 00:00 UTC.
const DAY = 86400000;
const WEEK = 7 * DAY;
const MONDAY_OFFSET = 4 * DAY; // 1 January 1970 was a Thursday, so the first Monday is day 4

export const weekIdOf = (ts: number) => Math.floor((ts - MONDAY_OFFSET) / WEEK);
export const weekStartOf = (id: number) => id * WEEK + MONDAY_OFFSET;
export const weekEndOf = (id: number) => weekStartOf(id + 1);

// Highest score first; if two players tie, the one who set the score first ranks higher.
export function rankScores<T extends { score: number; ts: number }>(rows: T[]): (T & { rank: number })[] {
  return [...rows].sort((a, b) => b.score - a.score || a.ts - b.ts).map((r, i) => ({ ...r, rank: i + 1 }));
}

export function rewardFor(rank: number, cfg: Pick<Config, 'tournamentRewardTop' | 'tournamentRewardEntry'>) {
  if (rank >= 1 && rank <= 3) {
    return { ...cfg.tournamentRewardTop[rank - 1], title: TOURNAMENT_TITLES[rank - 1], skin: TOURNAMENT_SKINS[rank - 1], rank };
  }
  return { ...cfg.tournamentRewardEntry, rank };
}
