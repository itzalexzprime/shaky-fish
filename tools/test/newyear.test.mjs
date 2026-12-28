// node --test tools/test/newyear.test.mjs
// The New Year event in the game's own code: dates, wishes, the save, rod modes, boosts and the firework reel. No server needed.
import test from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };

const { NEWYEAR, wishOpen, boostOn, giftOpen, snowOn, wishPrice, checkWish } = await import('../../shared/newyear.js');
const { rodById, rods } = await import('../../src/data/rods.js');
const { store, migrate, SAVE_VERSION, defaults } = await import('../../src/systems/store.js');
const { checkState } = await import('../../src/systems/integrity.js');
const { forceBoost } = await import('../../src/systems/nyclock.js');
const { rodContext } = await import('../../src/systems/rodEffects.js');
const A = await import('../../src/systems/actions.js');
const { fish, fishById } = await import('../../src/data/fish.js');
const { biteWait } = await import('../../src/systems/bite.js');
const { makeReelParams, makeReelState, stepReel, barNow, canDodge, BAR_CAP, FIREWORK } = await import('../../src/systems/reelSim.js');

const msk = (text) => Date.parse(`${text}+03:00`);
const DAY = { night: false, weather: 'clear', season: 'summer' };
const seeded = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const give = (patch) => { store.reset(); store.set(patch); };

test('every window opens and closes on Moscow time with the last day included', () => {
  for (const [open, from, until] of [
    [wishOpen, msk('2026-12-29T00:00:00'), msk('2027-01-02T00:00:00')],
    [boostOn, msk('2026-12-29T00:00:00'), msk('2027-01-04T00:00:00')],
    [giftOpen, msk('2026-12-29T00:00:00'), msk('2027-01-04T00:00:00')],
  ]) assert.deepEqual([from - 1, from, until - 1, until].map(open), [false, true, true, false]);
  assert.deepEqual([msk('2027-01-14T23:59:59'), msk('2027-01-15T00:00:00')].map(snowOn), [true, false]);
  assert.equal(NEWYEAR.xmasEnd, msk('2026-12-31T21:00:00'));
});

test('which rods can be wished for, and what they cost', () => {
  assert.equal(wishPrice(rodById('rusty'), true), 0);
  assert.equal(wishPrice(rodById('mrfish')), rodById('mrfish').price);
  assert.equal(wishPrice(rodById('mrfish'), true), 0);
  assert.equal(wishPrice(rodById('iciclerod')), 20000);
  assert.equal(wishPrice(rodById('candycanerod')), 150000);
  for (const id of ['friendshiprod', 'firework2026', 'itzrod', 'banhammer', 'glitchcrown', 'nullscepter', 'krakenarm', 'prism', 'ghostline']) assert.equal(wishPrice(rodById(id)), null, id);
});

test('a wish needs a real rod and two different real enchants', () => {
  assert.deepEqual(checkWish({ rodId: 'mrfish', enchants: ['lucky', 'comet'] }), { ok: true });
  for (const enchants of [undefined, [], ['lucky'], ['lucky', 'lucky'], ['lucky', 'comet', 'swift'], ['lucky', 'nope'], ['lucky', 'toString']]) assert.equal(checkWish({ rodId: 'mrfish', enchants }).error, 'bad_enchants');
  for (const rodId of [undefined, 'nope', 'itzrod', 7]) assert.equal(checkWish({ rodId, enchants: ['lucky', 'comet'] }).error, 'bad_rod');
});

test('a v11 save upgrades with its enchant and mastery intact', () => {
  assert.equal(SAVE_VERSION, 12);
  const old = { ...defaults(), version: 11, level: 1, ownedRods: ['rusty'], enchants: { rusty: 'lucky' }, mastery: { rods: { rusty: { status: 'active', times: 0, quests: [] } }, streak: { n: 0, rod: null, best: 3 } } };
  delete old.newyear; delete old.wishEnchants; delete old.rodModes;
  const out = migrate(old);
  assert.equal(out.version, 12);
  assert.deepEqual(out.enchants, { rusty: 'lucky' });
  assert.equal(out.mastery.rods.rusty.status, 'active');
  assert.deepEqual(out.newyear, { gift: false, wish: null, asked: false, pending: null });
  assert.deepEqual(checkState(out), []);
});

test('given rods pass the save check only when the server gave them', () => {
  const base = { ...defaults(), ownedRods: ['rusty', 'firework2026', 'itzrod'] };
  assert.equal(checkState(base).length, 2);
  assert.deepEqual(checkState({ ...base, legit: { rods: ['firework2026', 'itzrod'], uids: [], fish: 0 } }), []);
});

test('wish enchants belong to the wished rod and nothing else', () => {
  const wish = { rodId: 'rusty', enchants: ['lucky', 'comet'] };
  assert.deepEqual(checkState({ ...defaults(), newyear: { gift: false, wish }, wishEnchants: { rusty: ['lucky', 'comet'] } }), []);
  assert.equal(checkState({ ...defaults(), wishEnchants: { rusty: ['lucky', 'comet'] } }).length, 1);
  assert.equal(checkState({ ...defaults(), newyear: { gift: false, wish }, wishEnchants: { rusty: ['lucky', 'divine'] } }).length, 1);
});

test('x5 luck is applied last', () => {
  const luck = (rod) => rodContext(rod, DAY, 'shore').luck;
  give({ ownedRods: ['rusty', 'firework2026'], rod: 'rusty' });
  forceBoost(false); assert.equal(luck(A.currentRod()), 2);
  forceBoost(true); assert.equal(luck(A.currentRod()), 10);
  A.equipRod('firework2026'); assert.equal(luck(A.currentRod()), 1250);
  assert.ok(A.setRodMode('firework2026', 'show')); assert.equal(luck(A.currentRod()), 4000);
  forceBoost(false); assert.equal(luck(A.currentRod()), 800);
});

test('the Firework rod: two modes with their own slots, lure and bar', () => {
  give({ ownedRods: ['rusty', 'firework2026'], rod: 'firework2026' });
  const calm = A.currentRod();
  assert.deepEqual([calm.mode, calm.slots, calm.lure, calm.effects.gust], ['calm', 3, 60, 2]);
  A.setRodMode('firework2026', 'show');
  const show = A.currentRod();
  assert.deepEqual([show.mode, show.slots, show.lure, show.effects.slowStart, show.effects.fireworks], ['show', 5, 42, 5, true]);
  assert.equal(rodById('firework2026').slots, 5); // what the server allows
  assert.equal(A.setRodMode('firework2026', 'nope'), false);
  assert.equal(A.setRodMode('rusty', 'show'), false);
});

test('a wish adds two enchants beside the normal one', () => {
  give({ ownedRods: ['rusty', 'mrfish'], rod: 'mrfish', enchants: { mrfish: 'lucky' }, wishEnchants: { mrfish: ['celestialluck', 'swift'] } });
  const rod = A.currentRod();
  assert.equal(rod.luck, 3000 * 1.25 * 2);
  assert.equal(rod.haste, 50 + 25);
});

test('admin rods: tagged catches, a sure mutation, instant bites, luck that stays a safe number', () => {
  assert.equal(rodById('itzrod').luck, 845749874985749);
  forceBoost(true);
  assert.ok(Number.isSafeInteger(rodContext(rodById('itzrod'), DAY, 'shore').luck));
  forceBoost(false);
  assert.ok(biteWait(rodById('banhammer')) < 0.5);
  give({ ownedRods: ['rusty', 'glitchcrown'], legit: { rods: ['glitchcrown'], uids: [], fish: 0 }, rod: 'glitchcrown' });
  for (let i = 0; i < 40; i++) {
    const got = A.recordCatch(fishById.cod, A.currentRod());
    assert.equal(got.item.admin, true);
    assert.ok(got.item.mutations.length >= 1);
  }
  assert.deepEqual(checkState(store.get()), []);
  give({});
  assert.equal(A.recordCatch(fishById.cod, A.currentRod()).item.admin, undefined);
});

test('the white bar doubles but never covers more than 60% of the track', () => {
  const cod = { tier: 0 };
  const plain = makeReelParams({ tier: 6 }, {}).barSize;
  assert.equal(makeReelParams({ tier: 6 }, { barMult: 2 }).barSize, plain * 2);
  assert.equal(makeReelParams(cod, { barMult: 2 }).barSize, BAR_CAP);
  const p = makeReelParams(cod, { barMult: 2, gust: 99 });
  assert.equal(barNow({ time: 1 }, p), BAR_CAP);
});

test('Show mode starts with half the bar for 5 seconds', () => {
  const p = makeReelParams({ tier: 6 }, { slowStart: 5, fireworks: true });
  assert.equal(barNow({ time: 4.9 }, p), p.barSize / 2);
  assert.equal(barNow({ time: 5 }, p), p.barSize);
});

function flyAt(y, progress) {
  const p = makeReelParams({ tier: 2 }, { fireworks: true });
  const s = { ...makeReelState(p, seeded(1)), grace: 0, progress, bar: 0.5, rocketIn: 99, rockets: [{ y, from: 1, age: FIREWORK.warn, hit: false }] };
  return stepReel(s, { ...p, fill: 0, drain: 0 }, false, 0.001);
}

test('a firework drops progress to 15% and never lower or higher', () => {
  assert.equal(flyAt(0.5, 0.8).progress, 0.15);
  assert.equal(flyAt(0.5, 0.1).progress, 0.1);
  assert.equal(flyAt(0.95, 0.8).progress, 0.8);
});

test('a firework can hit only once, and only after its warning', () => {
  const p = makeReelParams({ tier: 2 }, { fireworks: true });
  const still = { ...p, fill: 0, drain: 0 };
  let s = { ...makeReelState(p, seeded(1)), grace: 0, progress: 0.8, bar: 0.5, rocketIn: 99, rockets: [{ y: 0.5, from: 1, age: 0, hit: false }] };
  s = stepReel(s, still, false, FIREWORK.warn / 2);
  assert.equal(s.progress, 0.8);
});

test('every wave leaves a gap the bar fits in and can reach', () => {
  let waves = 0, most = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const rng = seeded(seed);
    for (const tier of [0, 3, 6]) {
      const p = makeReelParams({ tier }, { fireworks: true, slowStart: 5, barMult: seed % 2 ? 2 : 1 });
      let s = makeReelState(p, rng);
      let known = new Set();
      for (let i = 0; i < 60 * 25; i++) {
        const before = s.bar;
        s = stepReel(s, { ...p, drain: 0, fill: 0 }, rng() < 0.5, 1 / 60);
        const fresh = s.rockets.filter((r) => !known.has(r));
        if (fresh.length) { waves++; most = Math.max(most, fresh.length); assert.ok(canDodge(fresh.map((r) => r.y), before, p.barSize - 0.02), `seed ${seed} tier ${tier}`); }
        known = new Set(s.rockets);
      }
    }
  }
  assert.ok(waves > 2000 && most === 3, `${waves} waves, most ${most}`);
});

test('no rod or fish id is used twice', () => {
  for (const list of [rods, fish]) assert.equal(new Set(list.map((x) => x.id)).size, list.length);
});
