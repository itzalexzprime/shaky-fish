// node --test tools/test
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const { migrate, SAVE_VERSION, defaults } = await import('../../src/systems/store.js');
const { checkState } = await import('../../src/systems/integrity.js');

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
  assert.equal(SAVE_VERSION, 10);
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

test('a v9 save gains mastery and nullCash and keeps everything else', () => {
  const out = migrate({ ...v6(), version: 9 });
  assert.deepEqual(out.mastery, { rods: {}, streak: { n: 0, rod: null, best: 0 } });
  assert.equal(out.nullCash, 0);
  assert.equal(out.money, 123456789);
});

test('garbage mastery data from an old or odd save loads as a valid default', () => {
  const shapes = [null, 5, 'x', [], { rods: 5 }, { rods: { reef: null, rusty: 7 } }, { rods: {}, streak: { n: -3, rod: 9, best: 'z' } }];
  for (const mastery of shapes) {
    const out = migrate({ ...v6(), mastery });
    assert.equal(typeof out.mastery.rods, 'object');
    assert.ok(!Array.isArray(out.mastery.rods));
    for (const e of Object.values(out.mastery.rods)) assert.equal(typeof e, 'object');
    assert.ok(Number.isInteger(out.mastery.streak.n) && out.mastery.streak.n >= 0);
    assert.ok(Number.isInteger(out.mastery.streak.best) && out.mastery.streak.best >= 0);
  }
  assert.equal(migrate({ ...v6(), nullCash: -4 }).nullCash, 0);
  assert.equal(migrate({ ...v6(), nullCash: 'many' }).nullCash, 0);
});

test('a default v10 save passes the fair-play checks', () => {
  assert.deepEqual(checkState(defaults()), []);
});

test('the fair-play check flags a mastered rod with an impossible buff, and an unowned mastered rod', () => {
  const d = defaults();
  const base = { ...d, ownedRods: ['rusty', 'reef'], rod: 'reef', level: 30, ledger: { ...d.ledger, xp: 1e9, earned: 1e9 } };
  const mastered = (buff, rod = 'reef') => ({ ...base, mastery: { rods: { [rod]: { status: 'mastered', times: 1, seed: 1, quests: [], buff } }, streak: { n: 0, rod: null, best: 0 } } });
  assert.deepEqual(checkState(mastered({ kind: 'luck', mul: 1.5 })), []);
  assert.ok(checkState(mastered({ kind: 'luck', mul: 50 })).length > 0, 'luck far above 1.8 is impossible');
  assert.ok(checkState(mastered({ kind: 'nonsense' })).length > 0, 'unknown buff kind');
  assert.ok(checkState(mastered({ kind: 'luck', mul: 1.5 }, 'zeusrod')).length > 0, 'rod not owned');
});
