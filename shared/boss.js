import { BOSS_TITLES } from './titles.js';

// Who gets named for the final blow. Candidates are the players whose strikes landed in the same
// short window as the last blow. The most total damage wins; an exact tie names everyone tied.
export function resolveFinalCredit(candidates) {
  if (!candidates.length) return [];
  const best = Math.max(...candidates.map((c) => c.total));
  return candidates.filter((c) => c.total === best);
}

// Rewards for everyone who joined. participants: [{player, name, damage}]
export function planRewards(participants, winners, cfg, { escaped = false } = {}) {
  const topDamage = Math.max(0, ...participants.map((p) => p.damage));
  const winnerIds = new Set(winners.map((w) => w.player));
  const out = {};
  for (const p of participants) {
    if (p.damage <= 0) continue;
    const money = cfg.bossRewardMoney + p.damage * cfg.bossRewardMoneyPerDamage;
    if (escaped) {
      out[p.player] = { money: Math.round(money / 2), scales: 1, titles: [], role: 'joined' };
      continue;
    }
    const titles = [BOSS_TITLES.fighter];
    let scales = cfg.bossRewardScales;
    let role = 'joined';
    if (p.damage === topDamage) { titles.push(BOSS_TITLES.breaker); scales += cfg.bossTopDamageScales; role = 'top damage'; }
    if (winnerIds.has(p.player)) { titles.push(BOSS_TITLES.slayer); scales += cfg.bossSlayerScales; role = 'final catch'; }
    out[p.player] = { money, scales, titles, role };
  }
  return out;
}
