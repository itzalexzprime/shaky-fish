// node --test tools/test/xmas-server.test.mjs
// The Christmas Event on the real Worker. Needs: cd server && npx wrangler dev --port 8788
// Run with XMAS_RESTART=check after restarting the Worker to prove the running event survived.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { randomKey } from '../../shared/names.js';
import { DAY_MS } from '../../shared/christmas.js';

const BASE = process.env.SERVER_URL ?? 'http://127.0.0.1:8788';
const KEY = process.env.ADMIN_KEY ?? (fs.existsSync('server/.dev.vars') ? /ADMIN_KEY=(\S+)/.exec(fs.readFileSync('server/.dev.vars', 'utf8'))?.[1] : null);
const up = await fetch(`${BASE}/api/health`).then((r) => r.ok).catch(() => false);
if (!up || !KEY) { console.log(`Skipping: no Worker at ${BASE} or no ADMIN_KEY`); process.exit(0); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const call = async (method, path, { key, admin = KEY, body } = {}) => {
  const headers = { ...(key ? { 'x-player-key': key } : {}), ...(admin ? { 'x-admin-key': admin } : {}), ...(body ? { 'content-type': 'application/json' } : {}) };
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(BASE + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const data = await res.json().catch(() => null);
    if (res.status === 429 && data?.error === 'slow_down' && attempt < 6) { await sleep(((Number(res.headers.get('retry-after')) || 1) + 0.2) * 1000); continue; }
    return { status: res.status, data };
  }
};
const state = async () => (await call('GET', `/api/state?t=${Math.random()}`, { admin: null })).data;
const xmas = (path, body = {}) => call('POST', `/api/admin/xmas/${path}`, { body });

if (process.env.XMAS_RESTART === 'check') {
  test('the running event survived a server restart', async () => {
    const x = (await state()).admin.xmas;
    assert.equal(x.active, true);
    assert.ok(x.endTime - Date.now() > 6 * DAY_MS);
  });
} else {
  test('nothing runs until Start is pressed', async () => {
    await call('POST', '/api/dev/reset', { admin: null, body: {} });
    assert.equal((await state()).admin.xmas, null);
    assert.equal((await xmas('stop')).status, 409);
    assert.equal((await call('POST', '/api/admin/xmas/start', { admin: null, body: {} })).status, 403, 'needs the admin key');
  });

  let first;
  test('start: a run with a new runId, an end 15 days out, an announcement; a second start is refused', async () => {
    assert.equal((await xmas('start', { days: 0 })).status, 400);
    assert.equal((await xmas('start', {})).status, 200);
    const s = await state();
    first = s.admin.xmas;
    assert.equal(first.active, true);
    assert.equal(first.endTime - first.startTime, 15 * DAY_MS);
    assert.ok(s.feed.some((f) => f.text === 'Christmas Event has started!'));
    assert.equal((await xmas('start', { days: 7 })).status, 400);
  });

  test('a late joiner gets the remaining time, and is counted in Frozen Spikes', async () => {
    const key = randomKey();
    assert.equal((await call('POST', '/api/register', { key, admin: null, body: { name: `Snow${Date.now().toString(36).slice(-6)}` } })).status, 200);
    const r = await call('POST', '/api/ping', { key, admin: null, body: { level: 3, loc: 'spikes' } });
    assert.equal(r.data.admin.xmas.endTime, first.endTime);
    const o = (await call('GET', '/api/admin/overview')).data;
    assert.equal(o.xmas.onlineInSpikes, 1);
    assert.equal(o.xmas.claims.length, 15);
  });

  test('extend and skip move the clock; stop ends it but the run stays visible for catch-up', async () => {
    assert.equal((await xmas('extend', { days: 2 })).status, 400);
    await xmas('extend', { days: 3 });
    assert.equal((await state()).admin.xmas.endTime, first.endTime + 3 * DAY_MS);
    await xmas('skip');
    const skipped = (await state()).admin.xmas;
    assert.equal(skipped.startTime, first.startTime - DAY_MS);
    assert.equal(skipped.endTime, first.endTime + 2 * DAY_MS);
    await xmas('stop');
    const stopped = (await state()).admin.xmas;
    assert.equal(stopped.active, false);
    assert.ok(stopped.endTime <= Date.now() + 1000);
  });

  test('a second run gets a new runId, and every action is in the audit log', async () => {
    await xmas('start', { days: 7 });
    const second = (await state()).admin.xmas;
    assert.notEqual(second.runId, first.runId);
    const actions = (await call('GET', '/api/admin/audit?limit=50')).data.audit.map((a) => a.action);
    for (const a of ['xmas.start', 'xmas.extend', 'xmas.skip', 'xmas.stop']) assert.ok(actions.includes(a), a);
  });
}

// ---------------- the Advent calendar ----------------
if (process.env.XMAS_RESTART !== 'check') {
  const claim = (key, runId, door) => call('POST', '/api/advent/claim', { key, admin: null, body: { runId, door } });
  const runNow = async () => (await state()).admin.xmas;

  test('every door opens on its day, is claimed once, and repeats return the same reward', async () => {
    await xmas('stop');
    await xmas('start', { days: 15 });
    const key = randomKey(); // no display name needed
    let run = await runNow();
    assert.equal((await claim(key, run.runId, 2)).status, 409, 'door 2 is still locked');
    for (let door = 1; door <= 15; door++) {
      if (door > 1) await xmas('skip');
      run = await runNow();
      const first = await claim(key, run.runId, door);
      assert.equal(first.status, 200, `door ${door}: ${JSON.stringify(first.data)}`);
      const again = await claim(key, run.runId, door);
      assert.equal(again.data.again, true);
      assert.deepEqual(again.data.reward, first.data.reward);
      if (door === 1) assert.deepEqual(first.data.reward.map((g) => g.kind), ['relic', 'fish']);
      if (door === 15) assert.deepEqual(first.data.reward.map((g) => g.kind), ['relic', 'fish', 'rod']);
      if (door < 15) assert.equal((await claim(key, run.runId, door + 1)).status, 409);
    }
    const o = (await call('GET', '/api/admin/overview')).data;
    assert.deepEqual(o.xmas.claims, Array(15).fill(1));
  });

  test('late players catch up after the event; bad doors and old runs are refused; a new run is fresh', async () => {
    await xmas('stop');
    const run = await runNow();
    const late = randomKey();
    assert.equal((await claim(late, run.runId, 1)).status, 200);
    assert.equal((await claim(late, run.runId, 14)).status, 200);
    assert.equal((await claim(late, run.runId, 16)).status, 400);
    await xmas('start', { days: 7 });
    assert.equal((await claim(late, run.runId, 1)).status, 409, 'the old run is gone');
    const next = await runNow();
    assert.equal((await claim(late, next.runId, 1)).status, 200);
    assert.equal((await claim(late, next.runId, 5)).status, 409, 'fresh doors');
    assert.equal((await claim('not-a-key', next.runId, 1)).status, 401);
  });
}
