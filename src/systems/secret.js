import { fish } from '../data/fish.js';

// The Secret rarity: Sasha and Masha. About 1 in 5,000,000 casts, anywhere, any rod.
export const SECRET_ODDS = 5000000;
export const SECRET_FISH = fish.filter((f) => f.secret);

export function rollSecret(rng = Math.random, odds = SECRET_ODDS) {
  if (rng() >= 1 / odds) return null;
  return SECRET_FISH[Math.floor(rng() * SECRET_FISH.length)] ?? null;
}
