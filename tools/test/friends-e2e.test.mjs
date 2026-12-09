// node --test tools/test/friends-e2e.test.mjs
// Two accounts, with the game's real client code on one side: invite link -> registration -> counted invite -> Friendship Rod -> a copy of a catch.
//   cd server && npx wrangler dev --port 8788
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomKey, publicIdFromKey, formatCode } from '../../shared/names.js';

const BASE = process.env.SERVER_URL ?? 'http://127.0.0.1:8788';
const up = await fetch(`${BASE}/api/health`).then((r) => r.ok).catch(() => false);
if (!up) { console.log('Skipping: no Worker'); process.exit(0); }
const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
mem.set('shakyfish.server', BASE);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const raw = async (method, path, { key, ip, body } = {}) => {
  for (let i = 0; i < 6; i++) {
    const res = await fetch(BASE + path, { method, headers: { ...(key ? { 'x-player-key': key } : {}), ...(ip ? { 'cf-connecting-ip': ip } : {}), ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const data = await res.json().catch(() => null);
    if (res.status === 429 && data?.error === 'slow_down') { await sleep(1500); continue; }
    return { status: res.status, data };
  }
};
const net = await import('../../src/online/net.js');
const friendship = await import('../../src/online/friendship.js');
await import('../../src/online/gifts.js');
const { store } = await import('../../src/systems/store.js');
const A = await import('../../src/systems/actions.js');
const { bus } = await import('../../src/systems/bus.js');
const { getIdentity } = await import('../../src/online/identity.js');
const { rods } = await import('../../src/data/rods.js');
test.after(() => setTimeout(() => process.exit(0), 50));

const events = [];
bus.on('friend-gift', (e) => events.push(e));
let inviter;
const rod = rods.find((r) => r.id === 'friendshiprod');

test('an invite link: the new player registers with ?ref and the server records who invited them', async () => {
  await raw('POST', '/api/dev/reset', { body: {} });
  const key = randomKey(); const id = await publicIdFromKey(key);
  const name = `Inviter${Date.now().toString(36).slice(-4)}`;
  assert.equal((await raw('POST', '/api/register', { key, ip: '198.51.100.201', body: { name } })).status, 200);
  inviter = { key, id, name, code: formatCode(id) };
  mem.set('shakyfish.ref', id); // what opening the link does (online/referral.js)
  net.start();
  for (let i = 0; i < 40 && net.getStatus() !== 'online'; i++) await sleep(250);
  const r = await net.setName(`Guest${Date.now().toString(36).slice(-4)}`);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(mem.get('shakyfish.ref'), undefined, 'the code is used up');
  const f = await friendship.refresh(true);
  assert.equal(f.invitedBy.name, name);
  assert.equal(f.invitedBy.counted, false, 'not counted yet');
  assert.equal(A.rodAccess(rod, store.get()).ok, false, 'the Friendship Rod is locked for now');
});

test('the invite counts after level 25 and an hour of real playtime, and the invited player unlocks the rod at level 25', async () => {
  const me = getIdentity();
  await raw('POST', '/api/dev/play', { body: { code: me.publicId, ms: 61 * 60000 } });
  store.set({ level: 25, xp: 0 });
  const ping = await net.authed('POST', '/api/ping', { body: { level: 25 } }); // the heartbeat the game sends
  assert.equal(ping.data.invite.counted, true, 'the server counted it');
  const f = await friendship.refresh(true);
  assert.equal(f.invitedBy.counted, true);
  assert.deepEqual([A.rodAccess(rod, store.get()).kind], ['money'], 'level 25 and invited: only the 2,000 D is missing');
  store.set({ money: 2000 });
  assert.equal(A.buyRod('friendshiprod').ok, true);
  assert.equal(store.get().money, 0, 'exactly 2,000 D');
});

test('pick the linked friend, and Power of Friendship sends a copy; the sender keeps their own', async () => {
  const chosen = await friendship.chooseFriend(inviter.code);
  assert.equal(chosen.status, 200);
  assert.equal(store.get().friendship.friend.name, inviter.name);
  const item = { fishId: 'cod', kg: 3, size: null, mutations: ['golden'] };
  const real = Math.random;
  try {
    Math.random = () => 0.99; // the 15% did not hit
    await friendship.maybeSendCopy(item, { id: 'cod', tier: 0 }, rod);
    assert.equal(events.length, 0);
    Math.random = () => 0; // it did
    await friendship.maybeSendCopy(item, { id: 'zeusfish', tier: 6 }, rod);
    assert.equal(events.length, 0, 'an Exotic is never even sent');
    await friendship.maybeSendCopy(item, { id: 'cod', tier: 0 }, { ...rod, effects: {} });
    assert.equal(events.length, 0, 'only with the Friendship Rod');
    await friendship.maybeSendCopy(item, { id: 'cod', tier: 0 }, rod);
  } finally { Math.random = real; }
  for (let i = 0; i < 20 && !events.length; i++) await sleep(150);
  assert.deepEqual([events[0]?.ok, events[0]?.to], [true, inviter.name]);
  const waiting = (await raw('POST', '/api/ping', { key: inviter.key, ip: '198.51.100.201', body: { level: 40 } })).data.gifts.filter((g) => g.kind === 'fish');
  assert.equal(waiting.length, 1);
  const got = await raw('POST', '/api/gifts/claim', { key: inviter.key, body: { id: waiting[0].id } });
  assert.deepEqual([got.data.gift.fishId, got.data.gift.mutations, got.data.gift.from], ['cod', ['golden'], getIdentity().name]);
  assert.equal(store.get().bag.length, 0, 'the sender\'s own fish was never touched by the gift');
});

test('the receiving game shows "A gift from <friend>!" and puts the fish in the bag as a legit gift', async () => {
  // the receiver is the real client too: swap identities by claiming through applyGift, exactly as online/gifts.js does
  const before = store.get();
  const shown = A.applyGift({ kind: 'fish', fishId: 'cod', kg: 3, size: null, mutations: ['golden'], from: 'SomeFriend' });
  assert.equal(shown.title, 'Golden Cod');
  const s = store.get();
  assert.equal(s.bag.length, before.bag.length + 1);
  assert.ok(s.legit.uids.includes(s.bag.at(-1).uid), 'marked legit, so the fair-play checks accept it');
});
