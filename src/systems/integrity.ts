import { sha256 } from '../../shared/sha256.ts';
import { fishById } from '../data/fish.ts';
import { mutations } from '../data/mutations.ts';
import { rods, rodGate } from '../data/rods.ts';
import { quests } from '../data/quests.ts';
import { priceOf, SWEET_MULT } from './roll.ts';
import { xpForNext, totalXp, maxLevel } from './xp.ts';
import { MASTERY } from '../data/mastery.ts';
import type { Buff, Flags, Ledger, Legit, Save } from '../../shared/types.ts';

// Fair play, level 1. A browser game can never be cheat-proof, so this stops casual edits and protects what is shared:
//  - every save is written with a signature, and a save whose signature does not match is marked "modified"
//  - checks that the numbers in a save are possible (level vs XP, money vs everything ever earned, rods, fish, mutations)
// A modified save is never deleted. It keeps working offline, a backup of the last good save can be restored, and online features stay off.
const SALT = 'shaky-fish|v4.1|save-seal';
export const signText = (text: string) => sha256(`${SALT}|${text.length}|${text}`);

export const defaultFlags = (): Flags => ({ modified: false, reasons: [], at: null });
export const defaultLedger = (): Ledger => ({ earned: 0, xp: 0, trustedUid: 0, slackCaught: 0, baseRods: ['rusty'], nullEarned: 0 });
// Things handed out by the admin panel. They are real, so the checks let them through.
export const defaultLegit = (): Legit => ({ rods: [], uids: [], fish: 0 });

export const MAX_MUTATION_STACK = 3; // the mutation machine adds up to this many whatever the rod
const MUTATION_BY_ID = Object.fromEntries(mutations.map((m) => [m.id, m]));
const rodById = Object.fromEntries(rods.map((r) => [r.id, r]));

// Returns the list of problems with a save (empty means it looks fine). Pure: never changes the save.
export function checkState(s: Save): string[] {
  const out: string[] = [];
  const L = { ...defaultLedger(), ...(s.ledger ?? {}) };
  const legit = { ...defaultLegit(), ...(s.legit ?? {}) };

  // level and XP
  if (!Number.isInteger(s.level) || s.level < 1 || s.level > maxLevel) out.push('level out of range');
  else if (!Number.isFinite(s.xp) || s.xp < 0 || (s.level < maxLevel && s.xp >= xpForNext(s.level))) out.push('XP does not match the level');
  else if (totalXp(s.level, s.xp) > L.xp + 5) out.push('level is higher than the XP earned');

  // money
  if (!Number.isFinite(s.money) || s.money < 0) out.push('money is not a valid number');
  else if (s.money > L.earned + 1) out.push('more money than was ever earned');

  // N$ (the NULL biome's money) follows the same rule as D
  if (!Number.isFinite(s.nullCash) || s.nullCash < 0) out.push('N$ is not a valid number');
  else if (s.nullCash > (L.nullEarned ?? 0) + 1) out.push('more N$ than was ever earned');

  // rods
  const owned = Array.isArray(s.ownedRods) ? s.ownedRods : [];
  const types = Object.keys(s.book ?? {}).length;
  for (const id of owned) {
    const rod = rodById[id];
    if (!rod) { out.push(`unknown rod ${id}`); continue; }
    if (L.baseRods.includes(id) || legit.rods.includes(id)) continue;
    if (rod.shop === 'null') { // sold for N$ at any level, so the only thing to check is that enough N$ was ever earned
      if ((L.nullEarned ?? 0) < (rod.nullPrice as number)) out.push(`rod ${id} was bought without enough N$ earned`);
      continue;
    }
    if (rod.gift || rod.admin) { out.push(`rod ${id} was not given by the server`); continue; }
    if (rod.calendar) { out.push(`rod ${id} was not given by the calendar`); continue; } // only the server hands these out
    const quest = quests.find((q) => q.reward?.rod === id);
    const ok = rod.unlock?.quest ? !!quest && !!s.quests?.[quest.id]?.claimed
      : rod.unlock?.types ? types >= rod.unlock.types
        : rod.friendship ? s.level >= rod.friendship.invitedLevel // the invite records live on the server; here only the lowest level can be checked
          : s.level >= rodGate(rod); // bought or crafted: the level gate must have been reached
    if (!ok) out.push(`rod ${id} is not unlocked`);
  }

  // the two enchants of a New Year wish sit only on the rod that was wished for
  const wish = s.newyear?.wish;
  for (const [id, list] of Object.entries(s.wishEnchants ?? {})) {
    if (wish?.rodId !== id || !owned.includes(id) || JSON.stringify(wish.enchants) !== JSON.stringify(list)) out.push(`wish enchants on ${id} without a wish`);
  }

  // mastery: only owned rods can be mastered, and a buff must be one the game could have rolled
  const R = MASTERY.ranges;
  const within = (v: number | undefined, [lo, hi]: number[]) => Number.isFinite(v) && (v as number) >= lo - 1e-9 && (v as number) <= hi + 1e-9;
  const buffOk = (b: Buff | null | undefined) => {
    if (!b || !MASTERY.buffKinds.includes(b.kind)) return false;
    if (b.kind === 'luck') return within(b.mul, R.luckMul);
    if (b.kind === 'haste') return within(b.points, R.hastePoints);
    if (b.kind === 'size') return within(b.k, R.sizeK);
    if (b.kind === 'mutation') return MASTERY.mutationPool.includes(b.mutation as string) && within(b.boost, R.mutationBoost);
    if (b.kind === 'passives') return Array.isArray(b.passives) && b.passives.length === 2 && new Set(b.passives).size === 2 && b.passives.every((p) => MASTERY.passivePool.includes(p));
    return true; // null: its numbers are fixed by the game
  };
  for (const [id, e] of Object.entries(s.mastery?.rods ?? {})) {
    if (!rodById[id]) { out.push(`mastery on unknown rod ${id}`); continue; }
    if (!owned.includes(id)) { out.push(`mastery on rod ${id} that is not owned`); continue; }
    if (e?.status === 'mastered' && !buffOk(e.buff)) out.push(`impossible mastery buff on ${id}`);
  }

  // fish and mutations
  const slotCap = Math.max(MAX_MUTATION_STACK, ...owned.map((id) => rodById[id]?.slots ?? 1));
  const book = s.book ?? {};
  let sumCaught = 0;
  for (const [id, e] of Object.entries(book)) {
    if (!fishById[id]) continue; // an older version may have had fish that no longer exist
    if (!Number.isInteger(e?.caught) || e.caught < 1) out.push(`bad count for ${id}`);
    else sumCaught += e.caught;
  }
  if (sumCaught > (s.stats?.caught ?? 0) + L.slackCaught + legit.fish) out.push('more fish in the book than were caught');
  if ((s.stats?.maxStack ?? 0) > slotCap) out.push('mutation stack above the rod slots');
  const bag = Array.isArray(s.bag) ? s.bag : [];
  if (bag.length > 20000) out.push('bag is too big');
  for (const item of bag) {
    if (!item || item.kind === 'junk' || item.uid <= L.trustedUid || legit.uids.includes(item.uid)) continue;
    const f = fishById[item.fishId];
    if (!f) { out.push(`unknown fish ${item.fishId} in the bag`); continue; }
    if (item.nullFish && !f.loc.includes('null')) { out.push(`${f.name} cannot be a NULL fish`); continue; }
    const muts = Array.isArray(item.mutations) ? item.mutations : [];
    if (muts.length > slotCap || new Set(muts).size !== muts.length || muts.some((m) => !MUTATION_BY_ID[m])) { out.push(`impossible mutations on ${f.name}`); continue; }
    if (!f.secret && (typeof item.kg !== 'number' || item.kg < f.kg[0] - 0.011 || item.kg > f.kg[1] + 0.011)) { out.push(`impossible weight for ${f.name}`); continue; }
    const sweet = item.sweet && owned.includes('candycanerod') ? SWEET_MULT : 1;
    const expected = Math.round(priceOf(f, muts, item.size ?? null, item.kg) * sweet);
    if (!Number.isFinite(item.price) || Math.abs(item.price - expected) > Math.max(1, expected * 0.02)) out.push(`wrong price on ${f.name}`);
  }
  return [...new Set(out)].slice(0, 12);
}
