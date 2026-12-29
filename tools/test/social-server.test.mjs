// node --test tools/test/social-server.test.mjs
// Friends and trades against the real Worker code. Needs a local Worker with ALLOW_TEST_HOOKS=true (see friends-server.test.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomKey, publicIdFromKey, formatCode } from '../../shared/names.ts';
import { fishById } from '../../src/data/fish.ts';
import { priceOf } from '../../src/systems/roll.ts';
import { TRADE, fairness, matchesWant, checkFish } from '../../shared/trades.ts';

const BASE = process.env.SERVER_URL ?? 'http://127.0.0.1:8788';
const up = await fetch(`${BASE}/api/health`).then((r) => r.ok).catch(() => false);
if (!up) { console.log(`Skipping: no Worker at ${BASE}`); process.exit(0); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ip = 10;
async function call(method, path, p, body) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(BASE + path, { method, headers: { ...(p ? { 'x-player-key': p.key, 'cf-connecting-ip': p.ip } : {}), ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const data = await res.json().catch(() => null);
    if (res.status === 429 && data?.error === 'slow_down' && attempt < 8) { await sleep(((Number(res.headers.get('retry-after')) || 1) + 0.2) * 1000); continue; }
    return { status: res.status, data };
  }
}
let n = 0;
async function player(prefix, level = 100, name = `${prefix}${Date.now().toString(36).slice(-3)}${++n}`) {
  const key = randomKey(), id = await publicIdFromKey(key), p = { key, id, name, ip: `203.0.113.${++ip}`, code: formatCode(id) };
  const r = await call('POST', '/api/register', p, { name });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  await call('POST', '/api/ping', p, { level });
  return p;
}
const add = (a, b, link) => call('POST', '/api/friends/add', a, { code: b.code, ...(link ? { link } : {}) });
const list = async (p) => (await call('GET', '/api/friends', p)).data;
const pals = async (la = 100, lb = 100) => { const a = await player('Ann', la), b = await player('Ben', lb); await add(a, b); await add(b, a); return [a, b]; };
const key = () => randomKey().slice(0, 24);
const fishy = (id, more = {}) => ({ fishId: id, kg: fishById[id].kg[0], size: null, mutations: [], ...more });
const worth = (f) => priceOf(fishById[f.fishId], f.mutations, f.size, f.kg);
const byPrice = Object.values(fishById).filter((f) => !f.secret).map((f) => fishy(f.id)).sort((a, b) => worth(a) - worth(b));
const mid = byPrice.find((f) => worth(f) >= 1000);
const offer = (a, b, give, want = [], k = key()) => call('POST', '/api/trades/offer', a, { key: k, code: b.code, give, want });
const answer = (b, id, give, k = key()) => call('POST', '/api/trades/answer', b, { id, key: k, give });
const trades = async (p) => (await call('GET', '/api/trades', p)).data;
const got = async (p) => (await trades(p)).deliveries.flatMap((d) => d.items.map((i) => i.fishId));

test('setup', async () => { assert.equal((await call('POST', '/api/dev/reset', null, {})).status, 200); });

test('a request waits until the other side says yes', async () => {
  const a = await player('Req'), b = await player('Ans');
  const r = await add(a, b);
  assert.deepEqual([r.data.mutual, r.data.name], [false, b.name]);
  assert.equal((await list(a)).friends[0].mutual, false);
  assert.equal((await list(b)).requests[0].name, a.name);
  assert.equal((await call('POST', '/api/ping', b, { level: 5 })).data.social.requests, 1);
  assert.equal((await add(b, a)).data.mutual, true);
  assert.equal((await list(b)).requests.length, 0);
  assert.equal((await list(a)).friends[0].mutual, true);
});

test('a friend link makes both friends with one tap, a guessed one only asks', async () => {
  const a = await player('Link'), b = await player('Tap'), c = await player('Fake');
  const { linkCode } = await list(a);
  assert.match(linkCode, /^[a-z0-9]{10}$/);
  assert.equal((await list(a)).linkCode, linkCode, 'the link stays the same');
  assert.equal((await add(b, a, linkCode)).data.mutual, true);
  assert.equal((await list(a)).friends[0].name, b.name);
  assert.equal((await add(c, a, 'aaaaaaaaaa')).data.mutual, false);
  assert.equal((await list(a)).requests[0].name, c.name);
});

test('a hidden request stays hidden, removing takes both sides away', async () => {
  const [a, b] = [await player('Hid'), await player('Der')];
  await add(a, b);
  await call('POST', '/api/friends/hide', b, { code: a.code });
  assert.equal((await list(b)).requests.length, 0);
  await add(b, a);
  assert.equal((await list(b)).friends[0].mutual, true);
  await call('POST', '/api/friends/remove', a, { code: b.code });
  for (const p of [a, b]) assert.deepEqual([(await list(p)).friends.length, (await list(p)).requests.length], [0, 0]);
});

test('old lists are copied once and become two-way when both had each other', async () => {
  const a = await player('Old'), b = await player('Pal'), c = await player('Lone');
  assert.equal((await call('POST', '/api/friends/import', a, { ids: [b.id, c.id, a.id, 'AAAAAAAAAAAA', 'junk'] })).data.added, 2);
  await call('POST', '/api/friends/import', b, { ids: [a.id] });
  assert.deepEqual((await list(a)).friends.map((f) => [f.name, f.mutual]).sort(), [[b.name, true], [c.name, false]].sort());
});

test('nobody can add themselves, a stranger who does not exist, or take a lookalike name', async () => {
  const a = await player('Solo');
  assert.equal((await add(a, a)).data.error, 'self');
  assert.equal((await add(a, { code: 'AAAA-AAAA-AAAA' })).data.error, 'no_such_player');
  await player('', 1, 'Рома');
  const r = await call('POST', '/api/register', { key: randomKey(), ip: '203.0.113.250' }, { name: 'Poma' });
  assert.equal(r.data.error, 'name_taken');
  assert.equal((await call('GET', `/api/players/search?q=${encodeURIComponent('ро')}`)).data.players[0].name, 'Рома');
});

test('exactly what was asked for closes the trade at once', async () => {
  const [a, b] = await pals();
  const want = byPrice[byPrice.indexOf(mid) + 1];
  const o = await offer(a, b, [mid], [want.fishId]);
  assert.equal(o.status, 200, JSON.stringify(o.data));
  assert.equal((await call('POST', '/api/ping', b, { level: 100 })).data.social.trades, 1);
  assert.equal((await answer(b, o.data.id, [want])).data.status, 'done');
  assert.deepEqual([await got(a), await got(b)], [[want.fishId], [mid.fishId]]);
  const mine = await trades(a);
  assert.equal(mine.deliveries[0].from, b.name);
  assert.equal(mine.deliveries[0].items[0].price, worth(want), 'the server works out the price');
  await call('POST', '/api/trades/ack', a, { ids: mine.deliveries.map((d) => d.id) });
  assert.deepEqual(await got(a), []);
  assert.deepEqual(await got(b), [mid.fishId], 'only my own deliveries are cleared');
});

test('something else goes back to the first player, who can accept or say no', async () => {
  const [a, b] = await pals();
  const other = byPrice[byPrice.indexOf(mid) + 2];
  for (const yes of [true, false]) {
    const o = await offer(a, b, [mid], []);
    assert.equal((await answer(b, o.data.id, [other])).data.status, 'countered');
    assert.equal((await call('POST', '/api/trades/accept', b, { id: o.data.id })).data.error, 'no_such_trade', 'b cannot accept for a');
    await call('POST', yes ? '/api/trades/accept' : '/api/trades/end', a, { id: o.data.id });
    assert.deepEqual([await got(a), await got(b)], yes ? [[other.fishId], [mid.fishId]] : [[mid.fishId], [other.fishId]]);
    for (const p of [a, b]) await call('POST', '/api/trades/ack', p, { ids: (await trades(p)).deliveries.map((d) => d.id) });
  }
});

test('repeating a request after a lost answer never makes or loses a fish', async () => {
  const [a, b] = await pals();
  const k = key(), kb = key();
  const first = await offer(a, b, [mid], [], k), again = await offer(a, b, [mid], [], k);
  assert.deepEqual([again.data.id, again.data.again], [first.data.id, true]);
  await answer(b, first.data.id, [mid], kb);
  assert.equal((await answer(b, first.data.id, [mid], kb)).data.again, true);
  for (let i = 0; i < 3; i++) await call('POST', '/api/trades/accept', a, { id: first.data.id });
  await call('POST', '/api/trades/end', a, { id: first.data.id });
  assert.deepEqual([(await got(a)).length, (await got(b)).length], [1, 1]);
  assert.equal((await answer(b, first.data.id, [mid], key())).data.error, 'closed');
  assert.equal((await offer(b, a, [mid], [], k)).data.error, 'bad_key', 'somebody else\'s key');
});

test('the cheaper side must be worth 10% up to level 50, 3% above it', async () => {
  const value = worth(mid);
  const at = (share) => byPrice.filter((f) => worth(f) < value * share).at(-1);
  const five = byPrice.find((f) => worth(f) >= value * 0.04 && worth(f) < value * 0.09), one = at(0.03);
  assert.ok(five && one);
  const [a, low] = await pals(100, 50), [c, high] = await pals(100, 51);
  const o1 = await offer(a, low, [mid]), o2 = await offer(c, high, [mid]);
  const r = await answer(low, o1.data.id, [five]);
  assert.deepEqual([r.data.error, r.data.needed], ['unfair', Math.ceil(value * 0.1)]);
  assert.equal((await answer(high, o2.data.id, [five])).data.status, 'countered');
  const o3 = await offer(c, high, [mid]);
  assert.equal((await answer(high, o3.data.id, [one])).data.error, 'unfair');
});

test('only friends trade, and ending the friendship gives everything back', async () => {
  const [a, b] = await pals(), c = await player('Out');
  assert.equal((await offer(a, c, [mid])).data.error, 'not_friends');
  await add(a, c);
  assert.equal((await offer(a, c, [mid])).data.error, 'not_friends', 'one-way is not enough');
  await offer(a, b, [mid]);
  await call('POST', '/api/friends/remove', b, { code: a.code });
  assert.deepEqual([await got(a), (await trades(b)).trades.length], [[mid.fishId], 0]);
});

test('an offer nobody answers comes back after a day', async () => {
  const [a, b] = await pals();
  const o = await offer(a, b, [mid]);
  await call('POST', '/api/dev/time', null, { offsetMs: TRADE.lifeMs + 1000 });
  assert.deepEqual(await got(a), [mid.fishId]);
  assert.equal((await answer(b, o.data.id, [mid])).data.error, 'closed');
  await call('POST', '/api/dev/time', null, { offsetMs: 0 });
});

test('impossible, tagged and junk items are refused; NULL and global fish are fine', async () => {
  const [a, b] = await pals();
  const nul = Object.values(fishById).find((f) => f.loc.includes('null') && !f.secret);
  for (const [bad, why] of [[fishy('cod', { kg: 99999 }), 'bad_fish'], [fishy('cod', { admin: true }), 'admin_fish'], [{ kind: 'junk', junkId: 'oldboot' }, 'not_a_fish'], [{ fishId: 'constructor', kg: 1 }, 'bad_fish'], [fishy('cod', { nullFish: true }), 'bad_fish'], [null, 'not_a_fish']]) assert.equal((await offer(a, b, [bad])).data.error, why);
  assert.equal((await offer(a, b, [])).data.error, 'bad_fish');
  assert.equal((await offer(a, b, Array(6).fill(mid))).data.error, 'bad_fish');
  assert.equal((await offer(a, b, [mid], ['nope'])).data.error, 'bad_want');
  const o = await offer(a, b, [fishy(nul.id, { nullFish: true }), fishy('orca')]);
  assert.equal(o.status, 200, JSON.stringify(o.data));
  await call('POST', '/api/trades/end', b, { id: o.data.id });
  assert.equal((await trades(a)).deliveries[0].items[0].nullFish, true);
});

test('too many open offers are refused', async () => {
  const [a, b] = await pals();
  for (let i = 0; i < TRADE.openPerPlayer; i++) assert.equal((await offer(a, b, [byPrice[0]])).status, 200);
  assert.equal((await offer(a, b, [byPrice[0]])).data.error, 'too_many_open');
});

test('received fish can be asked for again for a week, but do not wait for me', async () => {
  const [a, b] = await pals();
  const o = await offer(a, b, [mid]);
  await call('POST', '/api/trades/end', b, { id: o.data.id });
  const { deliveries } = await trades(a);
  await call('POST', '/api/trades/ack', a, { ids: deliveries.map((d) => d.id) });
  const after = await trades(a);
  assert.deepEqual([after.deliveries.length, after.recent.map((d) => d.id)], [0, [deliveries[0].id]]);
  assert.equal((await call('POST', '/api/ping', a, { level: 100 })).data.social.trades, 0);
  assert.deepEqual((await trades(b)).recent, [], 'only mine');
  await call('POST', '/api/dev/time', null, { offsetMs: TRADE.redeliverMs + 5000 });
  assert.deepEqual((await trades(a)).recent, []);
  await call('POST', '/api/dev/time', null, { offsetMs: 0 });
});

test('a removed friend cannot come back with my old link, and a made-up code opens no doors', async () => {
  const a = await player('Host'), b = await player('Ex');
  const { linkCode } = await list(a);
  await add(b, a, linkCode);
  await call('POST', '/api/friends/remove', a, { code: b.code });
  assert.equal((await add(b, a, linkCode)).data.mutual, false);
  assert.notEqual((await list(a)).linkCode, linkCode);
  assert.equal((await list(a)).friends.length, 0);
  assert.equal('seen' in (await list(b)).friends[0], false, 'when somebody was online is nobody\'s business');
});

test('the old list is taken over only once', async () => {
  const a = await player('Twice'), b = await player('Pal');
  assert.equal((await call('POST', '/api/friends/import', a, { ids: [b.id] })).data.added, 1);
  await call('POST', '/api/friends/remove', a, { code: b.code });
  assert.equal((await call('POST', '/api/friends/import', a, { ids: [b.id] })).data.added, 0);
});

test('the shared rules on their own', () => {
  assert.equal(fairness({ value: 100, level: 50 }, { value: 1000, level: 900 }).ok, true);
  assert.equal(fairness({ value: 99, level: 50 }, { value: 1000, level: 900 }).ok, false);
  assert.equal(fairness({ value: 1000, level: 1 }, { value: 30, level: 51 }).ok, true);
  assert.equal(matchesWant([{ fishId: 'a' }, { fishId: 'b' }], ['b', 'a']), true);
  assert.equal(matchesWant([{ fishId: 'a' }], []), false);
  assert.equal(checkFish([{ ...fishy('cod'), price: 1e12 }]).value, worth(fishy('cod')));
});
