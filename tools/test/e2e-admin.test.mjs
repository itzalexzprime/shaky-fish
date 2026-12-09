// node --test tools/test/e2e-admin.test.mjs
// The game's real network and gift code against the real Worker: an admin changes things, the game picks them up.
//   cd server && npx wrangler dev --port 8788      (ADMIN_KEY in server/.dev.vars)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const BASE = process.env.SERVER_URL ?? 'http://127.0.0.1:8788';
const KEY = process.env.ADMIN_KEY ?? (fs.existsSync('server/.dev.vars') ? /ADMIN_KEY=(\S+)/.exec(fs.readFileSync('server/.dev.vars', 'utf8'))?.[1] : null);
const up = await fetch(`${BASE}/api/health`).then((r) => r.ok).catch(() => false);
if (!up || !KEY) { console.log('Skipping: no Worker or ADMIN_KEY'); process.exit(0); }

const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
globalThis.localStorage.setItem('shakyfish.server', BASE);

const admin = (path, body) => fetch(BASE + path, { method: body ? 'POST' : 'GET', headers: { 'x-admin-key': KEY, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const net = await import('../../src/online/net.js');
await import('../../src/online/gifts.js');
const { bus } = await import('../../src/systems/bus.js');
const { store } = await import('../../src/systems/store.js');
const { fx } = await import('../../src/systems/adminState.js');
const { conditions } = await import('../../src/systems/world.js');
const { friendCode } = await import('../../src/online/identity.js');
const { checkState } = await import('../../src/systems/integrity.js');
test.after(() => setTimeout(() => process.exit(0), 50));

const popups = [], banners = [];
bus.on('gift', (g) => popups.push(g));
bus.on('announce', (items) => banners.push(...items));

test('the game connects and registers a player', async () => {
  await fetch(`${BASE}/api/dev/reset`, { method: 'POST' });
  net.start();
  for (let i = 0; i < 40 && net.getStatus() !== 'online'; i++) await sleep(250);
  assert.equal(net.getStatus(), 'online');
  const r = await net.setName(`Pilot${Date.now().toString(36).slice(-5)}`);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.ok(net.canAct());
});

test('events and world overrides from the panel reach the game, and end when cleared', async () => {
  assert.equal(fx().luckAdd, 0);
  await admin('/api/admin/event/start', { id: 'ultraluck', minutes: 5 });
  await admin('/api/admin/world', { season: 'autumn', night: true, weather: 'rainbow', minutes: 30 });
  await sleep(3300); // the public state is cached at the edge for 3 seconds
  await net.poll();
  assert.equal(fx().luckAdd, 5000, 'Ultra Luck is live in the game');
  for (let i = 0; i < 20 && !popups.some((p) => p.title === '15,000 D'); i++) await sleep(250);
  assert.ok(popups.some((p) => p.title === '15,000 D'), 'the panel event also brings the 15,000 D thank-you');
  assert.equal(store.get().money, 15000, 'and it was added to the wallet');
  const c = conditions();
  assert.deepEqual([c.season, c.night, c.weather], ['autumn', true, 'rainbow'], 'forced world, Rainbow in autumn');
  await admin('/api/admin/event/stop', {});
  await admin('/api/admin/world/clear', {});
  await sleep(3300);
  await net.poll();
  assert.equal(fx().luckAdd, 0, 'back to normal');
  assert.notEqual(conditions().weather === 'rainbow' && conditions().season === 'autumn', true, 'the normal clock is back');
});

test('an announcement reaches the game as a banner', async () => {
  await admin('/api/admin/announce', { text: 'E2E banner check' });
  await sleep(3300);
  await net.poll();
  assert.ok(banners.some((b) => b.text === 'E2E banner check' && b.kind === 'admin'));
});

test('gifts reach the game, are applied through one function, and the save stays clean', async () => {
  const before = store.get();
  const popupsBefore = popups.length;
  const code = friendCode();
  for (const gift of [{ kind: 'money', amount: 1234567 }, { kind: 'rod', rodId: 'stormcaller' }, { kind: 'fish', fishId: 'cod', size: 'giant', mutations: ['golden', 'greedy', 'shaky', 'electric'] }, { kind: 'xp', amount: 5000 }]) {
    const r = await admin('/api/admin/gift', { target: 'player', player: code, gift, note: 'e2e' });
    assert.equal(r.ok, true, JSON.stringify(r));
  }
  await sleep(3300);
  await net.poll(); // the poll sees a new gift revision, pings, and claims
  for (let i = 0; i < 20 && popups.length - popupsBefore < 4; i++) await sleep(250);
  assert.equal(popups.length - popupsBefore, 4, 'one "A gift from Itz!" popup per gift');
  const s = store.get();
  assert.equal(s.money, before.money + 1234567);
  assert.ok(s.ownedRods.includes('stormcaller') && s.legit.rods.includes('stormcaller'));
  assert.ok(s.bag.some((i) => i.fishId === 'cod' && i.mutations.length === 4) && s.legit.uids.length === 1);
  assert.ok(s.level > before.level, '5,000 XP is a few levels at the start');
  assert.deepEqual(checkState(s), [], 'gifts are legit as far as the fair-play checks go');
  assert.equal(store.isModified(), false);
  assert.ok(popups.slice(popupsBefore).every((p) => p.title && p.note === 'e2e'));
  // claimed once: another poll brings nothing new
  await sleep(3300); await net.poll(); await sleep(500);
  assert.equal(popups.length - popupsBefore, 4);
});

test('a modified save sends nothing to the server and gets no gifts', async () => {
  const code = friendCode();
  store.set({ flags: { modified: true, reasons: ['test'], at: Date.now() } });
  assert.equal(net.canAct(), false);
  const r = await net.authed('POST', '/api/ping', { body: { level: 1 } });
  assert.equal(r.ok, false);
  assert.equal(r.data.error, 'locked');
  await admin('/api/admin/gift', { target: 'player', player: code, gift: { kind: 'money', amount: 99 } });
  const money = store.get().money;
  await sleep(3300); await net.poll(); await sleep(300);
  assert.equal(net.getStatus(), 'locked');
  assert.equal(store.get().money, money, 'no gift reached a locked save');
});
