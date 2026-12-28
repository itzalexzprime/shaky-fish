import { locationById } from '../data/locations.js';
import { mutations } from '../data/mutations.js';
import { fx } from './adminState.js';
import { streakBonus, flamyBoost } from './streak.js';
import { boostActive } from './nyclock.js';
import { NEWYEAR } from '../../shared/newyear.js';

// What a rod really does right now, given the time of day, the weather and where you are.
// Effects on a rod are plain data (see src/data/rods.js); this turns them into numbers.
//   dayLuck: Luck multiplier during the day (a night-only multiplier is dayLuck < 1 on a rod that wants night)
//   rainbowLuck: Luck multiplier in Rainbow weather
//   mutBoost / nightBoost: mutation chance multipliers (nightBoost only at night)
//   seaKing: Rare+ fish weight multiplier in "water" locations (Olymp)
export function rodContext(rod, c, location) {
  const e = rod.effects ?? {};
  let luck = rod.luck;
  if (e.dayLuck && !c.night) luck *= e.dayLuck;
  if (e.nightLuck && c.night) luck *= e.nightLuck;
  if (e.rainbowLuck && c.weather === 'rainbow') luck *= e.rainbowLuck;
  if (e.locLuck?.[location]) luck *= e.locLuck[location];
  if (e.seasonLuck?.[c.season]) luck *= e.seasonLuck[c.season];
  if (e.snowLuck && c.weather === 'snow') luck *= e.snowLuck;
  if (e.luckBonus) luck *= e.luckBonus;
  const streak = e.mastered ? e.streak ?? 0 : 0; // a streak only helps a mastered rod (see systems/mastery.js)
  if (streak) luck *= streakBonus(streak).luckMul;
  const boosts = { ...(e.mutBoost ?? {}), ...(c.night ? e.nightBoost ?? {} : {}) };
  if (flamyBoost(streak)) boosts.flamy = flamyBoost(streak);
  if (c.event?.id === 'bloodmoon') boosts.cursed = (boosts.cursed ?? 0) + 12; // the Blood Moon brings out Cursed fish
  // admin events (see shared/events.js)
  const ev = fx();
  if (e.nightMutAll && c.night) for (const m of mutations) if (!m.needsBoost) boosts[m.id] = (boosts[m.id] ?? 1) * (m.kind === 'good' ? e.nightMutAll : 1);
  luck += ev.luckAdd;
  if (boostActive()) luck *= NEWYEAR.luckMult; // New Year: applied last
  for (const [id, n] of Object.entries(ev.mutMult)) boosts[id] = (boosts[id] ?? 1) * n;
  if (ev.goodMutMult !== 1) for (const m of mutations) if (m.kind === 'good' && !m.needsBoost) boosts[m.id] = (boosts[m.id] ?? 1) * ev.goodMutMult;
  const rareBoost = e.seaKing && locationById(location).water ? e.seaKing : 1;
  const exoticBoost = e.exoticDeep && locationById(location).deep ? e.exoticDeep : 1;
  return { luck: Math.round(luck), boosts, rareBoost, exoticBoost, fixed: ev.mutSet };
}
