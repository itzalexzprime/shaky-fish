import { MASTERY } from '../data/mastery.ts';

// Streak bonuses. Pure, so rod stats can use them without touching the save.
export function streakBonus(n: number) {
  const S = MASTERY.streak;
  return { luckMul: 1 + Math.min(n * S.luckPerPoint, S.luckMax), xpMul: 1 + Math.min(n * S.xpPerPoint, S.xpMax) };
}

// How many times more likely Flamy is. Flamy is "1 in 60" in mutations.ts; the streak lowers that to 1 in 15 by streak 100.
export function flamyBoost(n: number) {
  const S = MASTERY.streak;
  if (n < S.flamyFrom) return 0;
  const t = Math.min(1, (n - S.flamyFrom) / (100 - S.flamyFrom));
  return S.flamyAt20 / (S.flamyAt20 + (S.flamyAt100 - S.flamyAt20) * t);
}
