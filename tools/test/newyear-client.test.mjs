// node --test tools/test/newyear-client.test.mjs
// How the game puts the server's gift and wish answers into the save. No server needed.
import test from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
let reply = null; // what the fake server answers next: { status, body } or 'down'
const asked = [];
globalThis.fetch = async (url, opts) => {
  asked.push({ url: String(url), body: opts.body ? JSON.parse(opts.body) : null });
  if (reply === 'down') throw new Error('no connection');
  return { ok: reply.status === 200, status: reply.status, headers: new Map(), json: async () => reply.body };
};

const { NEWYEAR } = await import('../../shared/newyear.ts');
const { store } = await import('../../src/systems/store.ts');
const { checkState } = await import('../../src/systems/integrity.ts');
const ny = await import('../../src/online/newyear.ts');
const { rodById } = await import('../../src/data/rods.ts');
const { equipRod, currentRod } = await import('../../src/systems/actions.ts');

const PRICE = rodById('mrfish').price;
const reset = (patch = {}) => { store.reset(); store.set(patch); asked.length = 0; };
const ok = (body) => { reply = { status: 200, body: { ok: true, ...body } }; };

test('the gift lands once, however often the answer arrives', async () => {
  reset();
  ok({ gift: NEWYEAR.gift });
  assert.equal((await ny.claimGift()).applied, true);
  assert.equal((await ny.claimGift()).applied, false);
  const s = store.get();
  assert.equal(s.money, 300000);
  assert.deepEqual(s.ownedRods, ['rusty', 'firework2026']);
  assert.ok(s.titles.includes('2026'));
  assert.deepEqual(checkState(s), []);
});

test('no connection: nothing changes, and it can be asked for again', async () => {
  reset({ money: 2e9 });
  reply = 'down';
  assert.equal((await ny.claimGift()).ok, false);
  assert.equal((await ny.makeWish('mrfish', ['lucky', 'comet'])).ok, false);
  assert.equal(store.get().money, 2e9);
  assert.deepEqual([store.get().newyear.gift, store.get().newyear.wish], [false, null]);
  ok({ gift: NEWYEAR.gift });
  assert.equal((await ny.claimGift()).applied, true);
});

test('a refusal takes no D', async () => {
  reset({ money: 2e9 });
  reply = { status: 409, body: { error: 'closed' } };
  const r = await ny.makeWish('mrfish', ['lucky', 'comet']);
  assert.deepEqual([r.ok, r.reason, store.get().money], [false, 'This has ended.', 2e9]);
});

test('a wish ignores the level, takes the price once and works straight away', async () => {
  reset({ money: PRICE + 5 });
  ok({ wish: { rodId: 'mrfish', enchants: ['lucky', 'comet'] } });
  assert.equal((await ny.makeWish('mrfish', ['lucky', 'comet'])).applied, true);
  assert.equal((await ny.makeWish('chronos', ['lucky', 'comet'])).reason, 'You already made your wish');
  const s = store.get();
  assert.equal(s.level, 1);
  assert.equal(s.money, 5);
  assert.deepEqual(s.wishEnchants, { mrfish: ['lucky', 'comet'] });
  assert.deepEqual(checkState(s), []);
  assert.ok(equipRod('mrfish'));
  assert.equal(currentRod().luck, Math.round(3000 * 1.25 * 1.1));
});

test('a wished Candy Cane Rod can be used below its level', async () => {
  reset({ money: 150000 });
  ok({ wish: { rodId: 'candycanerod', enchants: ['swift', 'steady'] } });
  await ny.makeWish('candycanerod', ['swift', 'steady']);
  assert.equal(store.get().money, 0);
  assert.ok(equipRod('candycanerod'));
  assert.deepEqual(checkState(store.get()), []);
});

test('a rod you own costs nothing and keeps the enchant it had', async () => {
  reset({ money: 10, enchants: { rusty: 'divine' } });
  ok({ wish: { rodId: 'rusty', enchants: ['lucky', 'comet'] } });
  await ny.makeWish('rusty', ['lucky', 'comet']);
  const s = store.get();
  assert.deepEqual([s.money, s.enchants.rusty, s.wishEnchants.rusty], [10, 'divine', ['lucky', 'comet']]);
});

test('a wish the player cannot pay for never reaches the server', async () => {
  reset({ money: 5 });
  assert.equal((await ny.makeWish('mrfish', ['lucky', 'comet'])).reason, 'Not enough D');
  assert.equal((await ny.makeWish('itzrod', ['lucky', 'comet'])).ok, false);
  assert.equal(asked.length, 0);
  assert.equal(ny.wishAccess(rodById('friendshiprod')).ok, false);
});

test('a lost answer never charges for a different wish', async () => {
  reset({ money: PRICE + 1000 });
  reply = 'down';
  assert.equal((await ny.makeWish('mrfish', ['lucky', 'comet'])).ok, false);
  assert.deepEqual(store.get().newyear.pending, { rodId: 'mrfish', enchants: ['lucky', 'comet'] });
  ok({ wish: { rodId: 'mrfish', enchants: ['lucky', 'comet'] }, again: true });
  const r = await ny.makeWish('iciclerod', ['divine', 'swift']);
  assert.equal(r.ok, false);
  assert.equal(r.earlier.rodId, 'mrfish');
  assert.equal(store.get().money, PRICE + 1000, 'nothing taken');
  assert.deepEqual(store.get().ownedRods, ['rusty']);
  assert.equal(ny.acceptWish(r.earlier).applied, true);
  assert.equal(store.get().money, 1000);
  assert.equal(store.get().newyear.pending, null);
});

test('an earlier wish is not handed over to someone who has spent the D', async () => {
  reset({ money: 20000 });
  ok({ wish: { rodId: 'mrfish', enchants: ['lucky', 'comet'] }, again: true });
  const r = await ny.makeWish('iciclerod', ['divine', 'swift']);
  assert.equal(ny.acceptWish(r.earlier).ok, false);
  assert.deepEqual([store.get().money, store.get().ownedRods.length], [20000, 1]);
});

test('a refused wish is not left waiting, a lost one is', async () => {
  reset({ money: 2e9 });
  reply = { status: 409, body: { error: 'closed' } };
  await ny.makeWish('mrfish', ['lucky', 'comet']);
  assert.equal(store.get().newyear.pending, null);
  reply = 'down';
  await ny.makeWish('mrfish', ['lucky', 'comet']);
  assert.equal(ny.wishWaiting(), true);
});
