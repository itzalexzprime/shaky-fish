// node --test tools/test/xmas-e2e.test.mjs
// The game's own network and claim code against the real Worker: online rewards arrive exactly once, and a cosmetic
// claimed offline reaches the server later.  Needs: cd server && npx wrangler dev --port 8788
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const BASE = process.env.SERVER_URL ?? 'http://127.0.0.1:8788';
const KEY = process.env.ADMIN_KEY ?? (fs.existsSync('server/.dev.vars') ? /ADMIN_KEY=(\S+)/.exec(fs.readFileSync('server/.dev.vars', 'utf8'))?.[1] : null);
const up = await fetch(`${BASE}/api/health`).then((r) => r.ok).catch(() => false);
if (!up || !KEY) { console.log('Skipping: no Worker or ADMIN_KEY'); process.exit(0); }

const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
mem.set('shakyfish.server', BASE);

const admin = (path, body) => fetch(BASE + path, { method: body ? 'POST' : 'GET', headers: { 'x-admin-key': KEY, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const net = await import('../../src/online/net.js');
const claims = await import('../../src/online/advent.js');
const Q = await import('../../src/systems/advent.js');
const christmas = await import('../../src/systems/christmas.js');
const { store } = await import('../../src/systems/store.js');
const { checkState } = await import('../../src/systems/integrity.js');
test.after(() => setTimeout(() => process.exit(0), 50));

const poll = async () => { await sleep(3300); await net.poll(); }; // the public state is cached for 3 seconds
const catches = (n, c = {}) => {
  for (let i = 0; i < n; i++) {
    const s = store.get();
    store.set({ stats: { ...s.stats, caught: s.stats.caught + 1 } });
    Q.onCatch({ location: 'spikes', weather: 'snow', night: true, tier: 3, mutated: false, bait: false, size: null, fishId: 'icicleeel', ...c });
  }
};

test('the game picks up the event and claims a server door exactly once', async () => {
  await fetch(`${BASE}/api/dev/reset`, { method: 'POST' });
  await admin('/api/admin/xmas/start', { days: 15 });
  net.start();
  for (let i = 0; i < 40 && net.getStatus() !== 'online'; i++) await sleep(250);
  assert.equal(net.getStatus(), 'online');
  assert.equal(christmas.isActive(), true);
  Q.tick();
  catches(1);
  const relics = () => store.get().relics.pebble ?? 0;
  const [a, b] = await Promise.all([claims.claimDoor(1), claims.claimDoor(1)]);
  assert.equal([a, b].filter((r) => r.ok).length, 1, 'a double tap grants once');
  assert.equal(relics(), 2);
  assert.equal(store.get().bag.length, 1);
  assert.equal((await claims.claimDoor(1)).ok, false);
  assert.equal(relics(), 2);
  assert.deepEqual(checkState(store.get()), []);
});

test('a cosmetic door claimed offline is granted at once and synced later', async () => {
  await admin('/api/admin/xmas/skip', {});
  await poll();
  Q.tick();
  catches(10);
  mem.set('shakyfish.server', 'http://127.0.0.1:9'); // the server goes away
  net.reconnect();
  await sleep(1500);
  assert.equal(net.online(), false);
  assert.equal(christmas.isActive(), true, 'the last known event carries on offline');
  assert.equal((await claims.claimDoor(2)).ok, true);
  assert.equal(store.get().bait.shiny, 3);
  assert.deepEqual(Q.runState().pending, [2]);

  mem.set('shakyfish.server', BASE);
  net.reconnect();
  for (let i = 0; i < 40 && Q.runState().pending.length; i++) await sleep(250);
  assert.deepEqual(Q.runState().pending, []);
  assert.equal((await admin('/api/admin/overview')).xmas.claims[1], 1);
  assert.equal(store.get().bait.shiny, 3, 'syncing gives nothing twice');
});
