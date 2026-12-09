// node --test tools/test
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const { migrate, SAVE_VERSION } = await import('../../src/systems/store.js');

// A save shaped like game v4c (save version 6), with progress in every area.
const v6 = () => ({
  version: 6, money: 123456789, xp: 4000, level: 20, ownedRods: ['rusty', 'bamboo', 'coral', 'reef', 'wetnoodle'], rod: 'reef',
  location: 'frost', zone: 'far', bag: [{ uid: 5, fishId: 'cod', kg: 3, size: null, mutations: ['golden'], price: 160 }],
  book: { cod: { caught: 4, bestKg: 5, mutations: ['golden'] } }, nextUid: 9, boats: ['rowboat'], boat: 'rowboat', bait: { worm: 2, shiny: 1, golden: 0 },
  stats: { caught: 77, sold: 5000 }, visited: ['shore', 'frost'], quests: { b1: { claimed: true } }, achievements: { firstCatch: 1700000000000 },
  titles: ['Newcomer'], title: 'Newcomer', skins: [], relics: { pebble: 2 }, enchants: {}, online: { bestWeek: null, rarest: null, claimedBoss: [], claimedWeeks: [], titanFights: 0 },
});

test('a v6 save upgrades without losing a level, money, rods, fish or quests', () => {
  const before = v6();
  const out = migrate(before);
  assert.equal(out.version, SAVE_VERSION);
  assert.equal(SAVE_VERSION, 7);
  assert.ok(out.level >= before.level, 'level never drops');
  assert.equal(out.money, before.money);
  assert.deepEqual(out.ownedRods, before.ownedRods);
  assert.equal(out.rod, 'reef');
  assert.deepEqual(out.bag, before.bag);
  assert.deepEqual(out.book, before.book);
  assert.deepEqual(out.quests, before.quests);
  assert.deepEqual(out.achievements, before.achievements);
  assert.deepEqual(out.relics, before.relics);
  assert.equal(out.stats.caught, 77);
});

test('XP that is now worth more levels is granted, never removed', () => {
  const out = migrate({ ...v6(), level: 3, xp: 99999 });
  assert.ok(out.level > 3);
  assert.ok(out.xp >= 0);
});

test('odd or missing XP values do not crash or lower the level', () => {
  for (const bad of [undefined, null, NaN, -5, 'abc']) {
    const out = migrate({ ...v6(), xp: bad });
    assert.equal(out.level, 20);
    assert.ok(Number.isFinite(out.xp) && out.xp >= 0);
  }
});

test('migrating twice changes nothing more', () => {
  const once = migrate(v6());
  assert.deepEqual(migrate(once), once);
});

test('a max-level save stays at the cap', () => {
  const out = migrate({ ...v6(), level: 1000, xp: 0 });
  assert.equal(out.level, 1000);
});
