// node --test tools/test/null-server.test.mjs
// The NULL biome on the real Worker. Needs: cd server && npx wrangler dev --port 8788
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { randomKey } from '../../shared/names.js';

const BASE = process.env.SERVER_URL ?? 'http://127.0.0.1:8788';
const KEY = process.env.ADMIN_KEY ?? (fs.existsSync('server/.dev.vars') ? /ADMIN_KEY=(\S+)/.exec(fs.readFileSync('server/.dev.vars', 'utf8'))?.[1] : null);
const up = await fetch(`${BASE}/api/health`).then((r) => r.ok).catch(() => false);
if (!up || !KEY) { console.log(`Skipping: no Worker at ${BASE} or no ADMIN_KEY`); process.exit(0); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MIN = 60000;
const call = async (method, path, { key, admin = KEY, body } = {}) => {
  const headers = { ...(key ? { 'x-player-key': key } : {}), ...(admin ? { 'x-admin-key': admin } : {}), ...(body ? { 'content-type': 'application/json' } : {}) };
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(BASE + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const data = await res.json().catch(() => null);
    if (res.status === 429 && data?.error === 'slow_down' && attempt < 6) { await sleep(((Number(res.headers.get('retry-after')) || 1) + 0.2) * 1000); continue; }
    return { status: res.status, data };
  }
};
const nullb = (path, body = {}) => call('POST', `/api/admin/null/${path}`, { body });
const reset = () => call('POST', '/api/dev/reset', { admin: null, body: {} });
// a registered player, so /api/ping (never cached) can read the live admin state
let player;
const ping = async (loc = null) => (await call('POST', '/api/ping', { key: player, admin: null, body: { level: 5, loc } })).data;
const join = async () => {
  player = randomKey();
  const r = await call('POST', '/api/register', { key: player, admin: null, body: { name: `Nul${Date.now().toString(36).slice(-6)}` } });
  assert.equal(r.status, 200);
};

test('nothing is open on a fresh server, and the panel routes need the admin key', async () => {
  await reset(); await join();
  assert.equal((await ping()).admin.nullb, null);
  assert.equal((await nullb('stop')).status, 409);
  assert.equal((await call('POST', '/api/admin/null/start', { admin: null, body: {} })).status, 403);
});

test('start: a run of the asked length, an announcement, and a second start is refused', async () => {
  assert.equal((await nullb('start', { minutes: 0 })).status, 400);
  assert.equal((await nullb('start', { minutes: 999 })).status, 400);
  assert.equal((await nullb('start', { minutes: 60 })).status, 200);
  const run = (await ping()).admin.nullb;
  assert.equal(run.active, true);
  assert.equal(run.endTime - run.startTime, 60 * MIN);
  const s = (await call('GET', `/api/state?t=${Math.random()}`, { admin: null })).data;
  assert.ok(s.feed.some((f) => /NULL biome has opened/.test(f.text)));
  assert.equal((await nullb('start', { minutes: 30 })).status, 409);
});

test('everyone sees the same run, and the panel counts players standing in it', async () => {
  const run = (await ping('null')).admin.nullb;
  assert.equal(run.active, true);
  const o = (await call('GET', '/api/admin/overview')).data;
  assert.equal(o.nullb.onlineInNull, 1);
  assert.equal(o.nullb.run.runId, run.runId);
});

test('stop closes it for everyone at once and says so', async () => {
  assert.equal((await nullb('stop')).status, 200);
  const run = (await ping()).admin.nullb;
  assert.equal(run.active, false);
  const s = (await call('GET', `/api/state?t=${Math.random()}`, { admin: null })).data;
  assert.ok(s.feed.some((f) => /NULL biome has closed/.test(f.text)));
  assert.equal((await nullb('stop')).status, 409);
});

test('the server rolls the dice by itself: with a certain chance, time passing opens it, 40 to 90 minutes long', async () => {
  await reset(); await join();
  assert.equal((await call('POST', '/api/dev/null-chance', { admin: null, body: { p: 1 } })).status, 200);
  await ping(); // the server starts counting here
  assert.equal((await call('POST', '/api/dev/time', { admin: null, body: { offsetMs: 3 * MIN } })).status, 200);
  const run = (await ping()).admin.nullb;
  assert.ok(run && run.active, 'a run should have opened by itself');
  const len = (run.endTime - run.startTime) / MIN;
  assert.ok(Number.isInteger(len) && len >= 40 && len <= 90, `length ${len}`);
});

test('the real chance is tiny: a few minutes on the clock open nothing', async () => {
  await reset(); await join();
  await call('POST', '/api/dev/null-chance', { admin: null, body: { p: 0.0000001 } });
  await ping();
  await call('POST', '/api/dev/time', { admin: null, body: { offsetMs: 30 * MIN } });
  assert.equal((await ping()).admin.nullb, null);
});

test('a run closes by itself when its time is up', async () => {
  await reset(); await join();
  await call('POST', '/api/dev/null-chance', { admin: null, body: { p: 0 } });
  assert.equal((await nullb('start', { minutes: 40 })).status, 200);
  await call('POST', '/api/dev/time', { admin: null, body: { offsetMs: 41 * MIN } });
  const run = (await ping()).admin.nullb;
  assert.equal(run.active, false);
  await call('POST', '/api/dev/time', { admin: null, body: { offsetMs: 0 } });
  await reset();
});
