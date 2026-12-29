import { balance } from '../data/balance.ts';
import { locationById } from '../data/locations.ts';
import type { Conditions, Counts, Dict } from '../../shared/types.ts';

export interface WeatherBoost { start: number; end: number; mult: number; maxShare: number }
/** What the admin panel or an event pins instead of the clock. */
export interface WorldForce { allowAnyWeather?: boolean; season?: string; weather?: string; night?: boolean; event?: string | null }

// Shared conditions (season, day/night, weather) worked out from the real clock.
// No server: every player computes the same answer from the same fixed start time.

const MIN = 60 * 1000;
const cfg = balance.world;
const HALF = cfg.halfCycleMinutes * MIN;
const CYCLE = HALF * 2;
const SEASON = cfg.seasonMinutes * MIN;
const YEAR = SEASON * 4;
const WEATHER_BLOCK = cfg.weatherMinutes * MIN;
const FADE = cfg.fadeSeconds * 1000;

import { SEASONS, WEATHERS } from './world-names.ts';
import { worldForce } from './adminState.ts';
export { SEASONS, WEATHERS };
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// Seeded random so the same time block always gives the same weather.
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smooth = (x: number) => x * x * (3 - 2 * x);
const positiveMod = (n: number, m: number) => ((n % m) + m) % m;

function seasonAt(ms: number) {
  const t = positiveMod(ms - cfg.epoch, YEAR);
  const index = Math.floor(t / SEASON);
  return { index, name: SEASONS[index], msLeft: SEASON - (t - index * SEASON), year: Math.floor((ms - cfg.epoch) / YEAR) };
}

// An event can make snow more likely for a stretch of time (the Christmas Event). Set by the game; the maths stays pure.
//   boost = { start, end, mult, maxShare }: blocks that START inside [start, end) use the boosted table
let boostNow: () => WeatherBoost | null = () => null;
export const setWeatherBoost = (fn: () => WeatherBoost | null) => { boostNow = fn; };

// The Snow weight times `mult`, but never a bigger share of the whole than `maxShare` (and never less than it was).
export function boostSnow(weights: Counts, boost: Pick<WeatherBoost, 'mult' | 'maxShare'>): Counts {
  if (!weights.snow) return weights;
  const others = Object.entries(weights).reduce((s, [name, w]) => (name === 'snow' ? s : s + w), 0);
  const cap = (boost.maxShare * others) / (1 - boost.maxShare);
  return { ...weights, snow: Math.max(weights.snow, Math.min(weights.snow * boost.mult, cap)) };
}

// The ordinary weather for a block, before the rainbow rule.
function plainWeather(block: number, boost: WeatherBoost | null): string {
  const startMs = cfg.epoch + block * WEATHER_BLOCK;
  const season = seasonAt(startMs).name;
  const base = cfg.weatherWeights[season as keyof typeof cfg.weatherWeights];
  const weights = boost && startMs >= boost.start && startMs < boost.end ? boostSnow(base, boost) : base;
  const rng = mulberry32(Math.imul(block ^ 0x9e3779b9, 2654435761));
  const entries = Object.entries(weights);
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let r = rng() * total;
  for (const [name, w] of entries) {
    r -= w;
    if (r <= 0) return name;
  }
  return 'clear';
}

// Rainbow: spring only, and only in the block straight after rain stops.
export function weatherForBlock(block: number, boost: WeatherBoost | null = null): string {
  const plain = plainWeather(block, boost);
  if (plain === 'rain' || plain === 'storm') return plain;
  const startMs = cfg.epoch + block * WEATHER_BLOCK;
  if (seasonAt(startMs).name !== 'spring' || plainWeather(block - 1, boost) !== 'rain') return plain;
  const rng = mulberry32(Math.imul(block ^ 0x7f4a7c15, 2246822519));
  return rng() < cfg.rainbowChance ? 'rainbow' : plain;
}

function weatherAt(ms: number, boost: WeatherBoost | null) {
  const block = Math.floor((ms - cfg.epoch) / WEATHER_BLOCK);
  const name = weatherForBlock(block, boost);
  // How long until it actually changes (several blocks in a row can be the same weather).
  let blocksAhead = 1;
  while (blocksAhead <= cfg.weatherLookAheadBlocks && weatherForBlock(block + blocksAhead, boost) === name) blocksAhead += 1;
  const blockEnd = cfg.epoch + (block + 1) * WEATHER_BLOCK;
  return { name, msLeft: blockEnd - ms + (blocksAhead - 1) * WEATHER_BLOCK, block };
}

function dayNightAt(ms: number) {
  const t = positiveMod(ms - cfg.epoch, CYCLE);
  const night = t >= HALF;
  const msLeft = night ? CYCLE - t : HALF - t;
  let n;
  if (t >= FADE / 2 && t < HALF - FADE / 2) n = 0;
  else if (t >= HALF - FADE / 2 && t < HALF + FADE / 2) n = smooth((t - (HALF - FADE / 2)) / FADE);
  else if (t >= HALF + FADE / 2 && t < CYCLE - FADE / 2) n = 1;
  else if (t >= CYCLE - FADE / 2) n = 1 - smooth((t - (CYCLE - FADE / 2)) / FADE);
  else n = 1 - smooth((t + FADE / 2) / FADE);
  return { night, nightness: Math.min(1, Math.max(0, n)), msLeft };
}

// Night events: some nights are special. Chosen from a seeded roll per day/night cycle, so everyone sees the same ones.
//   Blood Moon (about 1 night in 12): Cursed fish and Blood Shards. Meteor Shower (about 1 in 7): Stardust and shooting-star fish.
export const EVENTS: Dict<{ id: string; name: string }> = { bloodmoon: { id: 'bloodmoon', name: 'Blood Moon' }, meteor: { id: 'meteor', name: 'Meteor Shower' } };
export function eventForCycle(cycle: number) {
  const r = mulberry32(Math.imul(cycle, 2654435761) + 977)();
  return r < 0.083 ? 'bloodmoon' : r < 0.083 + 0.143 ? 'meteor' : null;
}
export function eventAt(ms: number, msLeftOverride: number | null = null) {
  const t = positiveMod(ms - cfg.epoch, CYCLE);
  if (t < HALF) return null;
  const id = eventForCycle(Math.floor((ms - cfg.epoch) / CYCLE));
  return id ? { ...EVENTS[id], msLeft: msLeftOverride ?? CYCLE - t } : null;
}

// Pure: conditions at a given moment. `force` lets the admin panel's world overrides pin values.
export function conditionsAt(ms: number, force: WorldForce = {}, boost: WeatherBoost | null = null): Conditions {
  const season = seasonAt(ms);
  const dn = dayNightAt(ms);
  const weather = weatherAt(ms, boost);
  const seasonName = force.season ?? season.name;
  let weatherName = force.weather ?? weather.name;
  // the natural weather respects the season; a weather the admin forced is shown as asked
  if (!force.allowAnyWeather || force.weather == null) {
    if (weatherName === 'snow' && seasonName !== 'winter') weatherName = 'clear';
    if (weatherName === 'rainbow' && seasonName !== 'spring') weatherName = 'clear';
  }
  const night = force.night ?? dn.night;
  return {
    ms,
    season: seasonName,
    seasonMsLeft: season.msLeft,
    night,
    nightness: force.night == null ? dn.nightness : night ? 1 : 0,
    dayNightMsLeft: dn.msLeft,
    weather: weatherName,
    weatherMsLeft: weather.msLeft,
    event: force.event !== undefined ? (EVENTS[force.event as string] ? { ...EVENTS[force.event as string], msLeft: dn.msLeft } : null) : night ? eventAt(ms) : null,
    nextChangeMs: Math.min(season.msLeft, dn.msLeft, weather.msLeft),
  };
}

export const nowMs = () => Date.now();
export const conditions = () => conditionsAt(nowMs(), worldForce(), boostNow());

// Some places have a climate of their own (Frozen Spikes is always winter). Day, night and night events stay shared.
export function atPlace(c: Conditions, location: string, forced: WorldForce = worldForce()): Conditions {
  const place = locationById(location);
  if (place.biome === 'null') return { ...c, weather: 'clear' }; // the sky outside does not reach the NULL
  const climate = place.climate;
  if (!climate) return c;
  const blockMs = climate.blockMinutes * MIN;
  const since = c.ms - cfg.epoch;
  const block = Math.floor(since / blockMs);
  const at = (b: number) => climate.cycle[positiveMod(b, climate.cycle.length)];
  let ahead = 1;
  while (ahead < climate.cycle.length && at(block + ahead) === at(block)) ahead += 1;
  return { ...c, season: climate.season, weather: forced.weather ?? at(block), weatherMsLeft: (block + ahead) * blockMs - since };
}
export const conditionsHere = (location: string) => atPlace(conditions(), location);

export function formatLeft(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
}

export const CONSTANTS = { MIN, HALF, CYCLE, SEASON, YEAR, WEATHER_BLOCK };
