import test from 'node:test';
import assert from 'node:assert/strict';
import { installStorage, seeded } from './helpers.mjs';

installStorage();
const { store } = await import('../src/systems/store.js');
const A = await import('../src/systems/actions.js');
const R = await import('../src/systems/roll.js');
const { fish } = await import('../src/data/fish.js');
const { rodById, rods } = await import('../src/data/rods.js');
const { locationById } = await import('../src/data/locations.js');
const { rodContext } = await import('../src/systems/rodEffects.js');
const { rollMaterialDrops } = await import('../src/systems/materials.js');
const { makeReelParams, makeReelState, stepReel } = await import('../src/systems/reelSim.js');
const { balance } = await import('../src/data/balance.js');

const fresh = (initial = {}) => { installStorage(); store.reload(); if (Object.keys(initial).length) store.set(initial); };
const claimed = (...ids) => Object.fromEntries(ids.map((id) => [id, { claimed: true }]));
const CLEAR = { season: 'summer', night: false, weather: 'clear' };

test('the submarine: the Abyss needs level 520, the Palace and Captain Brine\'s three quests; the Depths come after', () => {
  fresh({ level: 520 });
  assert.equal(A.locationAccess(locationById('abyss')).ok, false);
  fresh({ level: 520, quests: claimed('s1', 's2', 's3') });
  assert.equal(A.locationAccess(locationById('abyss')).kind, 'area'); // the Palace itself is still closed (needs Olymp quests)
  fresh({ level: 560, quests: claimed('i1', 'i2', 'i3', 's1', 's2', 's3') });
  assert.equal(A.locationAccess(locationById('abyss')).ok, true);
  assert.equal(A.locationAccess(locationById('depths')).ok, false); // level 650 needed
  store.set({ level: 650 });
  assert.equal(A.locationAccess(locationById('depths')).ok, true);
  assert.equal(A.travelTo('depths').ok, true);
  assert.equal(store.get().location, 'depths');
});

test('there are 30 deep fish, many are huge, some hidden, and the Depths hold the heaviest', () => {
  const deep = fish.filter((f) => f.loc.every((l) => l === 'abyss' || l === 'depths') && f.loc.length);
  assert.equal(deep.length, 30);
  assert.ok(deep.filter((f) => f.kg[1] >= 5000).length >= 8, 'many colossal-class weights');
  assert.ok(deep.filter((f) => f.hidden).length >= 5, 'hidden fish need a Glow rod');
  assert.ok(deep.filter((f) => f.tier === 6).length >= 8);
  assert.ok(Math.max(...fish.filter((f) => f.loc.includes('depths')).map((f) => f.kg[1])) > Math.max(...fish.filter((f) => f.loc.includes('abyss')).map((f) => f.kg[1])));
});

test('hidden deep fish only show up for a rod that reveals them', () => {
  const rng = seeded(7);
  const seen = (revealHidden) => { const s = new Set(); for (let i = 0; i < 6000; i++) s.add(R.pickFish({ luck: 800, location: 'abyss', conditions: CLEAR, revealHidden }, rng).id); return s; };
  const plain = seen(false), glow = seen(true);
  for (const f of fish.filter((x) => x.hidden && x.loc.includes('abyss'))) { assert.ok(!plain.has(f.id), f.id); assert.ok(glow.has(f.id), f.id); }
});

test('Deep Glow: Ghost chance is about 15 percent and Exotic fish are likelier in deep water only', () => {
  const rod = rodById('abyssalangler');
  assert.equal(rod.effects.revealHidden, true);
  const ctx = rodContext(rod, CLEAR, 'abyss');
  assert.equal(ctx.exoticBoost, 2.5);
  assert.equal(rodContext(rod, CLEAR, 'shore').exoticBoost, 1);
  const rng = seeded(3); let ghost = 0; const N = 40000;
  for (let i = 0; i < N; i++) if (R.rollMutations(rod.slots, { tier: 4, location: 'abyss', boosts: ctx.boosts }, rng).includes('ghost')) ghost++;
  assert.ok(ghost / N > 0.12 && ghost / N < 0.18, `ghost ${ghost / N}`);
  const exotic = (boost) => R.tierWeightsFor({ luck: 0, location: 'abyss', conditions: CLEAR, revealHidden: true, exoticBoost: boost })[6];
  assert.ok(Math.abs(exotic(2.5) / exotic(1) - 2.5) < 1e-9);
});

test('Kraken Arm: Grip makes the reel progress drain half as fast', () => {
  const f = fish.find((x) => x.id === 'kraken');
  const plain = makeReelParams(f, {}), grip = makeReelParams(f, { grip: true });
  assert.ok(Math.abs(grip.drain - plain.drain / 2) < 1e-9);
  const run = (p) => { const s = makeReelState(p, seeded(1)); s.grace = 0; s.progress = 0.8; for (let i = 0; i < 20; i++) { s.bar = 0; s.barV = 0; s.fish = 1; s.fade = 1; stepReel(s, p, false, 0.05); } return s.progress; };
  assert.ok(run(grip) > run(plain));
});

test('materials drop only in deep water, Kraken Ink only in the Depths, always from a Colossal there', () => {
  assert.deepEqual(rollMaterialDrops({ location: 'palace', tier: 6, size: 'colossal' }, () => 0), {});
  assert.deepEqual(rollMaterialDrops({ location: 'abyss', tier: 6, size: 'colossal' }, () => 0), { abyssPearl: 2 });
  assert.deepEqual(rollMaterialDrops({ location: 'abyss', tier: 4, size: null }, () => 0.99), {});
  assert.deepEqual(rollMaterialDrops({ location: 'depths', tier: 4, size: 'colossal' }, () => 0.99), { krakenInk: 1 });
  assert.deepEqual(rollMaterialDrops({ location: 'depths', tier: 5, size: null }, () => 0), { abyssPearl: 1, krakenInk: 1 });
});

test('crafting: rods are made from materials, which are spent, and they cannot be bought', () => {
  fresh({ level: 700, money: 1e12, materials: { titanScale: 0, abyssPearl: 5, krakenInk: 0 } });
  const rod = rodById('abyssalangler');
  assert.equal(rod.price, 0);
  const a = A.rodAccess(rod);
  assert.equal(a.ok, false);
  assert.match(a.reason, /5\/12 Abyss Pearl/);
  assert.equal(A.buyRod(rod.id).ok, false);
  store.set({ materials: { ...store.get().materials, abyssPearl: 14 } });
  assert.equal(A.rodAccess(rod).kind, 'craft');
  assert.equal(A.buyRod(rod.id).ok, true);
  assert.equal(store.get().materials.abyssPearl, 2);
  assert.equal(store.get().money, 1e12); // crafting costs no money
  assert.ok(store.get().ownedRods.includes('abyssalangler'));
  assert.equal(A.buyRod(rod.id).ok, false); // already owned
});

test('a catch in the Depths can drop materials and the card gets them in the result', () => {
  fresh({ level: 700, location: 'depths' });
  let got = 0;
  for (let i = 0; i < 200; i++) { const r = A.recordCatch(fish.find((f) => f.id === 'kraken'), rodById('rusty')); got += (r.drops.krakenInk ?? 0) + (r.drops.abyssPearl ?? 0); }
  assert.ok(got > 20 && store.get().materials.krakenInk + store.get().materials.abyssPearl === got);
});

test('the level cap is 1000 and the XP curve keeps growing', () => {
  assert.equal(balance.xp.maxLevel, 1000);
  let prev = 0;
  for (const l of [1, 100, 300, 600, 799]) { const x = A.xpForNext(l); assert.ok(x > prev); prev = x; }
  assert.equal(rods.length, 36);
});
