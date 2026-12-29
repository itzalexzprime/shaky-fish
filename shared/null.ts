import type { Rng } from './types.ts';

// The NULL biome. Every number about it lives here; the game and the Worker both read this file.
// A rare place that opens by itself (the server rolls the dice) and is shared by every player.
const MIN = 60000;

export const NULLB = {
  id: 'nullbiome',
  name: 'The NULL',
  location: 'null', // the location id; mutations.js (NULL) and the Null Rod buff rely on this exact name
  chancePerMinute: 1 / 10000, // rolled once per minute that passes while no run is live
  minMinutes: 40,
  maxMinutes: 90,
  maxAdminMinutes: 180, // the panel can start a longer test run
  warnMs: 5 * MIN, // "closing soon" starts this long before the end
  maxCatchUpMinutes: 24 * 60, // a server nobody polled for days rolls at most one day back
  graceMs: 10 * MIN, // a finished run stays visible this long so games see "active: false"
  dPerN: 1000, // 1 N$ for every 1,000 D of a fish's price (mutations count)
  startText: 'The NULL biome has opened! Open the map to enter. It will not stay long.',
  closeText: 'The NULL biome has closed.',
};

// Rolls one die per whole minute in (from, to]. Returns the start time (a whole minute) of the first hit, or null.
export function rollNullStart({ from, to, rng = Math.random, chance = NULLB.chancePerMinute }: { from: number; to: number; rng?: Rng; chance?: number }): number | null {
  const first = Math.floor(from / MIN) + 1;
  const last = Math.floor(to / MIN);
  const n = Math.min(last - first + 1, NULLB.maxCatchUpMinutes);
  if (n <= 0) return null;
  for (let i = 0; i < n; i++) if (rng() < chance) return (first + i) * MIN;
  return null;
}

// A length in whole minutes, 40 to 90.
export const rollNullMinutes = (rng: Rng = Math.random) => NULLB.minMinutes + Math.floor(rng() * (NULLB.maxMinutes - NULLB.minMinutes + 1));

// Minutes asked for by the panel: a whole number inside the limit, or null.
export const cleanNullMinutes = (m: unknown): number | null => (Number.isInteger(m) && (m as number) >= 1 && (m as number) <= NULLB.maxAdminMinutes ? m as number : null);

// What a NULL fish pays in N$. The fish's own price already holds its mutations.
export const nullValue = (item: { price?: number } | null | undefined) => Math.max(1, Math.round((item?.price ?? 0) / NULLB.dPerN));

// In the last few minutes of a live run?
export const closingSoon = (run: { active: boolean; endTime: number } | null | undefined, now: number) => !!run && run.active && now < run.endTime && run.endTime - now <= NULLB.warnMs;
