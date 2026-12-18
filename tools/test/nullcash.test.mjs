// node --test tools/test/nullcash.test.mjs
// The NULL biome in the game's own code: save v11, N$, NULL fish, the shop rules and the fair-play checks. No server needed.
import test from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };

const { store, migrate, SAVE_VERSION, defaults } = await import('../../src/systems/store.js');
const { checkState } = await import('../../src/systems/integrity.js');
const nb = await import('../../src/systems/nullbiome.js');
const A = await import('../../src/systems/actions.js');
const { fishById } = await import('../../src/data/fish.js');
const { rods, rodById } = await import('../../src/data/rods.js');
const { baits } = await import('../../src/data/bait.js');
const { locationById } = await import('../../src/data/locations.js');
const { NULLB, nullValue } = await import('../../shared/null.js');

const MIN = 60000;
const live = (over = {}) => ({ runId: 'n1', startTime: Date.now() - MIN, endTime: Date.now() + 60 * MIN, active: true, ...over });
const open = (over) => nb.sync(live(over), Date.now());
const close = () => nb.sync(null, Date.now());
const nullFish = (uid, id = 'glitchperch', price = fishById[id].price) => ({ uid, fishId: id, kg: 50, size: null, mutations: [], price, nullFish: true });
const reset = (patch = {}) => { store.reset(); close(); store.set({ level: 1, ...patch }); };

test('the save is version 11 and a v10 save upgrades without losing anything', () => {
  assert.equal(SAVE_VERSION, 11);
  const out = migrate({ version: 10, money: 700, level: 12, xp: 1, ownedRods: ['rusty', 'bamboo'], rod: 'bamboo', nullCash: 0, mastery: { rods: {}, streak: { n: 0, rod: null, best: 0 } } });
  assert.equal(out.version, 11);
  assert.equal(out.money, 700);
  assert.deepEqual(out.ownedRods, ['rusty', 'bamboo']);
  assert.equal(out.nullb, null);
  assert.equal(out.ledger.nullEarned, 0);
  assert.equal(defaults().nullb, null);
});

test('junk in nullb or nullCash is cleaned, never thrown on', () => {
  const out = migrate({ version: 10, nullb: 'x', nullCash: -5 });
  assert.equal(out.nullb, null);
  assert.equal(out.nullCash, 0);
  assert.equal(migrate({ version: 10, nullb: { runId: 'a', endTime: 5, startTime: 1, active: true, offset: 0, seen: 0 } }).nullb.runId, 'a');
});

test('N$ earned goes in the ledger, spending does not', () => {
  reset();
  store.set({ nullCash: 500 });
  assert.equal(store.get().ledger.nullEarned, 500);
  store.set({ nullCash: 200 });
  assert.equal(store.get().ledger.nullEarned, 500);
  store.set({ nullCash: 260 });
  assert.equal(store.get().ledger.nullEarned, 560);
});

test('fair play: more N$ than was ever earned is flagged', () => {
  const s = { ...defaults(), nullCash: 100, ledger: { ...defaults().ledger, nullEarned: 100 } };
  assert.deepEqual(checkState(s), []);
  assert.ok(checkState({ ...s, nullCash: 5000 }).some((p) => /N\$/.test(p)));
});

test('fair play: a NULL-shop rod needs the N$ to have been earned, at any level', () => {
  const price = rodById('glitchrod').nullPrice;
  const s = { ...defaults(), ownedRods: ['rusty', 'glitchrod'], ledger: { ...defaults().ledger, nullEarned: price } };
  assert.deepEqual(checkState(s), [], 'level 1 is fine');
  assert.ok(checkState({ ...s, ledger: { ...s.ledger, nullEarned: price - 1 } }).some((p) => /glitchrod/.test(p)));
});

test('fair play: a NULL fish must be a fish that lives in the biome, with its real price', () => {
  const ok = { ...defaults(), nextUid: 5, bag: [nullFish(1)] };
  ok.ledger = { ...ok.ledger, trustedUid: 0 };
  assert.deepEqual(checkState(ok), []);
  assert.ok(checkState({ ...ok, bag: [{ ...nullFish(1, 'cod', 20), fishId: 'cod' }] }).some((p) => /NULL fish/.test(p)));
  assert.ok(checkState({ ...ok, bag: [nullFish(1, 'glitchperch', 1)] }).some((p) => /wrong price/.test(p)));
});

test('the NULL fish: 5 Legendary and 3 Mythic, none Exotic, all only here, all with a spawn weight', () => {
  const here = Object.values(fishById).filter((f) => f.loc.includes('null'));
  assert.equal(here.length, 8);
  assert.equal(here.filter((f) => f.tier === 4).length, 5);
  assert.equal(here.filter((f) => f.tier === 5).length, 3);
  assert.ok(here.every((f) => f.loc.length === 1 && f.w > 0 && f.tier >= 4 && f.tier <= 5));
});

test('the place: id null, a biome and not a Christmas place, any level', () => {
  const loc = locationById('null');
  assert.equal(loc.id, NULLB.location);
  assert.equal(loc.biome, 'null');
  assert.ok(!loc.eventOnly, 'eventOnly belongs to Christmas and would close it with the event');
  assert.equal(loc.requires.level, undefined);
});

test('the shop sells many rods at any level, in N$, and three baits', () => {
  const shop = rods.filter((r) => r.shop === 'null');
  assert.ok(shop.length >= 8);
  assert.ok(shop.every((r) => r.nullPrice > 0 && r.price === 0));
  assert.equal(new Set(shop.map((r) => r.id)).size, shop.length);
  assert.equal(baits.filter((b) => b.shop === 'null').length, 3);
});

test('the clock: open while the run is live, closed after, and the device clock cannot extend it', () => {
  reset();
  assert.equal(nb.isOpen(), false);
  open();
  assert.equal(nb.isOpen(), true);
  assert.equal(nb.closingSoon(), false);
  const realNow = Date.now;
  try {
    Date.now = () => realNow() - 3 * 3600000; // turn the clock back
    assert.equal(nb.isOpen(), true, 'still the same run');
    Date.now = () => realNow() + 2 * 3600000; // and forward
    assert.equal(nb.isOpen(), false, 'it ended on time');
  } finally { Date.now = realNow; }
  close();
  assert.equal(store.get().nullb, null);
});

test('closing soon starts five minutes before the end', () => {
  reset();
  open({ endTime: Date.now() + 4 * MIN });
  assert.equal(nb.closingSoon(), true);
  assert.ok(nb.msLeft() <= 4 * MIN);
  close();
});

test('travel: closed, the NULL is shut; open, anyone can go (level 1)', () => {
  reset();
  assert.equal(A.locationAccess(locationById('null')).ok, false);
  assert.equal(A.travelTo('null').ok, false);
  open();
  assert.equal(A.locationAccess(locationById('null')).ok, true);
  assert.equal(A.travelTo('null').ok, true);
  assert.equal(store.get().location, 'null');
  close();
});

test('catching: fish caught in the NULL are tagged, fish caught elsewhere are not', () => {
  reset();
  open();
  A.travelTo('null');
  const rod = A.currentRod();
  const here = A.recordCatch(fishById.glitchperch, rod).item;
  assert.equal(here.nullFish, true);
  store.set({ location: 'shore' });
  const there = A.recordCatch(fishById.cod, rod).item;
  assert.equal(there.nullFish, undefined);
  close();
});

test('selling: NULL fish pay N$ only inside the open biome; normal fish still pay D there; sell-all never mixes them', () => {
  reset({ bag: [nullFish(1), nullFish(2, 'kernelpanicshark'), { uid: 3, fishId: 'cod', kg: 2, size: null, mutations: [], price: 20 }], nextUid: 4 });
  open();
  A.travelTo('null');
  assert.equal(A.sellAll(), 20, 'sell all pays D for the cod only');
  assert.equal(store.get().bag.length, 2);
  assert.equal(store.get().money, 20);
  assert.equal(A.sellOne(1), 0, 'a NULL fish cannot be sold for D');
  const paid = A.sellNullAll();
  assert.equal(paid, 42 + 230);
  assert.equal(store.get().nullCash, 272);
  assert.equal(store.get().bag.length, 0);
  assert.equal(store.get().stats.sold, 20, 'N$ is not D');
  close();
});

test('selling NULL fish outside the biome is refused (they wait in the bag)', () => {
  reset({ bag: [nullFish(1)], nextUid: 2 });
  open();
  assert.equal(store.get().location, 'shore');
  assert.equal(A.sellNullOne(1), 0);
  assert.equal(store.get().bag.length, 1);
  close();
});

test('closing: NULL fish left in the bag are converted to N$ by the same rule', () => {
  reset({ bag: [nullFish(1), nullFish(2, 'bluescreenjelly'), { uid: 3, fishId: 'cod', kg: 2, size: null, mutations: [], price: 20 }], nextUid: 4 });
  open();
  nb.tick();
  assert.equal(store.get().bag.length, 3, 'nothing changes while it is open');
  close();
  nb.tick();
  assert.equal(store.get().nullCash, nullValue({ price: 42000 }) + nullValue({ price: 215000 }));
  assert.deepEqual(store.get().bag.map((i) => i.uid), [3], 'normal fish stay, for D');
});

test('the shop: rods and baits cost N$, only in the open biome, at level 1; the money can never go below zero', () => {
  reset({ nullCash: 2000 });
  const rod = rodById('staticstick');
  assert.equal(A.rodAccess(rod).ok, false, 'closed');
  open();
  assert.equal(A.rodAccess(rod).ok, false, 'not standing in it');
  A.travelTo('null');
  assert.equal(A.rodAccess(rod).ok, true);
  assert.equal(A.rodAccess(rodById('nullscepter')).kind, 'money');
  assert.equal(A.buyRod('staticstick').ok, true);
  assert.equal(store.get().nullCash, 500);
  assert.equal(store.get().money, 0, 'no D was spent');
  assert.ok(store.get().ownedRods.includes('staticstick'));
  assert.equal(A.buyRod('staticstick').ok, false, 'already owned');
  assert.equal(A.buyBait('nullworm').ok, true);
  assert.equal(store.get().bait.nullworm, 10);
  assert.equal(store.get().nullCash, 400);
  assert.equal(A.buyBait('voidpearl').ok, false, 'not enough N$');
  close();
});

test('the NULL relic: one, for N$, only in the biome', () => {
  reset({ nullCash: 60000 });
  assert.equal(A.buyRelic('nullrelic').ok, false, 'closed');
  open(); A.travelTo('null');
  assert.equal(A.buyRelic('nullrelic').ok, true);
  assert.equal(store.get().relics.nullrelic, 1);
  assert.equal(store.get().nullCash, 35000);
  assert.equal(A.buyRelic('nullrelic').ok, false, 'only one');
  close();
});

test('the Christmas baits and rods still work the old way (D, in Frozen Spikes)', () => {
  reset({ money: 5000 });
  assert.equal(A.buyBait('candycanebait').ok, false);
  assert.equal(A.rodAccess(rodById('iciclerod')).kind, 'locked');
});

test('a secret turtle that bites inside the NULL is not a NULL fish, and the save stays clean', () => {
  reset();
  open();
  A.travelTo('null');
  const item = A.recordCatch(fishById.sashaturtle, A.currentRod()).item;
  assert.equal(item.nullFish, undefined);
  assert.deepEqual(checkState(store.get()), []);
  close();
});
