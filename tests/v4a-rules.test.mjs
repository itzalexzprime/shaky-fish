import test from 'node:test';
import assert from 'node:assert/strict';
import { installStorage, seeded } from './helpers.mjs';

installStorage();
const { store } = await import('../src/systems/store.js');
const A = await import('../src/systems/actions.js');
const R = await import('../src/systems/roll.js');
const W = await import('../src/systems/world.js');
const { fish, fishById } = await import('../src/data/fish.js');
const { rodById } = await import('../src/data/rods.js');
const { locationById, locations } = await import('../src/data/locations.js');
const { quests } = await import('../src/data/quests.js');
const { rodContext } = await import('../src/systems/rodEffects.js');
const { makeReelParams, makeReelState, stepReel, barNow } = await import('../src/systems/reelSim.js');
const { balance } = await import('../src/data/balance.js');

const fresh = (initial = {}) => { installStorage(); store.reload(); if (Object.keys(initial).length) store.set(initial); };
const BLOCK = W.CONSTANTS.WEATHER_BLOCK;
const epochBlock = (b) => balance.world.epoch + b * BLOCK;

// ---------------- rainbow weather ----------------
test('rainbow only happens in spring, only right after rain, and never in other seasons', () => {
  let seen = 0;
  for (let b = 1; b < 20000; b++) {
    const w = W.weatherForBlock(b);
    if (w !== 'rainbow') continue;
    seen++;
    const c = W.conditionsAt(epochBlock(b) + 1000);
    assert.equal(c.season, 'spring', `block ${b}`);
    // the block before it was plain rain (the weather table before the rainbow rule)
    const before = W.weatherForBlock(b - 1);
    assert.ok(before === 'rain', `block ${b} follows ${before}`);
  }
  assert.ok(seen > 20, `rainbows seen: ${seen}`);
});

test('every player sees the same rainbow, and forcing it outside spring falls back to clear', () => {
  for (let b = 100; b < 2000; b++) assert.equal(W.weatherForBlock(b), W.weatherForBlock(b));
  const summer = epochBlock(Math.floor((W.CONSTANTS.SEASON * 1.5) / BLOCK));
  assert.equal(W.conditionsAt(summer, { weather: 'rainbow' }).weather, 'clear');
  assert.equal(W.conditionsAt(summer, { season: 'spring', weather: 'rainbow' }).weather, 'rainbow');
  assert.ok(W.WEATHERS.includes('rainbow'));
});

// ---------------- Rainbow Stairs and access ----------------
test('the Rainbow Islands open with the stairs and then stay open when the weather changes', () => {
  fresh({ level: 1 });
  W.setDebug({ force: { season: 'spring', weather: 'clear' } });
  assert.equal(A.locationAccess(locationById('rainbow')).ok, false);
  assert.equal(A.travelTo('rainbow').ok, false);
  assert.equal(store.get().location, 'shore');
  assert.equal(A.climbStairs().ok, false, 'no stairs without the rainbow');

  W.setDebug({ force: { season: 'spring', weather: 'rainbow' } });
  assert.equal(A.locationAccess(locationById('rainbow')).stairs, true);
  assert.equal(A.climbStairs().ok, true);
  assert.equal(store.get().location, 'rainbow');
  assert.deepEqual(store.get().unlocked, ['rainbow']);

  W.setDebug({ force: { season: 'autumn', weather: 'clear' } });
  assert.equal(A.locationAccess(locationById('rainbow')).ok, true, 'the island stays once reached');
  A.travelTo('shore'); assert.equal(A.travelTo('rainbow').ok, true);
  W.setDebug({ force: {} });
});

test('Olymp needs level 250 and the first three of Iris\'s quests, and its areas need Olymp plus their own level', () => {
  fresh({ level: 249 });
  const olymp = locationById('olymp');
  assert.equal(A.locationAccess(olymp).ok, false);
  store.set({ level: 250 });
  assert.equal(A.locationAccess(olymp).ok, false, 'quests still missing');
  store.set({ quests: { i1: { claimed: true }, i2: { claimed: true }, i3: { claimed: true } } });
  assert.equal(A.locationAccess(olymp).ok, true);
  const need = { forge: 320, helios: 400, underworld: 400, palace: 500 };
  for (const [id, level] of Object.entries(need)) {
    store.set({ level: level - 1 }); assert.equal(A.locationAccess(locationById(id)).ok, false, `${id} below ${level}`);
    store.set({ level }); assert.equal(A.locationAccess(locationById(id)).ok, true, `${id} at ${level}`);
  }
  store.set({ level: 600, quests: {} });
  assert.equal(A.locationAccess(locationById('forge')).ok, false, 'no Olymp, no sub-areas');
});

test('the Prism Rod is a quest reward and the Olymp errands exist for the Mutation Machine later', () => {
  fresh({ level: 300 });
  assert.equal(A.rodAccess(rodById('prism')).ok, false);
  store.set({ book: { spectrumray: { caught: 1, bestKg: 1, mutations: [] } } });
  const r = A.claimQuest('i4');
  assert.equal(r.ok, true);
  assert.ok(store.get().ownedRods.includes('prism'));
  assert.equal(A.rodAccess(rodById('prism')).kind, 'owned');
  assert.equal(quests.filter((q) => q.npc === 'hermes').length, 2);
});

// ---------------- rod effects ----------------
const day = { night: false, weather: 'clear' }, night = { night: true, weather: 'clear' };

test('rods turn conditions into luck, mutation chances and a rare-fish boost', () => {
  assert.equal(rodContext(rodById('prism'), { night: false, weather: 'rainbow' }, 'rainbow').luck, 900, 'doubles in rainbow weather');
  assert.equal(rodContext(rodById('prism'), day, 'rainbow').luck, 450);
  assert.equal(rodContext(rodById('heliosrod'), day, 'helios').luck, 1235, 'sunlight: +30% by day');
  assert.equal(rodContext(rodById('heliosrod'), night, 'helios').luck, 950);
  assert.equal(rodContext(rodById('hadeshook'), day, 'underworld').luck, 630, 'Hades Hook: -30% by day');
  assert.equal(rodContext(rodById('hadeshook'), night, 'underworld').luck, 900);
  assert.equal(rodContext(rodById('hadeshook'), night, 'underworld').boosts.cursed, 120);
  assert.equal(rodContext(rodById('hadeshook'), day, 'underworld').boosts.cursed, undefined, 'Cursed only at night');
  assert.equal(rodContext(rodById('trident'), day, 'palace').rareBoost, 1.3);
  assert.equal(rodContext(rodById('trident'), day, 'shore').rareBoost, 1, 'only in Olymp water');
  assert.equal(rodContext(rodById('rusty'), day, 'shore').rareBoost, 1);
});

const rate = (slots, opts, id, n = 60000, seed = 7) => { const rng = seeded(seed); let hit = 0; for (let i = 0; i < n; i++) if (R.rollMutations(slots, opts, rng).includes(id)) hit++; return hit / n; };

test('the new rods really give the chances they promise (about 20% Shocked, 10% Golden, 10% Prismatic, 12% Cursed)', () => {
  const near = (v, want, tol) => assert.ok(Math.abs(v - want) < tol, `${v} vs ${want}`);
  near(rate(3, { tier: 5, location: 'olymp', boosts: rodById('zeusrod').effects.mutBoost }, 'shocked'), 0.2, 0.025);
  near(rate(3, { tier: 5, location: 'forge', boosts: rodById('magmarod').effects.mutBoost }, 'golden'), 0.1 + 0.02, 0.03);
  near(rate(3, { tier: 5, location: 'rainbow', boosts: rodById('prism').effects.mutBoost }, 'prismatic'), 0.1, 0.02);
  near(rate(4, { tier: 5, location: 'underworld', boosts: rodContext(rodById('hadeshook'), night, 'underworld').boosts }, 'cursed'), 0.12, 0.02);
});

test('Cursed never shows up without a boost, and Shocked only in Olymp water', () => {
  assert.equal(rate(4, { tier: 6, location: 'underworld', boosts: {} }, 'cursed', 200000), 0);
  assert.equal(rate(4, { tier: 6, location: 'underworld', boosts: rodContext(rodById('hadeshook'), day, 'underworld').boosts }, 'cursed', 50000), 0);
  assert.equal(rate(3, { tier: 5, location: 'shore', boosts: { shocked: 50 } }, 'shocked', 50000), 0);
  assert.ok(rate(3, { tier: 5, location: 'olymp', boosts: {} }, 'shocked', 100000) > 0, 'natural in Olymp');
});

test('Sea King raises the weight of Rare+ tiers only where there is Olymp water', () => {
  const ctx = { luck: 0, location: 'palace', conditions: { season: 'summer', night: false, weather: 'clear' }, zone: 'near' };
  const base = R.tierWeightsFor(ctx), boosted = R.tierWeightsFor({ ...ctx, rareBoost: 1.3 });
  assert.equal(boosted[4] / base[4], 1.3); assert.equal(boosted[5] / base[5], 1.3);
  const shore = { ...ctx, location: 'shore' };
  assert.equal(R.tierWeightsFor({ ...shore, rareBoost: 1.3 })[0], R.tierWeightsFor(shore)[0], 'common fish are not changed');
});

// ---------------- Cloud Dancer's Gust ----------------
test('Gust makes the white bar bigger for the first 2 seconds, then it goes back', () => {
  const f = fishById.rainfinkoi;
  const p = makeReelParams(f, { gust: 2 }); const s = makeReelState(p);
  assert.ok(barNow(s, p) > p.barSize);
  const plain = makeReelParams(f, {}); assert.equal(barNow(makeReelState(plain), plain), plain.barSize);
  for (let i = 0; i < 130; i++) stepReel(s, p, i % 2 === 0, 1 / 60);
  assert.equal(barNow(s, p), p.barSize, 'back to normal after 2 seconds');
  assert.ok(barNow({ time: 0 }, p) <= 0.6);
});

// ---------------- Colossal ----------------
test('Colossal fish are the top 1 percent by weight and sell for three times as much', () => {
  assert.equal(R.priceOf(fishById.cod, [], 'colossal'), Math.round(fishById.cod.price * balance.size.colossalMult));
  assert.equal(R.sizeFromRoll(0.995), 'colossal'); assert.equal(R.sizeFromRoll(0.95), 'giant'); assert.equal(R.sizeFromRoll(0.5), null); assert.equal(R.sizeFromRoll(0.05), 'tiny');
});

test('Olymp, Forge, Helios, Underworld and Palace each have their own fish, and Rainbow has many mythic and exotic ones', () => {
  const by = (id) => fish.filter((f) => f.loc.includes(id));
  assert.equal(by('rainbow').length, 12);
  assert.ok(by('rainbow').filter((f) => f.tier >= 5).length >= 8, 'mostly mythic and exotic');
  assert.equal(by('olymp').length, 6);
  for (const id of ['forge', 'helios', 'underworld', 'palace']) assert.equal(by(id).filter((f) => !f.v4c).length, 3, id);
  for (const loc of locations.filter((l) => l.water)) assert.ok(by(loc.id).some((f) => f.tier === 6), `${loc.id} has an exotic`);
  assert.ok(fishById.magmaleviathan.kg[1] >= 5000 && fishById.krakenpup.kg[1] >= 10000, 'deep and Olymp species are much bigger');
});
