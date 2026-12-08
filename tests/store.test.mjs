import test from 'node:test';
import assert from 'node:assert/strict';
import { installStorage } from './helpers.mjs';

installStorage();
const { store, migrate, defaults, SAVE_VERSION } = await import('../src/systems/store.js');
const A = await import('../src/systems/actions.js');
const { fish, fishById } = await import('../src/data/fish.js');
const { rodById } = await import('../src/data/rods.js');
const { balance } = await import('../src/data/balance.js');
const fresh = (initial = {}) => { installStorage(initial); store.reload(); };

const V1_SAVE = { money: 1234, xp: 55, level: 9, ownedRods: ['rusty', 'bamboo'], rod: 'bamboo',
  bag: [{ uid: 3, fishId: 'cod', kg: 2.5, mutations: ['golden'], price: 160 }],
  book: { cod: { caught: 4, bestKg: 6.1, mutations: ['golden'] }, trout: { caught: 1, bestKg: 1.2, mutations: [] } }, nextUid: 9 };

test('an old v1 save (no version field) loads and migrates without losing anything', async () => {
  fresh({ 'shakyfish.save.v1': JSON.stringify(V1_SAVE) });
  const s = store.get();
  assert.equal(s.version, SAVE_VERSION);
  assert.equal(s.location, 'shore');
  assert.equal(s.money, 1234); assert.equal(s.level, 9); assert.equal(s.rod, 'bamboo');
  assert.deepEqual(s.ownedRods, ['rusty', 'bamboo']);
  assert.equal(s.bag.length, 1); assert.equal(s.book.cod.caught, 4); assert.equal(s.nextUid, 9);
  assert.equal(JSON.parse(localStorage.getItem('shakyfish.save.v1')).version, SAVE_VERSION, 'migrated save is written back');
});

test('migrate handles broken or odd data safely', async () => {
  assert.deepEqual(migrate(null), defaults());
  assert.deepEqual(migrate('nope'), defaults());
  const odd = migrate({ rod: 'missing', ownedRods: ['rusty'], bag: 'x', book: null });
  assert.equal(odd.rod, 'rusty'); assert.deepEqual(odd.bag, []); assert.deepEqual(odd.book, {});
});

test('a corrupted save falls back to a fresh start instead of crashing', async () => {
  fresh({ 'shakyfish.save.v1': '{not json' });
  assert.equal(store.get().money, 0);
});

test('selling, buying, levels and rod gates work on a migrated save', async () => {
  fresh({ 'shakyfish.save.v1': JSON.stringify(V1_SAVE) });
  assert.equal(A.sellOne(3), 160);
  assert.equal(store.get().money, 1234 + 160);
  assert.equal(A.buyRod('driftwood').ok, true, 'level 9 and enough money');
  assert.equal(A.buyRod('stormcaller').ok, false);
  assert.match(A.buyRod('stormcaller').reason, /level 50/);
  store.set({ level: 50, money: 10 });
  assert.match(A.buyRod('stormcaller').reason, /Not enough/);
  store.set({ money: 40000 });
  assert.equal(A.buyRod('stormcaller').ok, true);
  assert.equal(store.get().money, 0);
  assert.equal(A.buyRod('stormcaller').ok, false, 'cannot buy twice');
});

test('Ghostline cannot be bought and unlocks after 50 different fish types', async () => {
  fresh();
  store.set({ level: 300, money: 1e12 });
  assert.equal(A.buyRod('ghostline').ok, false);
  assert.match(A.buyRod('ghostline').reason, /50 different fish types \(0\/50\)/);
  for (const f of fish.slice(0, 49)) A.recordCatch(f, rodById('rusty'));
  assert.equal(store.get().ownedRods.includes('ghostline'), false);
  const res = A.recordCatch(fish[49], rodById('rusty'));
  assert.equal(store.get().ownedRods.includes('ghostline'), true);
  assert.equal(res.unlockedRods[0].id, 'ghostline');
  assert.equal(store.get().money, 1e12, 'it was free');
});

test('catching a fish records weight, book entry and XP', async () => {
  fresh();
  const r = A.recordCatch(fishById.cod, rodById('rusty'));
  assert.equal(r.firstCatch, true);
  assert.equal(store.get().bag.length, 1);
  assert.equal(store.get().book.cod.caught, 1);
  const k = store.get().bag[0].kg;
  assert.ok(k >= 0.8 && k <= 12);
});

test('the level cap is 1000 and the XP curve is sane', async () => {
  assert.equal(balance.xp.maxLevel, 1000);
  let prev = 0;
  for (const l of [1, 10, 50, 100, 200, 299, 450, 599]) { const x = A.xpForNext(l); assert.ok(x > prev); prev = x; }
});

const V2_SAVE = { version: 2, money: 999, xp: 5, level: 40, ownedRods: ['rusty', 'bamboo', 'stormcaller'], rod: 'stormcaller', location: 'frost',
  bag: [{ uid: 3, fishId: 'cod', kg: 2.5, mutations: ['electric'], price: 200 }],
  book: { cod: { caught: 4, bestKg: 6.1, mutations: ['electric'] }, frostperch: { caught: 6, bestKg: 1.1, mutations: [] } }, nextUid: 9 };

test('an old v2 save migrates to v3 and keeps everything, adding the new fields', () => {
  fresh({ 'shakyfish.save.v1': JSON.stringify(V2_SAVE) });
  const s = store.get();
  assert.equal(s.version, 6);
  assert.equal(s.location, 'frost'); assert.equal(s.money, 999); assert.equal(s.level, 40); assert.equal(s.rod, 'stormcaller');
  assert.deepEqual(s.ownedRods, ['rusty', 'bamboo', 'stormcaller']);
  assert.equal(s.bag[0].fishId, 'cod'); assert.equal(s.book.frostperch.caught, 6);
  assert.equal(s.zone, 'near'); assert.deepEqual(s.boats, []); assert.equal(s.stats.caught, 10, 'catch count is rebuilt from the book');
  assert.ok(s.visited.includes('frost')); assert.deepEqual(s.quests, {}); assert.deepEqual(s.shelf, []);
  assert.deepEqual(s.daily, { last: null, streak: 0 });
  assert.equal(JSON.parse(localStorage.getItem('shakyfish.save.v1')).version, 6);
});

test('old bag items without a size or kind still sell and still show', () => {
  fresh({ 'shakyfish.save.v1': JSON.stringify(V2_SAVE) });
  assert.equal(A.sellOne(3), 200);
  assert.equal(store.get().stats.sold, 200);
});

test('a v1 save also reaches v3 in one go', () => {
  fresh({ 'shakyfish.save.v1': JSON.stringify(V1_SAVE) });
  const s = store.get();
  assert.equal(s.version, 6); assert.equal(s.stats.caught, 5); assert.equal(s.location, 'shore'); assert.deepEqual(s.visited, ['shore']);
});

test('odd v3 data (wrong types, missing boat) is repaired instead of crashing', () => {
  const odd = migrate({ version: 3, boats: 'x', boat: 'rowboat', zone: 'far', skins: ['storm'], skin: 'cosmic', stats: null, daily: 5, quests: [] });
  assert.equal(odd.boat, null); assert.equal(odd.zone, 'near'); assert.equal(odd.skin, null);
  assert.equal(odd.stats.caught, 0); assert.deepEqual(odd.daily, { last: null, streak: 0 }); assert.deepEqual(odd.quests, {});
});

test('a v3 save (before the online world) gains the v4 fields and keeps everything', () => {
  fresh({ 'shakyfish.save.v1': JSON.stringify({ version: 3, money: 777, level: 33, location: 'murk', zone: 'far', boats: ['rowboat'], boat: 'rowboat', titles: ['Newcomer'], quests: { b1: { claimed: true } }, stats: { caught: 40 } }) });
  const s = store.get();
  assert.equal(s.version, 6);
  assert.equal(s.money, 777); assert.equal(s.location, 'murk'); assert.equal(s.zone, 'far'); assert.deepEqual(s.titles, ['Newcomer']);
  assert.equal(s.stats.caught, 40); assert.ok(s.quests.b1.claimed);
  assert.equal(s.spot, null); assert.deepEqual(s.friends, []); assert.deepEqual(s.materials, { titanScale: 0, abyssPearl: 0, krakenInk: 0, orcaTooth: 0, megalodonTooth: 0, narwhalTusk: 0 });
  assert.deepEqual(s.online, { bestWeek: null, rarest: null, claimedBoss: [], claimedWeeks: [], titanFights: 0 });
});

test('v4 odd data is repaired: bad friends, materials and a spot without a boat', () => {
  const odd = migrate({ version: 4, friends: 'x', materials: [], online: { claimedBoss: 'y' }, zone: 'near', spot: 'kelp-shoals' });
  assert.deepEqual(odd.friends, []); assert.deepEqual(odd.materials, { titanScale: 0, abyssPearl: 0, krakenInk: 0, orcaTooth: 0, megalodonTooth: 0, narwhalTusk: 0 }); assert.deepEqual(odd.online.claimedBoss, []);
  assert.equal(odd.spot, null);
});

test('a v4 save (online world) gains the v5 fields: unlocked places and the colossal count', () => {
  fresh({ 'shakyfish.save.v1': JSON.stringify({ version: 4, money: 5, level: 120, location: 'frost', stats: { caught: 9, giants: 2 }, online: { bestWeek: null, claimedBoss: [1] }, friends: [{ id: 'ABCDEFGHJKLM', name: 'Pal' }] }) });
  const s = store.get();
  assert.equal(s.version, 6); assert.equal(s.level, 120); assert.equal(s.location, 'frost');
  assert.deepEqual(s.unlocked, []); assert.equal(s.stats.colossal, 0); assert.equal(s.stats.giants, 2);
  assert.deepEqual(s.online.claimedBoss, [1]); assert.equal(s.friends.length, 1);
  assert.deepEqual(migrate({ version: 5, unlocked: 'oops' }).unlocked, []);
});
