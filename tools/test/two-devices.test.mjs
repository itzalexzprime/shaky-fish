// node --test tools/test/two-devices.test.mjs
// Trades while two linked devices drift apart, and an old tab that writes over a new game.
import test from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map(), hears = [];
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
globalThis.addEventListener = (type, fn) => { if (type === 'storage') hears.push(fn); };
const { store, defaults, SAVE_VERSION } = await import('../../src/systems/store.ts');
const { signText, checkState } = await import('../../src/systems/integrity.ts');
const { mergeTrades, withMyTrades } = await import('../../src/online/cloud.ts');

const fish = (uid, fishId = 'cod', kg = 5) => ({ uid, fishId, kg, size: null, mutations: [], price: 20 });
const save = (bag, trades = {}) => ({ ...defaults(), bag, nextUid: 50, trades: { out: {}, got: [], sent: [], ...trades } });
const sent = (f) => ({ uid: f.uid, fishId: f.fishId, kg: f.kg });

test('a fish the other device traded away does not stay as a copy, whichever game is kept', () => {
  const orca = fish(3, 'orca', 4000), cod = fish(1);
  const traded = save([cod], { sent: [sent(orca)] }), stale = save([cod, orca, fish(4)]);
  assert.deepEqual(mergeTrades(stale, traded).bag.map((i) => i.uid), [1, 4]);
  assert.deepEqual(mergeTrades(traded, stale).bag.map((i) => i.uid), [1]);
});
test('a different fish that happens to have the same number stays', () => {
  const kept = save([fish(3, 'trout', 2)]);
  assert.equal(mergeTrades(kept, save([], { sent: [{ uid: 3, fishId: 'orca', kg: 4000 }] })).bag.length, 1);
});
test('a request still under way goes on from the kept game, so its fish cannot vanish', () => {
  const out = { abc: { path: '/x', body: {}, items: [fish(7)] } };
  const m = mergeTrades(save([fish(7)]), save([], { out, sent: [sent(fish(7))] }));
  assert.deepEqual([m.bag.length, Object.keys(m.trades.out)], [0, ['abc']]);
});
test('what the kept game never received is not marked as received, so the server sends it again', () => {
  assert.deepEqual(mergeTrades(save([], { got: [1] }), save([], { got: [1, 2] })).trades.got, [1]);
});
test('the other device\'s game gets a valid new seal when something was merged in', () => {
  store.reset(); store.set({ trades: { out: {}, got: [], sent: [sent(fish(3, 'orca', 4000))] } });
  const text = JSON.stringify(save([fish(1), fish(3, 'orca', 4000)])), r = withMyTrades({ save: text, sig: signText(text), rev: 4 });
  assert.equal(signText(r.save), r.sig);
  assert.deepEqual(JSON.parse(r.save).bag.map((i) => i.uid), [1]);
  assert.deepEqual(checkState({ ...JSON.parse(r.save), stats: { ...defaults().stats, caught: 9 } }).filter((p) => /seal|bag/.test(p)), []);
});
test('an old game left open in another tab cannot put its old save in place of the new one', () => {
  store.reset(); store.set({ money: 777 }); store.flush();
  const key = [...mem.keys()].find((k) => mem.get(k).includes('"money":777'));
  const old = JSON.stringify({ version: 9, money: 1 });
  mem.set(key, old); hears.forEach((fn) => fn({ key, newValue: old }));
  assert.equal(JSON.parse(mem.get(key)).money, 777);
  assert.equal(store.isFrozen(), false);
  const same = JSON.stringify({ version: SAVE_VERSION, money: 2 });
  hears.forEach((fn) => fn({ key, newValue: same }));
  assert.equal(store.isFrozen(), true, 'a tab with this version still takes over');
});
