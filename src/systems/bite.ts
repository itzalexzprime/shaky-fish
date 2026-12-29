import { balance } from '../data/balance.ts';
import { fx } from './adminState.ts';
import type { Rng, Rod } from '../../shared/types.ts';
import type { Bait } from '../data/bait.ts';

// How long the line sits in the water before something bites, in seconds.
// A whole cast takes about 1.9 s more than this (the throw and the "!" pause), so with the numbers in
// balance.bite the time from pressing Cast to the first minigame lands between about 4 and 7 seconds.

export function biteWait(rod: Rod, bait: Bait | null = null, rng: Rng = Math.random) {
  if (rod.effects?.instantBite) return 0.15;
  const b = balance.bite;
  const lure = rod.lure + (bait?.lure ?? 0) + fx().lureAdd;
  let wait = (b.minWait + rng() * (b.maxWait - b.minWait)) * Math.max(b.minWaitFactor, 1 - lure * b.lureReductionPerPoint);
  if (rod.effects?.fastBites) wait *= balance.rodPassives.fasterBitesFactor;
  return Math.max(b.floor, wait);
}
