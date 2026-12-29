// node --test tools/test/two-devices.test.mjs
// Trades while two linked devices drift apart, and an old tab that writes over a new game.
import test from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map(), hears = [];
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
globalThis.addEventListener = (type, fn) => { if (type === 'storage') hears.push(fn); };
const { store, defaults, SAVE_VERSION } = await import('../../src/systems/store.ts');
const { signText, checkState } = await import('../../src/systems/integrity.ts');
let inbox = { deliveries: [], recent: [] }, refuse = false; // the fake server
globalThis.fetch = async (url) => {
  const u = String(url), no = refuse && /offer/.test(u);
  return { ok: !no, status: no ? 400 : 200, headers: new Map(), json: async () => (no ? { error: 'bad_fish' } : u.includes('/api/state') ? { species: {}, serverTime: Date.now(), feed: [], admin: null } : u.endsWith('/api/trades') ? { level: 1, trades: [], ...inbox } : { ok: true }) };
};
const trades = await import('../../src/online/trades.ts');
const net = await import('../../src/online/net.ts');
const identity = await import('../../src/online/identity.ts');
test.after(() => setTimeout(() => process.exit(0), 50)); // the network code keeps asking for news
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
// The real client code against a fake server. The player keeps the other device's game each time.
const packed = (fishId, kg) => ({ fishId, kg, size: null, mutations: [] });
const orcas = () => store.get().bag.filter((i) => i.fishId === 'orca').length;
const keepOther = (stale) => { const merged = mergeTrades(stale, store.get()); store.reset(); store.set(merged); };
const start = async (bag) => { store.reset(); store.set({ bag, nextUid: 50, username: 'Mira' }); refuse = false; inbox = { deliveries: [], recent: [] }; assert.ok(await online(), 'the fake server counts as online'); };
const online = async () => { await identity.ensureIdentity(); identity.setLocalName('Mira', true); await net.poll(); return net.canAct(); };
const arrives = async (d) => { inbox = { deliveries: [d], recent: [] }; await trades.refresh(true); inbox = { deliveries: [], recent: [d] }; };

test('declined, offered again, accepted: no copy comes back in the other game', async () => {
  await start([fish(3, 'orca', 4000)]);
  const stale = structuredClone(store.get());
  assert.equal((await trades.offer('F', [3], [])).ok, true);
  await arrives({ id: 1, why: 'declined', from: null, items: [packed('orca', 4000)] });
  const back = store.get().bag.find((i) => i.fishId === 'orca');
  assert.deepEqual([back.uid, back.delivery], [50, 1]);
  assert.equal((await trades.offer('F', [50], [])).ok, true);
  keepOther(stale); await trades.refresh(true);
  assert.equal(orcas(), 0);
  assert.equal(store.get().nextUid, 51);
});
test('declined only: exactly one fish in the other game', async () => {
  await start([fish(3, 'orca', 4000)]);
  const stale = structuredClone(store.get());
  await trades.offer('F', [3], []);
  await arrives({ id: 2, why: 'declined', from: null, items: [packed('orca', 4000)] });
  keepOther(stale); await trades.refresh(true); await trades.refresh(true);
  assert.equal(orcas(), 1);
  assert.deepEqual(checkState({ ...store.get(), stats: { ...store.get().stats, caught: 9 } }).filter((p) => /bag|fish/.test(p)), []);
});
test('two fish arrive and one is passed on: only the other one comes again', async () => {
  await start([]);
  const stale = structuredClone(store.get());
  await arrives({ id: 3, why: 'done', from: 'Ben', items: [packed('orca', 4000), packed('orca', 4000)] });
  assert.equal(orcas(), 2);
  await trades.offer('F', [store.get().bag[0].uid], []);
  keepOther(stale); await trades.refresh(true);
  assert.equal(orcas(), 1);
});
test('both devices received it and one passed it on: it is gone from both', async () => {
  await start([]);
  await arrives({ id: 4, why: 'done', from: 'Ben', items: [packed('orca', 4000)] });
  const stale = { ...structuredClone(store.get()), bag: store.get().bag.map((i) => ({ ...i, uid: 70 })), nextUid: 71 };
  await trades.offer('F', [store.get().bag[0].uid], []);
  keepOther(stale); await trades.refresh(true);
  assert.equal(orcas(), 0);
});
test('a refused fish comes home with a free number', async () => {
  await start([fish(5, 'cod', 2)]);
  store.set({ trades: { ...store.get().trades, out: { ['a'.repeat(24)]: { path: '/api/trades/offer', body: {}, items: [fish(5, 'orca', 4000)] } } } });
  refuse = true; await trades.refresh(true);
  const uids = store.get().bag.map((i) => i.uid);
  assert.deepEqual([orcas(), uids.length, new Set(uids).size], [1, 2, 2]);
});

// Last, because it leaves the store frozen.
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
