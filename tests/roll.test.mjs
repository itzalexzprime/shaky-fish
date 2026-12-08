import test from 'node:test';
import assert from 'node:assert/strict';
import { fish, fishById, fishAvailable } from '../src/data/fish.js';
import { pickFish, priceOf, displayName, rollMutations, tierWeightsFor } from '../src/systems/roll.js';
import { seeded } from './helpers.mjs';

const cond = (over = {}) => ({ season: 'summer', night: false, weather: 'clear', ...over });

test('prices multiply and divide: Golden Greedy Cod is 800 D', () => {
  assert.equal(priceOf(fishById.cod, ['golden', 'greedy']), 800);
  assert.equal(priceOf(fishById.cod, ['greedy', 'golden', 'shaky']), 20 * 8 * 5 * 6);
  assert.equal(priceOf(fishById.cod, ['unlucky']), 10);
  assert.equal(priceOf(fishById.cod, ['golden', 'small']), 40);
  assert.equal(priceOf(fishById.cod, ['electric']), 200);
  assert.equal(priceOf(fishById.cod, ['ghost']), 240);
  assert.equal(priceOf(fishById.cod, ['prismatic']), 400);
  assert.equal(priceOf(fishById.phantomray, ['cosmic']), 3000000);
});

test('agonoic never sells for less than 1 D', () => {
  assert.equal(priceOf(fishById.minnow, ['agonoic']), 1);
  assert.equal(priceOf(fishById.zeusfish, ['agonoic']), 1);
});

test('names put mutations in front in a fixed order', () => {
  assert.equal(displayName(fishById.cod, ['greedy', 'golden']), 'Golden Greedy Cod');
});

test('mutations stack up to the rod slot count and no further', () => {
  const always = () => 0;
  for (const slots of [1, 2, 3]) {
    const got = rollMutations(slots, { tier: 6 }, always);
    assert.equal(got.length, slots);
    assert.equal(new Set(got).size, slots, 'no repeats');
  }
});

test('each extra slot is much rarer', () => {
  const rng = seeded(7);
  const counts = [0, 0, 0, 0];
  for (let i = 0; i < 300000; i++) counts[rollMutations(3, { tier: 0 }, rng).length] += 1;
  assert.ok(counts[1] > counts[2] * 10, JSON.stringify(counts));
  assert.ok(counts[2] >= counts[3]);
});

test('Cosmic only appears on Mythic or Exotic fish', () => {
  let seen5 = false, seen6 = false;
  const r = seeded(3);
  for (let i = 0; i < 20000; i++) {
    if (rollMutations(1, { tier: 5, boosts: { cosmic: 200 } }, r).includes('cosmic')) seen5 = true;
    if (rollMutations(1, { tier: 6, boosts: { cosmic: 200 } }, r).includes('cosmic')) seen6 = true;
    for (const t of [0, 3, 4]) assert.ok(!rollMutations(1, { tier: t, boosts: { cosmic: 1e6 } }, r).includes('cosmic'));
  }
  assert.ok(seen5 && seen6);
});

test('rod boosts raise Electric and Greedy chances', () => {
  const count = (boosts, id) => {
    const r = seeded(11); let n = 0;
    for (let i = 0; i < 100000; i++) if (rollMutations(1, { tier: 0, boosts }, r).includes(id)) n += 1;
    return n;
  };
  assert.ok(count({ electric: 12 }, 'electric') > count({}, 'electric') * 6);
  assert.ok(count({ greedy: 2.5 }, 'greedy') > count({}, 'greedy') * 1.8);
});

test('fish only appear in the right season, time of day, weather and place', () => {
  const rng = seeded(5);
  const worlds = [];
  for (const location of ['shore', 'frost', 'murk']) for (const season of ['spring', 'summer', 'autumn', 'winter'])
    for (const night of [false, true]) for (const weather of ['clear', 'rain', 'storm', 'fog', 'snow']) {
      if (weather === 'snow' && season !== 'winter') continue;
      worlds.push({ location, conditions: { season, night, weather } });
    }
  for (const w of worlds) for (const luck of [0, 100, 520]) for (let i = 0; i < 60; i++) {
    const f = pickFish({ luck, ...w, revealHidden: false }, rng);
    assert.ok(fishAvailable(f, { ...w, revealHidden: false }), `${f.id} in ${JSON.stringify(w)}`);
    assert.ok(f.loc.includes(w.location));
    if (f.req?.night != null) assert.equal(f.req.night, w.conditions.night, f.id);
    if (f.req?.seasons) assert.ok(f.req.seasons.includes(w.conditions.season), f.id);
    if (f.req?.weather) assert.ok(f.req.weather.includes(w.conditions.weather), f.id);
    assert.ok(!f.hidden, 'hidden fish need a revealing rod');
  }
});

test('the rare combination fish can only be caught with every condition met', () => {
  const rng = seeded(9);
  const got = new Set();
  for (let i = 0; i < 60000; i++) got.add(pickFish({ luck: 520, location: 'frost', conditions: cond({ season: 'winter', night: true, weather: 'snow' }), revealHidden: false }, rng).id);
  assert.ok(got.has('cryokoi') && got.has('frostmawsturgeon'), [...got].join());
  const summer = new Set();
  for (let i = 0; i < 20000; i++) summer.add(pickFish({ luck: 520, location: 'frost', conditions: cond(), revealHidden: false }, rng).id);
  assert.ok(!summer.has('cryokoi') && !summer.has('frostfincod') && !summer.has('glaciershark'));
});

test('Night Shark needs night and a storm, in the swamp', () => {
  const rng = seeded(4);
  const ok = new Set(), no = new Set();
  for (let i = 0; i < 30000; i++) {
    ok.add(pickFish({ luck: 300, location: 'murk', conditions: cond({ night: true, weather: 'storm' }) }, rng).id);
    no.add(pickFish({ luck: 300, location: 'murk', conditions: cond({ night: true, weather: 'clear' }) }, rng).id);
  }
  assert.ok(ok.has('nightshark'));
  assert.ok(!no.has('nightshark'));
});

test('hidden fish only show up for rods that reveal them (Void Lantern)', () => {
  const rng = seeded(21);
  const ctx = { luck: 320, location: 'murk', conditions: cond({ night: true, weather: 'fog' }) };
  const without = new Set(), withReveal = new Set();
  for (let i = 0; i < 30000; i++) {
    without.add(pickFish({ ...ctx, revealHidden: false }, rng).id);
    withReveal.add(pickFish({ ...ctx, revealHidden: true }, rng).id);
  }
  assert.ok(!without.has('wispfish'));
  assert.ok(withReveal.has('wispfish'));
});

test('luck pushes the odds toward rarer tiers, and tiers with no fish are removed', () => {
  const ctx = { location: 'shore', conditions: cond() };
  const lo = tierWeightsFor({ ...ctx, luck: 0 }), hi = tierWeightsFor({ ...ctx, luck: 500 });
  assert.ok(hi[0] / hi[3] < lo[0] / lo[3]);
  const frost = tierWeightsFor({ location: 'frost', luck: 0, conditions: cond() });
  assert.equal(frost[5], 0, 'no mythic fish in Frostmere');
});

test('there are Mythic and Exotic fish somewhere', () => {
  assert.ok(fish.some((f) => f.tier === 5) && fish.some((f) => f.tier === 6));
});
