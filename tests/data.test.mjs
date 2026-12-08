import test from 'node:test';
import assert from 'node:assert/strict';
import { fish, fishAvailable, describeReq } from '../src/data/fish.js';
import { rods } from '../src/data/rods.js';
import { mutations } from '../src/data/mutations.js';
import { locations } from '../src/data/locations.js';
import { SEASONS, WEATHERS } from '../src/systems/world.js';

// Places added in v4a. Their fish sit in the top tiers and are priced above the old tier ranges.
const V4A = new Set(['rainbow', 'olymp', 'forge', 'helios', 'underworld', 'palace']);
const V4B = new Set(['abyss', 'depths']);
const isV4a = (f) => !f.v4c && f.loc.length > 0 && f.loc.every((l) => V4A.has(l));
const isV4b = (f) => f.loc.length > 0 && f.loc.every((l) => V4B.has(l));

test('there are 66 core fish, 30 v4a fish and the far-zone fish, all with unique ids', () => {
  assert.ok(fish.length >= 96 && fish.length <= 250, `got ${fish.length}`);
  assert.equal(fish.filter((f) => !f.zone && !isV4a(f) && !isV4b(f) && !f.v4c).length, 66);
  assert.equal(fish.filter(isV4a).length, 30);
  assert.equal(fish.filter(isV4b).length, 30);
  assert.equal(fish.filter((f) => f.v4c).length, 40);
  assert.equal(new Set(fish.map((f) => f.id)).size, fish.length);
});

test('v1 fish are all still there with the same prices', () => {
  const v1 = { cod: 20, sardine: 8, perch: 12, minnow: 5, carp: 15, sunfish: 10, bluegill: 14, catfish: 25, trout: 50, pike: 80, bass: 65, eel: 100, crab: 45, pufferfish: 90, salmon: 250, lanternfish: 400, swordfish: 500, jellyfish: 300, seaturtle: 450, hammerhead: 1500, moonlitkoi: 2200, anglerfish: 2600, goldensturgeon: 9000, ghosteel: 14000, phantomray: 60000, zeusfish: 250000 };
  for (const [id, price] of Object.entries(v1)) assert.equal(fish.find((f) => f.id === id)?.price, price, id);
});

test('prices stay inside each tier range', () => {
  const range = [[5, 30], [45, 100], [250, 520], [1400, 2700], [9000, 14500], [55000, 70000], [240000, 300000]];
  // global fish are handed out by the server, one of 50 in the world, so they are priced like the top fish
  for (const f of fish.filter((x) => x.zone !== 'global' && !isV4a(x) && !isV4b(x) && !x.v4c)) assert.ok(f.price >= range[f.tier][0] && f.price <= range[f.tier][1], `${f.id} ${f.price}`);
  for (const f of fish.filter((x) => x.zone === 'global')) assert.ok(f.price >= 100000, `${f.id} ${f.price}`);
  // v4a fish: at least the tier's old floor, and a higher tier never costs less than a lower one inside the same place
  for (const f of fish.filter((x) => (isV4a(x) || isV4b(x) || x.v4c) && !x.secret)) assert.ok(f.price >= range[f.tier][0], `${f.id} ${f.price}`);
  for (const loc of [...V4A, ...V4B]) { const pool = fish.filter((f) => f.loc.includes(loc) && !f.v4c); for (const a of pool) for (const b of pool) if (a.tier > b.tier) assert.ok(a.price > b.price, `${a.id} vs ${b.id}`); }
});

test('every fish has a valid weight range, home, description and requirement', () => {
  for (const f of fish) {
    assert.ok(f.kg[0] > 0 && f.kg[1] > f.kg[0], f.id);
    assert.ok(f.desc.length > 8, f.id);
    assert.ok(f.zone === 'global' || f.secret ? f.loc.length === 0 : f.loc.length > 0, f.id);
    assert.ok(f.loc.every((l) => locations.some((x) => x.id === l)), f.id);
    for (const s of f.req?.seasons ?? []) assert.ok(SEASONS.includes(s), f.id);
    for (const w of f.req?.weather ?? []) assert.ok(WEATHERS.includes(w), f.id);
    // snow only exists in winter (the world clock enforces it), so a snow fish may leave the season out
    if (f.req?.weather?.includes('snow') && f.req.seasons) assert.deepEqual(f.req.seasons, ['winter'], `${f.id}`);
  }
});

test('the special reel fish exist: lightning, freeze and flip', () => {
  const by = (b) => fish.filter((f) => f.reel?.behavior === b && !isV4a(f) && !isV4b(f) && !f.v4c);
  // Zeus Fish, Cryo Koi and Hex Eel, plus one global fish each (Megalodon, Narwhal, Orca) that reuse the behaviours
  assert.ok(by('lightning').length >= 1 && by('freeze').length >= 1 && by('flip').length >= 1);
  assert.equal(by('lightning').filter((f) => f.zone !== 'global').length, 1);
  assert.equal(by('freeze').filter((f) => f.zone !== 'global').length, 1);
  assert.equal(by('flip').filter((f) => f.zone !== 'global').length, 1);
  assert.ok(fish.filter((f) => f.tier >= 5).length >= 4);
});

test('hard-to-find fish need a rare combination', () => {
  assert.equal(describeReq(fish.find((f) => f.id === 'cryokoi')), 'Winter + Night + Snow');
  assert.equal(describeReq(fish.find((f) => f.id === 'frostfincod')), 'Winter');
  assert.equal(describeReq(fish.find((f) => f.id === 'nightshark')), 'Night + Storm');
});

test('each old location always has something common to catch in any weather', () => {
  for (const loc of locations.filter((l) => !V4A.has(l.id) && !V4B.has(l.id) && l.id !== 'owl')) for (const season of SEASONS) for (const night of [true, false]) for (const weather of WEATHERS) {
    if (weather === 'snow' && season !== 'winter') continue;
    const pool = fish.filter((f) => f.tier === 0 && fishAvailable(f, { location: loc.id, conditions: { season, night, weather } }));
    assert.ok(pool.length > 0, `${loc.id} ${season} ${night} ${weather}`);
  }
});

test('every v4a and v4b place always has something to catch, day or night, in any weather', () => {
  for (const id of [...V4A, ...V4B]) for (const night of [true, false]) for (const weather of WEATHERS) {
    const pool = fish.filter((f) => fishAvailable(f, { location: id, zone: 'near', conditions: { season: 'summer', night, weather: weather === 'snow' ? 'clear' : weather } }));
    assert.ok(pool.length > 0, `${id} ${night} ${weather}`);
  }
});

test('rods match the spec table', () => {
  const table = {
    rusty: [0, 5, 0, 0, 1, 1], bamboo: [5, 15, 5, 0, 1, 3], driftwood: [8, 20, 8, 3, 1, 6], coral: [20, 30, 20, 5, 1, 10], reef: [40, 38, 15, 8, 2, 15],
    stormcaller: [80, 50, 25, 12, 2, 50], frostbite: [100, 45, 30, 25, 2, 60], greedyhook: [60, 55, 20, 10, 2, 80], shakywand: [520, 65, 10, 15, 3, 150],
    voidlantern: [320, 70, 40, 30, 3, 200], ghostline: [300, 90, 35, 20, 3, 240], zeusfork: [380, 75, 50, 28, 3, 280],
    // v4a
    clouddancer: [350, 100, 90, 120, 3, 170], prism: [450, 80, 70, 20, 3, 200], zeusrod: [600, 80, 60, 30, 3, 300], magmarod: [450, 70, 60, 35, 3, 320],
    heliosrod: [950, 85, 70, 30, 4, 450], hadeshook: [900, 80, 40, 25, 4, 450], trident: [1200, 95, 120, 30, 4, 550],
  };
  assert.equal(rods.length, 36);
  for (const [id, [luck, lure, control, haste, slots, level]] of Object.entries(table)) {
    const r = rods.find((x) => x.id === id);
    assert.deepEqual([r.luck, r.lure, r.control, r.haste, r.slots, r.level], [luck, lure, control, haste, slots, level], id);
  }
  assert.ok(rods.find((r) => r.id === 'ghostline').unlock);
});

test('mutations match the spec', () => {
  const m = Object.fromEntries(mutations.map((x) => [x.id, x]));
  assert.deepEqual([m.golden.mult, m.greedy.mult, m.shaky.mult, m.electric.mult, m.ghost.mult, m.prismatic.mult, m.cosmic.mult], [8, 5, 6, 10, 12, 20, 50]);
  assert.deepEqual([m.unlucky.div, m.small.div, m.agonoic.div], [2, 4, 3838384838]);
  assert.equal(m.shocked.mult, 7.5); assert.equal(m.cursed.mult, 25);
  assert.ok(m.cursed.needsBoost, 'Cursed never appears without a boost (Hades Hook at night, Blood Moon)');
  assert.deepEqual(m.cosmic.onlyTiers, [5, 6]);
});
