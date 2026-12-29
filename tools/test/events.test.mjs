// node --test tools/test/events.test.mjs
// Each admin event is applied the way the server would send it, and its effect is checked in the game's own code.
import test from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
(await import('../../src/systems/nyclock.ts')).forceBoost(false); // these numbers are for an ordinary day, not the New Year boost
const { applyAdminState, fx, activeEvents } = await import('../../src/systems/adminState.ts');
const { EVENTS, mergeFx } = await import('../../shared/events.ts');
const A = await import('../../src/systems/actions.ts');
const R = await import('../../src/systems/roll.ts');
const { rodContext } = await import('../../src/systems/rodEffects.ts');
const { biteWait } = await import('../../src/systems/bite.ts');
const { makeReelParams } = await import('../../src/systems/reelSim.ts');
const { rollRelicDrops } = await import('../../src/systems/magic.ts');
const { rollSecret } = await import('../../src/systems/secret.ts');
const { conditions } = await import('../../src/systems/world.ts');
const { store } = await import('../../src/systems/store.ts');
const { rods } = await import('../../src/data/rods.ts');
const { fishById } = await import('../../src/data/fish.ts');
const { locationById } = await import('../../src/data/locations.ts');

const rod = (id) => rods.find((r) => r.id === id);
const day = { night: false, weather: 'clear', season: 'summer', event: null };
const start = (...ids) => applyAdminState({ rev: Math.random(), events: ids.map((id) => ({ id, endsAt: Date.now() + 600000 })), world: null }, Date.now());
const stop = () => applyAdminState({ rev: Math.random(), events: [], world: null }, Date.now());
const rate = (n, fn) => { let hits = 0; for (let i = 0; i < n; i++) if (fn()) hits++; return hits / n; };
test.afterEach(() => stop());

test('there are 15 events and each has a duration, an icon and a tier', () => {
  assert.equal(EVENTS.length, 15);
  for (const e of EVENTS) { assert.ok(e.minutes > 0 && e.icon && ['normal', 'op', 'ultra'].includes(e.tier), e.id); }
  assert.deepEqual(['normal', 'op', 'ultra'].map((t) => EVENTS.filter((e) => e.tier === t).length), [5, 5, 5]);
});

test('with nothing running every number is neutral and the clock decides', () => {
  const f = fx();
  assert.deepEqual([f.luckAdd, f.lureAdd, f.xpMult, f.sellMult, f.barMult, f.fishSpeedMult, f.goodMutMult, f.relicMult], [0, 0, 1, 1, 1, 1, 1, 1]);
  assert.equal(rodContext(rod('rusty'), day, 'shore').luck, rod('rusty').luck);
});

test('1 Lucky Hour: +100% luck', () => {
  const before = rodContext(rod('coral'), day, 'shore').luck;
  start('luckyhour');
  assert.equal(rodContext(rod('coral'), day, 'shore').luck, before + 100);
});

test('2 Fast Bites: +30 lure speed', () => {
  const base = biteWait(rod('rusty'), null, () => 0.5);
  start('fastbites');
  assert.ok(biteWait(rod('rusty'), null, () => 0.5) < base);
  assert.equal(fx().lureAdd, 30);
});

test('3 XP Rush: double XP', () => {
  store.reset();
  const realRandom = Math.random; Math.random = () => 0.5;
  try {
    const f = fishById.trout;
    const plain = A.recordCatch(f, rod('rusty')).xpGain;
    store.reset();
    start('xprush');
    const rush = A.recordCatch(f, rod('rusty')).xpGain;
    assert.ok(Math.abs(rush - plain * 2) <= 1, `${rush} vs ${plain}`);
  } finally { Math.random = realRandom; }
});

test('4 Coin Rain: fish sell for 1.5x', () => {
  store.reset();
  const s = store.get();
  store.set({ bag: [{ uid: 1, fishId: 'cod', kg: 5, size: null, mutations: [], price: 1000 }, { uid: 2, fishId: 'cod', kg: 5, size: null, mutations: [], price: 1000 }] });
  start('coinrain');
  assert.equal(A.sellOne(1), 1500);
  assert.equal(A.sellAll(), 1500);
  assert.ok(s);
});

test('5 Calm Waters: white bar 25% bigger, fish 15% slower', () => {
  const f = fishById.trout;
  const base = makeReelParams(f, {});
  start('calmwaters');
  const calm = makeReelParams(f, { barMult: fx().barMult, fishSpeedMult: fx().fishSpeedMult });
  assert.ok(Math.abs(calm.barSize / base.barSize - 1.25) < 1e-9);
  assert.ok(Math.abs(calm.fishSpeed / base.fishSpeed - 0.85) < 1e-9);
});

test('6 Golden Tide: Golden chance x10', () => {
  const trials = 40000;
  const base = rate(trials, () => R.rollMutations(1, { tier: 1, location: 'shore', boosts: rodContext(rod('rusty'), day, 'shore').boosts }).includes('golden'));
  start('goldentide');
  const tide = rate(trials, () => R.rollMutations(1, { tier: 1, location: 'shore', boosts: rodContext(rod('rusty'), day, 'shore').boosts }).includes('golden'));
  assert.ok(tide / base > 6 && tide / base < 14, `ratio ${tide / base}`);
});

test('7 Mutation Storm: every good mutation x5 (Cursed, which needs a boost, stays out)', () => {
  start('mutationstorm');
  const b = rodContext(rod('rusty'), day, 'shore').boosts;
  for (const id of ['golden', 'greedy', 'shaky', 'electric', 'ghost', 'prismatic', 'cosmic', 'shocked']) assert.equal(b[id], 5, id);
  assert.equal(b.unlucky, undefined, 'bad mutations are not boosted');
  assert.equal(b.cursed, undefined);
});

test('8 Thunder Day: Electric and Shocked x15', () => {
  start('thunderday');
  const b = rodContext(rod('rusty'), day, 'shore').boosts;
  assert.equal(b.electric, 15);
  assert.equal(b.shocked, 15);
});

test('9 Relic Rain: relics x10, Event relics left alone', () => {
  const trials = 30000;
  const c = { night: false, event: { id: 'bloodmoon' } };
  const count = (id) => rate(trials, () => rollRelicDrops({ tier: 0, c }, Math.random)[id]);
  const [pebble0, blood0] = [count('pebble'), count('bloodshard')];
  start('relicrain');
  const [pebble1, blood1] = [count('pebble'), count('bloodshard')];
  assert.ok(pebble1 / pebble0 > 6 && pebble1 / pebble0 < 14, `pebble ${pebble1 / pebble0}`);
  assert.ok(Math.abs(blood1 - blood0) < 0.02, 'Blood Shard chance unchanged');
});

test('10 Double Trouble: every catch counts twice', () => {
  start('doubletrouble');
  assert.equal(fx().doubleCatch, true);
});

test('11 Mythic Madness: Mythic and Exotic x10', () => {
  const ctx = { luck: 0, location: 'rainbow', conditions: day };
  const base = R.tierWeightsFor(ctx);
  start('mythicmadness');
  const mad = R.tierWeightsFor(ctx);
  assert.equal(mad[5] / base[5], 10);
  assert.equal(mad[6] / base[6], 10);
  assert.equal(mad[3] / base[3], 1);
});

test('12 Ultra Luck: +5000% luck', () => {
  const before = rodContext(rod('rusty'), day, 'shore').luck;
  start('ultraluck');
  assert.equal(rodContext(rod('rusty'), day, 'shore').luck, before + 5000);
});

test('13 Cosmic Night: night, Cosmic 25%, free Owl\'s Land elevator', () => {
  store.reset();
  store.set({ level: 300, xp: 0 });
  const noon = Date.UTC(2026, 5, 1, 0, 5, 0); // epoch is a day start, so five minutes in is daytime
  const realNow = Date.now; Date.now = () => noon;
  try {
    assert.equal(conditions().night, false);
    assert.equal(A.locationAccess(locationById('owl')).ok, false, 'closed by day');
    applyAdminState({ rev: 1, events: [{ id: 'cosmicnight', endsAt: noon + 600000 }], world: null }, noon);
    assert.equal(conditions().night, true, 'night is forced');
    assert.equal(A.locationAccess(locationById('owl')).ok, true, 'the elevator is free, so Owl\'s Land opens with no token');
    const ctx = rodContext(rod('rusty'), conditions(), 'shore');
    assert.equal(ctx.fixed.cosmic, 0.25);
    const cosmic = rate(20000, () => R.rollMutations(1, { tier: 5, location: 'shore', boosts: ctx.boosts, fixed: ctx.fixed }).includes('cosmic'));
    assert.ok(cosmic > 0.22 && cosmic < 0.28, `cosmic rate ${cosmic}`);
  } finally { Date.now = realNow; }
});

test('14 Secret Stampede: Sasha and Masha about 1 in 5,000, no mutations', () => {
  assert.equal(rollSecret(() => 0.0001), null, 'normally 1 in 5,000,000');
  start('secretstampede');
  assert.equal(fx().secretOdds, 5000);
  const f = rollSecret(() => 0.0001, fx().secretOdds);
  assert.ok(f?.secret);
  store.reset();
  const got = A.recordCatch(f, rod('rusty'));
  assert.deepEqual(got.item.mutations, [], 'Secret fish never get mutations');
});

test("15 Itz's Chaos: the rod's stats are re-rolled every 60 seconds", () => {
  store.reset();
  start('itzchaos');
  const realNow = Date.now;
  const t0 = Math.floor(realNow() / 60000) * 60000 + 1000;
  try {
    Date.now = () => t0;
    const a = A.currentRod();
    Date.now = () => t0 + 30000;
    const same = A.currentRod();
    assert.deepEqual([a.luck, a.lure, a.control, a.haste], [same.luck, same.lure, same.control, same.haste], 'stable inside one minute');
    let changed = false;
    for (let m = 1; m <= 5 && !changed; m++) { Date.now = () => t0 + m * 60000; const b = A.currentRod(); changed = b.luck !== a.luck || b.lure !== a.lure || b.control !== a.control || b.haste !== a.haste; }
    assert.ok(changed, 'a new minute re-rolls');
    assert.equal(a.slots, rod('rusty').slots, 'slots are never changed');
    assert.ok(a.luck >= 0 && a.luck <= 2500 && a.lure >= 0 && a.lure <= 130);
  } finally { Date.now = realNow; }
});

test('events end on their own and expired ones do nothing', () => {
  applyAdminState({ rev: 1, events: [{ id: 'ultraluck', endsAt: Date.now() + 5000 }], world: null }, Date.now());
  assert.equal(activeEvents().length, 1);
  const realNow = Date.now; Date.now = () => realNow() + 10000;
  try { assert.equal(activeEvents().length, 0); assert.equal(fx().luckAdd, 0); } finally { Date.now = realNow; }
});

test('several events stack, and the server clock offset is respected', () => {
  const f = mergeFx(['luckyhour', 'ultraluck', 'xprush', 'goldentide', 'thunderday']);
  assert.equal(f.luckAdd, 5100);
  assert.equal(f.xpMult, 2);
  assert.equal(f.mutMult.golden, 10);
  // a server clock one minute ahead: an event that ends 5 minutes from the server's point of view ends in 5 minutes here too
  applyAdminState({ rev: 2, events: [{ id: 'luckyhour', endsAt: Date.now() + 60000 + 300000 }], world: null }, Date.now() + 60000);
  const left = activeEvents()[0].endsAt - Date.now();
  assert.ok(left > 295000 && left <= 300000, `left ${left}`);
});

test('the admin can force the season, day or night and weather (Rainbow in any season), and clearing returns to the clock', () => {
  applyAdminState({ rev: 1, events: [], world: { season: 'summer', night: true, weather: 'rainbow', until: null } }, Date.now());
  let c = conditions();
  assert.deepEqual([c.season, c.night, c.weather], ['summer', true, 'rainbow']);
  applyAdminState({ rev: 2, events: [], world: { weather: 'snow', until: null } }, Date.now());
  assert.equal(conditions().weather, 'snow');
  applyAdminState({ rev: 3, events: [], world: null }, Date.now());
  c = conditions();
  assert.ok(c.weather !== 'rainbow' || c.season === 'spring', 'natural rules are back');
});

test('a save that received every kind of gift still passes the fair-play checks', async () => {
  const { checkState } = await import('../../src/systems/integrity.ts');
  store.reset();
  for (let i = 0; i < 25; i++) { A.recordCatch(fishById.cod, rod('rusty')); A.sellAll(); }
  const before = store.get();
  const gifts = [
    { kind: 'money', amount: 5000000000 }, { kind: 'xp', amount: 2000 }, { kind: 'rod', rodId: 'mrfish' },
    { kind: 'fish', fishId: 'cod', kg: 5, size: 'giant', mutations: ['golden', 'greedy', 'shaky', 'electric'] }, { kind: 'relic', relicId: 'halo', count: 4 }, { kind: 'enchant', enchantId: 'lucky' },
  ];
  for (const g of gifts) assert.ok(A.applyGift(g).title);
  const s = store.get();
  assert.equal(s.money, before.money + 5000000000);
  assert.ok(s.ownedRods.includes('mrfish') && s.bag.some((i) => i.mutations.length === 4) && s.relics.halo === 4 && s.enchants.rusty === 'lucky');
  assert.deepEqual(checkState(s), []);
});
