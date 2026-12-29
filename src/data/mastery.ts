// Rod mastery: every number a designer might tune lives here (spec: docs/superpowers/specs/2026-12-17-mastery-design.md).
// Quest templates are added below the constants.
import type { Buff, MasteryQuest, Rod } from '../../shared/types.ts';
export const MASTERY = {
  // Streak: consecutive catches with the same MASTERED rod (no mastery, no streak). An escape or a rod switch resets it.
  streak: {
    luckPerPoint: 0.005, luckMax: 0.5, // luck x(1 + 0.005 per point), at most +50%
    xpPerPoint: 0.01, xpMax: 1, // XP x(1 + 0.01 per point), at most +100%
    flamyFrom: 20, flamyAt20: 60, flamyAt100: 15, // Flamy is "1 in N": 60 at streak 20, 15 at streak 100
  },
  hasteCap: 80, // reel-fill haste that counts, normally
  // Measured with the reel maths: at 90 a catch with the fish always in the bar takes 0.5 s (1.0 s at 80), which makes the reel
  // meaningless, so a mastered rod keeps the normal cap. Raise this number to let mastered rods go further.
  hasteCapMastered: 80,
  hasteBuffMaxBase: 60, // rods with this much haste or more never roll the haste buff (it would be wasted)
  // One buff per mastery. Weights are relative.
  buffWeights: { luck: 26, haste: 22, mutation: 18, passives: 17, size: 16, null: 1 },
  // Allowed ranges. integrity.ts checks saves against these, so a buff outside them is a hand edit.
  ranges: {
    luckMul: [1.3, 1.8], hastePoints: [40, 98], mutationBoost: [3, 8], sizeK: [1.3, 2.0],
    nullLuckMul: 1.9, nullHaste: 120,
  },
  buffKinds: ['luck', 'haste', 'mutation', 'passives', 'size', 'null'],
  // The mutations a "boosted mutation" buff can pick (good ones that need no special boost).
  mutationPool: ['golden', 'greedy', 'shaky', 'electric', 'ghost', 'prismatic', 'cosmic'],
  // The rod passives a "two passives" buff can pick. Each is an existing rod effect.
  passivePool: ['fastBites', 'slowDrift', 'grip', 'gust', 'deepFreeze', 'revealHidden', 'bonusFish', 'immuneLightning'],
  swapStartProgress: 0.3, // Null Rod swap: reel progress after the swap is at most this
  swapGrace: 0.7, // seconds of calm after a swap
  // 3 quests per rod, 4 for the high-level ones.
  questCount: (rod: Rod) => (rod.level >= 250 ? 4 : 3),
};

// ---------------- quest templates ----------------
// A quest is stored as { type, n, tier?, progress, seen? }. The template with the same id says what counts.
//   target(rod) -> { n, tier? }: how big the quest is for that rod. These numbers are first guesses, aimed at roughly
//   2 to 4 hours of play per rod; tune them with tools/sim.
//   counts(ctx, quest) -> boolean: does one catch move this quest? ctx = { tier, mutated, size, night, weather, fishId }
//   distinct: counts different fish species, kept in quest.seen
//   (There is no streak quest: streaks only start once a rod is mastered.)
import { balance } from './balance.ts';
import { mutations } from './mutations.ts';

/** One catch, as a quest sees it. */
export interface QuestCatch { tier: number; mutated?: boolean; size?: string | null; night?: boolean; weather: string; fishId?: string }
export interface QuestTemplate { id: string; target: (rod: Rod) => { n: number; tier?: number }; counts: (c: QuestCatch, q: MasteryQuest) => boolean; distinct?: boolean }

const minTier = (rod: Rod) => (rod.level < 30 ? 1 : rod.level < 100 ? 2 : rod.level < 250 ? 3 : 4);
const BAD_WEATHER = ['storm', 'fog', 'snow', 'rain'];

export const QUEST_TEMPLATES: QuestTemplate[] = [
  { id: 'rare', target: (rod) => ({ n: [0, 300, 160, 90, 45][minTier(rod)], tier: minTier(rod) }), counts: (c, q) => c.tier >= (q.tier as number) }, // a 'rare' quest is always stored with the tier its target gave
  { id: 'mutated', target: (rod) => ({ n: Math.min(60, 25 + Math.floor(rod.level / 20)) }), counts: (c) => !!c.mutated },
  { id: 'giant', target: (rod) => ({ n: Math.min(45, 30 + Math.floor(rod.level / 40)) }), counts: (c) => c.size === 'giant' || c.size === 'colossal' },
  { id: 'night', target: () => ({ n: 150 }), counts: (c) => !!c.night },
  { id: 'weather', target: () => ({ n: 150 }), counts: (c) => BAD_WEATHER.includes(c.weather) },
  { id: 'species', target: (rod) => ({ n: Math.min(30, 10 + Math.floor(rod.level / 30)) }), distinct: true, counts: () => true },
];
export const questTemplate: Record<string, QuestTemplate> = Object.fromEntries(QUEST_TEMPLATES.map((t) => [t.id, t]));

// The line a player reads.
export function questText(q: Pick<MasteryQuest, 'type' | 'n' | 'tier'>) {
  switch (q.type) {
    case 'rare': return `Catch ${q.n} ${balance.tiers[q.tier as number]} or better fish`;
    case 'mutated': return `Catch ${q.n} mutated fish`;
    case 'giant': return `Catch ${q.n} Giant or Colossal fish`;
    case 'night': return `Catch ${q.n} fish at night`;
    case 'weather': return `Catch ${q.n} fish in rain, storm, fog or snow`;
    case 'species': return `Catch ${q.n} different kinds of fish`;
    default: return 'A mystery quest';
  }
}

// ---------------- words for buffs ----------------
const PASSIVE_NAMES: Record<string, string> = { fastBites: 'Quick bite', slowDrift: 'Calm water', grip: 'Grip', gust: 'Gust', deepFreeze: 'Deep Freeze', revealHidden: 'Glow', bonusFish: 'Washed up', immuneLightning: 'Conduction' };

export function buffText(b: Buff | null | undefined) {
  switch (b?.kind) {
    case 'luck': return `Luck +${Math.round((b.mul as number - 1) * 100)}%`;
    case 'haste': return `Haste +${b.points}`;
    case 'mutation': return `${mutations.find((m) => m.id === b.mutation)?.name ?? b.mutation} mutation ${b.boost}x more likely`;
    case 'passives': return (b.passives as string[]).map((p) => PASSIVE_NAMES[p] ?? p).join(' and ');
    case 'size': return 'Bigger fish';
    case 'null': return `Null Rod: +${Math.round((MASTERY.ranges.nullLuckMul - 1) * 100)}% luck, +${MASTERY.ranges.nullHaste} haste, swap the fish in the reel`;
    default: return 'No buff';
  }
}
