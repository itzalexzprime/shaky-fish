// node --test tools/test/newyear-server.test.mjs
// The New Year gift, wish, exact Christmas end and owner rule on the real Worker. Needs: cd server && npx wrangler dev --port 8788
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { randomKey, publicIdFromKey } from '../../shared/names.js';
import { NEWYEAR } from '../../shared/newyear.js';

const BASE = process.env.SERVER_URL ?? 'http://127.0.0.1:8788';
const KEY = process.env.ADMIN_KEY ?? (fs.existsSync('server/.dev.vars') ? /ADMIN_KEY=(\S+)/.exec(fs.readFileSync('server/.dev.vars', 'utf8'))?.[1] : null);
const up = await fetch(`${BASE}/api/health`).then((r) => r.ok).catch(() => false);
if (!up || !KEY) { console.log(`SKIPPED: no Worker at ${BASE} or no ADMIN_KEY`); process.exit(process.env.REQUIRE_SERVER ? 1 : 0); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const call = async (method, path, { key, admin, body } = {}) => {
  const headers = { ...(key ? { 'x-player-key': key } : {}), ...(admin ? { 'x-admin-key': KEY } : {}), ...(body ? { 'content-type': 'application/json' } : {}) };
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(BASE + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const data = await res.json().catch(() => null);
    if (res.status === 429 && data?.error === 'slow_down' && attempt < 8) { await sleep(((Number(res.headers.get('retry-after')) || 1) + 0.2) * 1000); continue; }
    return { status: res.status, data };
  }
};
const clock = (when) => call('POST', '/api/dev/time', { body: { offsetMs: when - Date.now() } });
const adminPost = (path, body) => call('POST', `/api/admin/${path}`, { admin: true, body });
const gift = (key) => call('POST', '/api/newyear/gift', { key, body: {} });
const wish = (key, rodId, enchants) => call('POST', '/api/newyear/wish', { key, body: { rodId, enchants } });
const [wishFrom, wishUntil] = NEWYEAR.wish;
const [, giftUntil] = NEWYEAR.giftTime;

await call('POST', '/api/dev/reset', { body: {} });

test('the gift: once per player, and asking again gives the same answer', async () => {
  const key = randomKey();
  await clock(wishFrom - 60000);
  assert.deepEqual([(await gift(key)).status, (await gift(key)).data.error], [409, 'closed']);
  await clock(wishFrom + 60000);
  const first = await gift(key), second = await gift(key);
  assert.deepEqual(first.data.gift, NEWYEAR.gift);
  assert.equal(first.data.again, undefined);
  assert.deepEqual([second.data.gift, second.data.again], [NEWYEAR.gift, true]);
  await clock(giftUntil + 60000);
  assert.deepEqual((await gift(key)).data.gift, NEWYEAR.gift, 'a lost answer can still be asked for later');
  assert.equal((await gift(randomKey())).data.error, 'closed');
});

test('the wish: one for ever, checked, and only while it is open', async () => {
  const key = randomKey();
  await clock(wishFrom + 60000);
  assert.equal((await wish(key, 'itzrod', ['lucky', 'comet'])).data.error, 'bad_rod');
  assert.equal((await wish(key, 'mrfish', ['lucky', 'lucky'])).data.error, 'bad_enchants');
  const first = await wish(key, 'mrfish', ['lucky', 'comet']);
  assert.deepEqual(first.data.wish, { rodId: 'mrfish', enchants: ['lucky', 'comet'] });
  const other = await wish(key, 'chronos', ['divine', 'swift']);
  assert.deepEqual([other.data.wish.rodId, other.data.again], ['mrfish', true]);
  await clock(wishUntil + 1000);
  assert.equal((await wish(randomKey(), 'mrfish', ['lucky', 'comet'])).data.error, 'closed');
});

test('two gift requests at the same moment give one gift', async () => {
  await clock(wishFrom + 60000);
  const key = randomKey();
  const all = await Promise.all([gift(key), gift(key), gift(key)]);
  assert.equal(all.filter((r) => r.data.again !== true).length, 1);
});

test('Christmas gets an exact end, even after it ended, and stays the same run', async () => {
  const start = Date.parse('2026-12-13T12:00:00Z');
  await clock(start);
  const run = (await adminPost('xmas/start', { days: 7 })).data.xmas.run;
  await clock(Date.parse('2026-12-28T12:00:00Z'));
  assert.equal((await call('GET', '/api/admin/overview', { admin: true })).data.xmas.run.active, false);
  const res = await adminPost('xmas/end', { endTime: NEWYEAR.xmasEnd });
  assert.deepEqual([res.data.xmas.run.runId, res.data.xmas.run.endTime, res.data.xmas.run.active], [run.runId, NEWYEAR.xmasEnd, true]);
  assert.equal((await adminPost('xmas/end', { endTime: Date.parse('2026-12-01T00:00:00Z') })).data.error, 'bad_time');
  assert.equal((await call('POST', '/api/admin/xmas/end', { body: { endTime: NEWYEAR.xmasEnd } })).status, 403);
});

test('admin rods go to the owner and nobody else', async () => {
  await clock(Date.now());
  const owner = randomKey(), other = randomKey();
  const [ownerId, otherId] = [await publicIdFromKey(owner), await publicIdFromKey(other)];
  const tag = Date.now().toString(36);
  assert.equal((await call('POST', '/api/register', { key: owner, body: { name: `Boat ${tag}` } })).status, 200);
  assert.equal((await call('POST', '/api/register', { key: other, body: { name: `Reed ${tag}` } })).status, 200);
  const give = (target, player) => adminPost('gift', { target, player, gift: { kind: 'rod', rodId: 'itzrod' } });
  assert.equal((await give('player', ownerId)).data.error, 'owner_only', 'no owner chosen yet');
  assert.equal((await adminPost('owner', { code: ownerId })).data.owner, ownerId);
  assert.equal((await give('player', otherId)).data.error, 'owner_only');
  assert.equal((await give('everyone')).data.error, 'owner_only');
  assert.equal((await give('player', ownerId)).data.ok, true);
  assert.equal((await adminPost('gift', { target: 'player', player: ownerId, gift: { kind: 'rod', rodId: 'firework2026' } })).data.error, 'gift_rod');
  assert.equal((await adminPost('gift', { target: 'player', player: otherId, gift: { kind: 'rod', rodId: 'mrfish' } })).data.ok, true);
});

test('the Titan wakes at 777 and is as strong as the group', async () => {
  await sleep(3200); // the public state is cached for a moment
  const s = (await call('GET', '/api/state')).data;
  assert.equal(s.wake.capacity, 777);
  const res = await adminPost('boss/start', {});
  assert.ok(res.data.ok, JSON.stringify(res.data));
  const boss = (await call('GET', '/api/boss')).data;
  assert.equal(boss.maxHp, 6000);
});
