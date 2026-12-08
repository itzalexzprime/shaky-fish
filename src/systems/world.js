import { balance } from '../data/balance.js';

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

export const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
export const WEATHERS = ['clear', 'rain', 'storm', 'fog', 'snow', 'rainbow'];
export const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// Seeded random so the same time block always gives the same weather.
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smooth = (x) => x * x * (3 - 2 * x);
const positiveMod = (n, m) => ((n % m) + m) % m;

function seasonAt(ms) {
  const t = positiveMod(ms - cfg.epoch, YEAR);
  const index = Math.floor(t / SEASON);
  return { index, name: SEASONS[index], msLeft: SEASON - (t - index * SEASON), year: Math.floor((ms - cfg.epoch) / YEAR) };
}

// The ordinary weather for a block, before the rainbow rule.
function plainWeather(block) {
  const startMs = cfg.epoch + block * WEATHER_BLOCK;
  const season = seasonAt(startMs).name;
  const weights = cfg.weatherWeights[season];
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
export function weatherForBlock(block) {
  const plain = plainWeather(block);
  if (plain === 'rain' || plain === 'storm') return plain;
  const startMs = cfg.epoch + block * WEATHER_BLOCK;
  if (seasonAt(startMs).name !== 'spring' || plainWeather(block - 1) !== 'rain') return plain;
  const rng = mulberry32(Math.imul(block ^ 0x7f4a7c15, 2246822519));
  return rng() < cfg.rainbowChance ? 'rainbow' : plain;
}

function weatherAt(ms) {
  const block = Math.floor((ms - cfg.epoch) / WEATHER_BLOCK);
  const name = weatherForBlock(block);
  // How long until it actually changes (several blocks in a row can be the same weather).
  let blocksAhead = 1;
  while (blocksAhead <= cfg.weatherLookAheadBlocks && weatherForBlock(block + blocksAhead) === name) blocksAhead += 1;
  const blockEnd = cfg.epoch + (block + 1) * WEATHER_BLOCK;
  return { name, msLeft: blockEnd - ms + (blocksAhead - 1) * WEATHER_BLOCK, block };
}

function dayNightAt(ms) {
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
export const EVENTS = { bloodmoon: { id: 'bloodmoon', name: 'Blood Moon' }, meteor: { id: 'meteor', name: 'Meteor Shower' } };
export function eventForCycle(cycle) {
  const r = mulberry32(Math.imul(cycle, 2654435761) + 977)();
  return r < 0.083 ? 'bloodmoon' : r < 0.083 + 0.143 ? 'meteor' : null;
}
export function eventAt(ms, msLeftOverride = null) {
  const t = positiveMod(ms - cfg.epoch, CYCLE);
  if (t < HALF) return null;
  const id = eventForCycle(Math.floor((ms - cfg.epoch) / CYCLE));
  return id ? { ...EVENTS[id], msLeft: msLeftOverride ?? CYCLE - t } : null;
}

// Pure: conditions at a given moment. `force` lets tests and the debug panel pin values.
export function conditionsAt(ms, force = {}) {
  const season = seasonAt(ms);
  const dn = dayNightAt(ms);
  const weather = weatherAt(ms);
  const seasonName = force.season ?? season.name;
  let weatherName = force.weather ?? weather.name;
  if (weatherName === 'snow' && seasonName !== 'winter') weatherName = 'clear';
  if (weatherName === 'rainbow' && seasonName !== 'spring') weatherName = 'clear';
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
    event: force.event !== undefined ? (EVENTS[force.event] ? { ...EVENTS[force.event], msLeft: dn.msLeft } : null) : night ? eventAt(ms) : null,
    nextChangeMs: Math.min(season.msLeft, dn.msLeft, weather.msLeft),
  };
}

// ---- debug overrides (used by ?debug=1 and the tests) ----
const params = new URLSearchParams(globalThis.location?.search ?? '');
const debug = {
  offsetMs: Number(params.get('offset') ?? 0) * 60 * MIN || 0, // hours in the URL
  force: {
    season: SEASONS.includes(params.get('season')) ? params.get('season') : null,
    night: params.get('time') === 'night' ? true : params.get('time') === 'day' ? false : null,
    weather: WEATHERS.includes(params.get('weather')) ? params.get('weather') : null,
  },
};
for (const k of Object.keys(debug.force)) if (debug.force[k] == null) delete debug.force[k];

export const setDebug = (patch) => {
  if ('offsetMs' in patch) debug.offsetMs = patch.offsetMs;
  if (patch.force) {
    debug.force = Object.fromEntries(Object.entries(patch.force).filter(([k, v]) => v != null || k === 'event'));
  }
};
export const getDebug = () => ({ offsetMs: debug.offsetMs, force: { ...debug.force } });
export const nowMs = () => Date.now() + debug.offsetMs;
export const conditions = () => conditionsAt(nowMs(), debug.force);

export function formatLeft(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
}

export const CONSTANTS = { MIN, HALF, CYCLE, SEASON, YEAR, WEATHER_BLOCK };
