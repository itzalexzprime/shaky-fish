// node --test tools/test/fun.test.mjs
// Surprises after a catch, and the chest every ten levels.
import test from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const { store, defaults, migrate } = await import('../../src/systems/store.js');
const { checkState } = await import('../../src/systems/integrity.js');
const { fishById } = await import('../../src/data/fish.js');
const { rodById } = await import('../../src/data/rods.js');
const S = await import('../../src/systems/surprises.js');
const { recordCatch } = await import('../../src/systems/actions.js');
const { openChests } = await import('../../src/systems/chests.js');
const { totalXp } = await import('../../src/systems/xp.js');

const seq = (...v) => { let i = 0; return () => v[i++ % v.length]; };
const fresh = () => store.set({ ...defaults() });
const catchOne = (id = 'cod') => { const f = fishById[id]; return { f, ...recordCatch(f, rodById("rusty")) }; };
const anyFish = Object.values(fishById);

test('a surprise comes about every fifth catch and never twice in a row', () => {
  const s = S.createSurprises();
  const f = anyFish.find((x) => x.tier === 1);
  let last = -9, n = 0;
  for (let i = 0; i < 40000; i++) {
    const kind = s.next({ f, item: { uid: 1 }, caught: 100 });
    if (kind === 'frenzy') while (s.takeFrenzy()) { /* use the three casts up */ }
    if (kind) { assert.ok(i - last > 1, 'twice in a row'); last = i; n += 1; }
  }
  const every = 40000 / n;
  assert.ok(every > 4.5 && every < 5.5, `every ${every}`);
});

test('no surprise on a global fish, or in the first few catches of a new player', () => {
  const s = S.createSurprises(() => 0);
  const f = anyFish.find((x) => x.tier === 1);
  for (let i = 0; i < 20; i++) assert.equal(s.next({ f, item: {}, caught: 100, global: true }), null);
  for (let i = 0; i < 20; i++) assert.equal(s.next({ f, item: {}, caught: 2 }), null);
});

test('Exotic, Secret, NULL and tagged fish are never put at risk', () => {
  const common = anyFish.find((x) => x.tier === 1), exotic = anyFish.find((x) => x.tier === 6 && !x.secret), secret = anyFish.find((x) => x.secret);
  for (const [f, item] of [[exotic, {}], [secret, {}], [common, { nullFish: true }], [common, { admin: true }]]) {
    assert.ok(f);
    for (let r = 0; r < 1; r += 0.05) {
      const s = S.createSurprises(seq(0, r));
      s.next({ f, item, caught: 100 });
      assert.ok([null, 'frenzy'].includes(s.next({ f, item, caught: 100 })));
    }
  }
});

test('a frenzy lasts exactly three casts', () => {
  const s = S.createSurprises(() => 0);
  s.startFrenzy();
  assert.deepEqual([s.takeFrenzy(), s.takeFrenzy(), s.takeFrenzy(), s.takeFrenzy()], [3, 2, 1, 0]);
});

test('double or nothing: a win pays the fish and its XP again, the save stays valid', () => {
  fresh();
  const c = catchOne();
  const before = store.get();
  S.winDouble(c);
  const s = store.get();
  assert.equal(s.money - before.money, c.item.price);
  assert.equal(totalXp(s.level, s.xp) - totalXp(before.level, before.xp), c.xpGain);
  assert.equal(s.bag.length, 1);
  assert.deepEqual(checkState(s), []);
});

test('double or nothing: a loss only takes the fish, the catch still counts', () => {
  fresh();
  const c = catchOne();
  S.loseFish(c.item.uid);
  const s = store.get();
  assert.equal(s.bag.length, 0);
  assert.equal(s.stats.caught, 1);
  assert.equal(s.book[c.f.id].caught, 1);
  assert.ok(totalXp(s.level, s.xp) > 0);
  assert.deepEqual(checkState(s), []);
});

test('nothing is paid for a fish that is no longer in the bag', () => {
  fresh();
  const c = catchOne();
  S.loseFish(c.item.uid);
  const money = store.get().money;
  assert.equal(S.winDouble(c).money, 0);
  assert.equal(S.saveFromGull(c).money, 0);
  assert.equal(store.get().money, money);
});

test('the gull brings the fish back with half its price on top', () => {
  fresh();
  const c = catchOne();
  assert.equal(S.saveFromGull(c).money, Math.max(1, Math.round(c.item.price / 2)));
  assert.equal(store.get().bag.length, 1);
  assert.deepEqual(checkState(store.get()), []);
});

test('a chest opens at every tenth level, once', () => {
  fresh();
  assert.equal(openChests(), null);
  store.set({ level: 10, xp: 0 });
  const c = openChests(seq(0.5));
  assert.deepEqual(c.levels, [10]);
  assert.ok(c.money > 0 && Object.keys(c.bait).length && Object.keys(c.relics).length === 1);
  assert.equal(store.get().money, c.money);
  assert.equal(openChests(), null);
  store.set({ level: 34, xp: 0 });
  assert.deepEqual(openChests().levels, [20, 30]);
  assert.deepEqual(checkState({ ...store.get(), ledger: { ...store.get().ledger, xp: totalXp(34, 0) } }), []);
});

test('a chest can hold an enchant, but never replaces one the rod already has', () => {
  fresh();
  store.set({ level: 10 });
  const c = openChests(() => 0);
  assert.equal(c.enchant.rodId, 'rusty');
  assert.equal(store.get().enchants.rusty, c.enchant.id);
  store.set({ level: 20 });
  assert.equal(openChests(() => 0).enchant, null);
  assert.equal(store.get().enchants.rusty, c.enchant.id);
});

test('an existing player gets only the chests that are still ahead', () => {
  const old = { ...defaults(), version: 11, level: 57, xp: 0 };
  delete old.chestLevel;
  assert.equal(migrate(old).chestLevel, 50);
  assert.equal(migrate({ ...defaults(), chestLevel: 20, level: 57 }).chestLevel, 20);
  assert.equal(migrate({}).chestLevel, 0);
});
