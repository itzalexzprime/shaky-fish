// node --test tools/test/link-server.test.mjs
// Connecting a device and sharing a save on the real Worker. Needs: cd server && npx wrangler dev --port 8788 (or set SERVER_URL)
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomKey } from '../../shared/names.js';
import { CLOUD } from '../../shared/link.js';

const BASE = process.env.SERVER_URL ?? 'http://127.0.0.1:8788';
const up = await fetch(`${BASE}/api/health`).then((r) => r.ok).catch(() => false);
const probe = up ? await fetch(`${BASE}/api/link/status`, { method: 'POST', headers: { 'x-player-key': randomKey(), 'content-type': 'application/json' }, body: '{}' }).then((r) => r.status) : 0;
if (probe !== 200) { console.log(`Skipping: no Worker with shared accounts at ${BASE}`); process.exit(0); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const call = async (path, { key, body } = {}) => {
  const res = await fetch(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json', ...(key ? { 'x-player-key': key } : {}) }, body: JSON.stringify(body ?? {}) });
  return { status: res.status, data: await res.json().catch(() => null) };
};
const copy = (save) => ({ save, sig: 'sig', version: 9 });

test('a second device joins once, gets the key and the latest save, and then both stay in step', async () => {
  const key = randomKey();
  const first = JSON.stringify({ version: 9, bag: 'x'.repeat(100000) }); // bigger than the normal request limit
  const made = await call('/api/link/create', { key, body: { ...copy(first), baseRev: null } });
  assert.equal(made.status, 200);
  const { code, rev } = made.data;
  assert.equal((await call('/api/link/status', { key: randomKey(), body: { code } })).data.state, 'gone');
  const got = await call('/api/link/claim', { body: { code } });
  assert.deepEqual([got.data.bundle.key, got.data.bundle.save, got.data.bundle.rev], [key, first, rev]);
  assert.equal((await call('/api/link/claim', { body: { code } })).status, 404);
  assert.equal((await call('/api/link/done', { body: { code } })).status, 200);
  assert.equal((await call('/api/link/status', { key, body: { code } })).data.state, 'done');

  await sleep(CLOUD.minPushMs + 200);
  const pushed = await call('/api/cloud/push', { key, body: { ...copy('phone played'), baseRev: rev } });
  assert.equal(pushed.data.rev, rev + 1);
  const stale = await call('/api/cloud/push', { key, body: { ...copy('pc played'), baseRev: rev } });
  assert.deepEqual([stale.status, stale.data.error, stale.data.rev], [409, 'conflict', rev + 1]);
  assert.equal((await call('/api/cloud/pull', { key, body: { haveRev: rev } })).data.save, 'phone played');
  assert.equal((await call('/api/cloud/pull', { key, body: { haveRev: rev + 1 } })).data.save, undefined);
});

test('an account that never made a link stores nothing, and bad requests are refused', async () => {
  const key = randomKey();
  assert.equal((await call('/api/cloud/push', { key, body: { ...copy('a'), baseRev: 1 } })).data.error, 'not_linked');
  assert.equal((await call('/api/cloud/pull', { key, body: { haveRev: 0 } })).status, 404);
  assert.equal((await call('/api/link/create', { body: copy('a') })).status, 401);
  assert.equal((await call('/api/link/create', { key, body: { save: 5 } })).status, 400);
  assert.equal((await call('/api/link/create', { key, body: copy('a'.repeat(CLOUD.maxSaveChars + 1)) })).status >= 400, true);
  assert.equal((await call('/api/link/claim', { body: { code: 'nope' } })).status, 404);
});
