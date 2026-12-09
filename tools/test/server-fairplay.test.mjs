// node --test tools/test/server-fairplay.test.mjs
// Needs the Worker running locally with test hooks:  cd server && npx wrangler dev --port 8787 --var ALLOW_TEST_HOOKS:true
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomKey, publicIdFromKey, formatCode } from '../../shared/names.js';

const BASE = process.env.SERVER_URL ?? 'http://127.0.0.1:8787';
const up = await fetch(`${BASE}/api/health`).then((r) => r.ok).catch(() => false);
if (!up) { console.log(`Skipping: no Worker at ${BASE}`); process.exit(0); }
const call = async (method, path, { key, body } = {}) => {
  const res = await fetch(BASE + path, { method, headers: { ...(key ? { 'x-player-key': key } : {}), ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json().catch(() => null) };
};
let counter = 0;
async function newPlayer(prefix = 'Tester') {
  const key = randomKey();
  const id = await publicIdFromKey(key);
  const name = `${prefix}${Date.now().toString(36).slice(-4)}${++counter}`.slice(0, 16);
  const r = await call('POST', '/api/register', { key, body: { name } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  return { key, id, name, code: formatCode(id) };
}
const submit = (p, claim) => call('POST', '/api/tournament/submit', { key: p.key, body: { catch: claim } });
const flagged = async (p) => (await call('GET', `/api/profile?code=${p.code}`)).status === 404; // flagged players disappear from profiles
const board = async () => (await call('GET', `/api/tournament?t=${Math.random()}`)).data;

test('setup: reset the server', async () => {
  assert.equal((await call('POST', '/api/dev/reset', { body: {} })).status, 200);
});

test('normal players and valid catches are accepted and never flagged', async () => {
  const claims = [
    { fishId: 'cod', kg: 5, size: null, mutations: [], rod: 'rusty' },
    { fishId: 'cod', kg: 11.9, size: 'giant', mutations: ['golden'], rod: 'bamboo' },
    { fishId: 'trout', kg: 2, size: null, mutations: ['golden', 'greedy'], rod: 'reef' }, // reef has 2 slots
    { fishId: 'perch', kg: 1, size: null, mutations: ['shaky', 'golden', 'greedy'], rod: 'shakywand' }, // 3 slots
    { fishId: 'cod', kg: 3, size: null, mutations: ['golden', 'greedy', 'shaky'], rod: 'rusty' }, // the mutation machine can reach 3 on any rod
    { fishId: 'cod', kg: 3, size: null, mutations: ['golden'] }, // an older game sends no rod
  ];
  for (const claim of claims) {
    const p = await newPlayer();
    const r = await submit(p, claim);
    assert.equal(r.status, 200, `${JSON.stringify(claim)} -> ${JSON.stringify(r.data)}`);
    assert.equal(await flagged(p), false);
  }
});

test('fake scores are rejected', async () => {
  const p = await newPlayer('Faker');
  const fakes = [
    ['unknown fish', { fishId: 'nope', kg: 5, size: null, mutations: [] }],
    ['impossible weight', { fishId: 'cod', kg: 9000, size: null, mutations: [] }],
    ['four mutations on a one-slot rod', { fishId: 'cod', kg: 5, size: null, mutations: ['golden', 'greedy', 'shaky', 'electric'], rod: 'rusty' }],
    ['an invented mutation', { fishId: 'cod', kg: 5, size: null, mutations: ['godmode'], rod: 'rusty' }],
    ['an invented rod', { fishId: 'cod', kg: 5, size: null, mutations: [], rod: 'cheatrod' }],
    ['a secret fish with mutations', { fishId: 'sashaturtle', kg: 8.5, size: null, mutations: ['golden'] }],
    ['not an object', 'a billion dollars'],
  ];
  for (const [what, claim] of fakes) {
    const r = await submit(p, claim);
    assert.equal(r.status, 400, `${what} was not rejected: ${r.status} ${JSON.stringify(r.data)}`);
  }
});

test('three impossible entries flag a player: hidden from boards and profiles; one or two do not', async () => {
  const p = await newPlayer('Cheater');
  const bad = { fishId: 'cod', kg: 9000, size: null, mutations: [] };
  await submit(p, bad);
  assert.equal(await flagged(p), false, 'one slip is not enough');
  await submit(p, bad);
  assert.equal(await flagged(p), false, 'two slips are not enough');
  await submit(p, bad);
  assert.equal(await flagged(p), true, 'three impossible entries flag the player');
  // their real, valid entry is accepted quietly but never shown
  const ok = await submit(p, { fishId: 'cod', kg: 12, size: null, mutations: ['golden'], rod: 'rusty' });
  assert.equal(ok.status, 200);
  const b = await board();
  assert.ok(!b.top.some((e) => e.name === p.name), 'a flagged player is not on the leaderboard');
  const hook = await call('POST', '/api/hook', { key: p.key, body: { spot: 'blue-hole' } });
  assert.ok(hook.status === 400 || hook.data?.hook == null, 'a flagged player never hooks a global fish');
});

test('soft failures (rounded weights) never flag an honest player', async () => {
  const p = await newPlayer('Honest');
  // a "giant" whose weight sits low in the range: could be a rounding quirk, so it is refused but never counted as a strike
  for (let i = 0; i < 6; i++) await submit(p, { fishId: 'minnow', kg: 0.01, size: 'giant', mutations: [], rod: 'rusty' });
  assert.equal(await flagged(p), false);
});

test('a normal player stays on the board next to a flagged one', async () => {
  const good = await newPlayer('Goodie');
  const r = await submit(good, { fishId: 'cod', kg: 12, size: 'giant', mutations: ['golden'], rod: 'bamboo' });
  assert.equal(r.status, 200);
  const b = await board();
  assert.ok(b.top.some((e) => e.name === good.name));
  assert.equal(await flagged(good), false);
});

test('name rules are enforced by the server', async () => {
  for (const bad of ['ab', 'x'.repeat(40), 'no$pecial', 'fuck123']) {
    const key = randomKey();
    const r = await call('POST', '/api/register', { key, body: { name: bad } });
    assert.equal(r.status, 400, bad);
  }
});

test('requests without a valid key are refused', async () => {
  assert.equal((await call('POST', '/api/tournament/submit', { body: { catch: {} } })).status, 401);
  assert.equal((await call('POST', '/api/tournament/submit', { key: 'not-a-key', body: { catch: {} } })).status, 401);
});
