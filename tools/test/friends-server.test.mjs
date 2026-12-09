// node --test tools/test/friends-server.test.mjs
// Invites and the Friendship Rod gifts against the real Worker code. Needs:  cd server && npx wrangler dev --port 8788
// (server/.dev.vars: ALLOW_TEST_HOOKS=true and FRIEND_GIFT_MIN_INTERVAL_MS=0)
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomKey, publicIdFromKey, formatCode } from '../../shared/names.js';
import { maxPlausibleLevel } from '../../shared/friends.js';
import { fishById } from '../../src/data/fish.js';

const BASE = process.env.SERVER_URL ?? 'http://127.0.0.1:8788';
const up = await fetch(`${BASE}/api/health`).then((r) => r.ok).catch(() => false);
if (!up) { console.log(`Skipping: no Worker at ${BASE}`); process.exit(0); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ipCounter = 10;
const nextIp = () => `198.51.100.${++ipCounter}`;
async function call(method, path, { key, ip, body } = {}) {
  const headers = { ...(key ? { 'x-player-key': key } : {}), ...(ip ? { 'cf-connecting-ip': ip } : {}), ...(body ? { 'content-type': 'application/json' } : {}) };
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(BASE + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const data = await res.json().catch(() => null);
    if (res.status === 429 && data?.error === 'slow_down' && attempt < 8) { await sleep(((Number(res.headers.get('retry-after')) || 1) + 0.2) * 1000); continue; }
    return { status: res.status, data };
  }
}
let n = 0;
// a player on their own address; ref is the inviter's id
async function player(prefix, { ref, ip = nextIp() } = {}) {
  const key = randomKey(), id = await publicIdFromKey(key);
  const name = `${prefix}${Date.now().toString(36).slice(-3)}${++n}`.slice(0, 16);
  const r = await call('POST', '/api/register', { key, ip, body: { name, ...(ref ? { ref } : {}) } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  return { key, id, name, ip, code: formatCode(id), invite: r.data.invite };
}
const ping = (p, level, ip = p.ip) => call('POST', '/api/ping', { key: p.key, ip, body: { level } });
const play = (p, minutes) => call('POST', '/api/dev/play', { body: { code: p.id, ms: minutes * 60000 } });
const info = async (p) => (await call('GET', '/api/friendship', { key: p.key })).data;
// A counts B: B joins with A's link, plays an hour and reaches level 25
async function linked(aLevel = 40, bLevel = 25) {
  const a = await player('Inviter'), b = await player('Invited', { ref: a.id });
  assert.equal(b.invite, 'recorded');
  await play(b, 61); await ping(b, bLevel); await ping(a, aLevel);
  assert.equal((await info(a)).counted, 1, 'the invite counts');
  return { a, b };
}
// every fish gets a weight inside its own range, so a rejection is about the rule being tested and not about a silly weight
const gift = (p, fishId, extra = {}) => call('POST', '/api/friend-gift', { key: p.key, body: { catch: { fishId, kg: fishById[fishId].kg[0], size: null, mutations: [], rod: 'friendshiprod', ...extra } } });
const choose = (p, code) => call('POST', '/api/friendship/choose', { key: p.key, body: { code } });
const inbox = async (p) => (await ping(p, 30)).data.gifts;
const claim = (p, id) => call('POST', '/api/gifts/claim', { key: p.key, body: { id } });

test('setup', async () => { assert.equal((await call('POST', '/api/dev/reset', { body: {} })).status, 200); });

test('an invite link records "invited by" once, and never for yourself, strangers or a second inviter', async () => {
  const a = await player('Alice');
  const b = await player('Bob', { ref: a.id });
  assert.equal(b.invite, 'recorded');
  assert.equal((await info(b)).invitedBy.name, a.name);
  assert.equal((await info(a)).invitees[0].name, b.name);
  assert.equal((await info(a)).counted, 0, 'not counted yet: no level, no playtime');
  // a second registration with another inviter changes nothing (one inviter per player)
  const c = await player('Carol');
  const again = await call('POST', '/api/register', { key: b.key, ip: nextIp(), body: { name: b.name, ref: c.id } });
  assert.equal(again.data.invite, 'none');
  assert.equal((await info(b)).invitedBy.name, a.name);
  // self-invite, an unknown inviter, and an existing player cannot be invited later
  const key = randomKey(), id = await publicIdFromKey(key);
  assert.equal((await call('POST', '/api/register', { key, ip: nextIp(), body: { name: `Selfie${n++}`, ref: id } })).data.invite, 'self');
  assert.equal((await player('Ghosted', { ref: 'AAAAAAAAAAAA' })).invite, 'unknown_inviter');
  const veteran = await player('Veteran');
  assert.equal((await call('POST', '/api/register', { key: veteran.key, ip: nextIp(), body: { name: veteran.name, ref: a.id } })).data.invite, 'none');
});

test('alt accounts: the same address as the inviter is rejected, and one address can only bring in a few players a day', async () => {
  const a = await player('Host', { ip: '203.0.113.50' });
  assert.equal((await player('Alt', { ref: a.id, ip: '203.0.113.50' })).invite, 'same_address', 'an account on the inviter\'s own address');
  for (let i = 0; i < 3; i++) assert.equal((await player('Pal', { ref: a.id, ip: '203.0.113.77' })).invite, 'recorded', `invite ${i + 1} from one address`);
  assert.equal((await player('Pal', { ref: a.id, ip: '203.0.113.77' })).invite, 'address_limit', 'the fourth from the same address in a day');
  const other = await player('Other');
  assert.equal((await player('Pal', { ref: other.id, ip: '203.0.113.77' })).invite, 'address_limit', 'the limit is per address, not per inviter');
});

test('one player can only invite so many per day', async () => {
  const a = await player('Popular');
  let recorded = 0, blocked = null;
  for (let i = 0; i < 12; i++) { const r = await player('Fan', { ref: a.id }); if (r.invite === 'recorded') recorded++; else blocked = r.invite; }
  assert.equal(recorded, 10, 'invitesPerPlayerPerDay');
  assert.equal(blocked, 'inviter_limit');
});

test('an invite counts only at level 25 AND about 60 minutes of real playtime; a fake level does not count', async () => {
  const a = await player('Host2'), b = await player('Guest', { ref: a.id });
  await ping(b, 25);
  assert.equal((await info(a)).counted, 0, 'level 25 but no playtime');
  await play(b, 30); await ping(b, 40);
  assert.equal((await info(a)).counted, 0, 'half an hour is not enough');
  await play(b, 31); await ping(b, 24);
  assert.equal((await info(a)).counted, 0, 'an hour but level 24');
  await ping(b, 1000);
  assert.equal((await info(a)).counted, 0, 'level 1000 after an hour is not believable, so it does not count');
  assert.ok(maxPlausibleLevel(61) < 1000);
  await ping(b, 25);
  const after = await info(a);
  assert.equal(after.counted, 1);
  assert.equal(after.invitees[0].counted, true);
  assert.equal((await info(b)).invitedBy.counted, true);
  // time is the server's: heartbeats a moment apart earn almost nothing
  const c = await player('Quick', { ref: a.id });
  for (let i = 0; i < 3; i++) await ping(c, 25);
  assert.ok((await info(a)).invitees.find((x) => x.name === c.name).minutes < 1);
});

test('only counted friends can be chosen to receive copies', async () => {
  const a = await player('Chooser'), b = await player('Pending', { ref: a.id }), stranger = await player('Stranger');
  assert.equal((await choose(a, b.code)).status, 409, 'an invite that has not counted yet cannot be chosen');
  assert.equal((await choose(a, stranger.code)).status, 409, 'someone who is not linked cannot be chosen');
  assert.equal((await choose(a, 'not a code')).status, 400);
  await play(b, 61); await ping(b, 25);
  const ok = await choose(a, b.code);
  assert.equal(ok.status, 200);
  assert.equal((await info(a)).friend.name, b.name);
  assert.equal((await choose(b, a.code)).status, 200, 'the invited player can choose their inviter once counted');
  assert.equal((await choose(a, null)).status, 200);
  assert.equal((await info(a)).friend, null);
});

test('a copy of a catch reaches the friend as "A gift from <name>", and the sender keeps their own', async () => {
  const { a, b } = await linked(40, 25);
  assert.equal((await gift(b, 'cod')).status, 409, 'no friend chosen yet');
  await choose(b, a.code);
  const sent = await gift(b, 'cod', { kg: 11.9, size: 'giant', mutations: ['golden'] });
  assert.equal(sent.status, 200, JSON.stringify(sent.data));
  assert.equal(sent.data.to, a.name);
  const waiting = (await inbox(a)).filter((g) => g.kind === 'fish');
  assert.equal(waiting.length, 1);
  const got = await claim(a, waiting[0].id);
  assert.deepEqual([got.data.gift.fishId, got.data.gift.mutations, got.data.gift.from], ['cod', ['golden'], b.name]);
  assert.equal((await claim(a, waiting[0].id)).status, 409, 'claimed once');
  assert.equal((await inbox(b)).filter((g) => g.kind === 'fish').length, 0, 'it was a copy for the friend, nothing comes back');
  // offline friends claim it later: nothing is lost if they do not check in
  await gift(b, 'sardine');
  assert.equal((await inbox(a)).filter((g) => g.kind === 'fish').length, 1);
});

test('what cannot be gifted: Exotic, Secret, global fish, made-up fish, other rods, and levels that are too low', async () => {
  const { a, b } = await linked(40, 25);
  await choose(b, a.code);
  assert.equal((await gift(b, 'zeusfish')).data.error, 'not_giftable', 'Exotic');
  assert.equal((await gift(b, 'sashaturtle', { kg: 8.5 })).data.error, 'not_giftable', 'Secret');
  for (const id of ['orca', 'megalodon', 'narwhal']) assert.equal((await gift(b, id)).data.error, 'not_giftable', `global ${id}`);
  assert.equal((await gift(b, 'cod', { rod: 'bamboo' })).data.error, 'bad_rod', 'a catch from another rod');
  assert.equal((await gift(b, 'cod', { rod: undefined })).data.error, 'bad_rod');
  assert.equal((await gift(b, 'cod', { mutations: ['godmode'] })).status, 400);
  assert.equal((await inbox(a)).filter((g) => g.kind === 'fish').length, 0, 'none of those arrived');
  // the inviter's side needs level 40, the invited side level 25 (as the server last saw it)
  await choose(a, b.code);
  await ping(a, 39);
  assert.equal((await gift(a, 'cod')).data.error, 'level_low');
  await ping(a, 40);
  assert.equal((await gift(a, 'cod')).status, 200);
  const low = await player('Low', {});
  assert.equal((await gift(low, 'cod')).status, 409, 'no link at all');
});

test('impossible gift claims strike the sender like any other fake', async () => {
  const { a, b } = await linked();
  await choose(b, a.code);
  for (let i = 0; i < 3; i++) await gift(b, 'cod', { kg: 9000 });
  assert.equal((await call('GET', `/api/profile?code=${b.code}`)).status, 404, 'flagged after three');
  assert.equal((await gift(b, 'cod')).status, 409, 'a flagged player cannot send gifts');
});

test('daily caps: 20 gifts per friend in total, and only 1 Mythic per day per player', async () => {
  const { a, b } = await linked();
  await choose(b, a.code);
  assert.equal((await gift(b, 'phantomray')).status, 200, 'the first Mythic of the day is fine');
  assert.equal((await gift(b, 'hexeel')).data.error, 'mythic_cap', 'the second one is not');
  for (let i = 0; i < 19; i++) assert.equal((await gift(b, 'cod')).status, 200, `gift ${i + 2} of 20`);
  assert.equal((await gift(b, 'cod')).data.error, 'friend_cap', 'the 21st gift to one friend in a day, Mythic included');
  assert.equal((await gift(b, 'phantomray')).data.error, 'friend_cap');
  // the cap is per sender and friend: someone else is not affected, and the other direction has its own count
  await choose(a, b.code);
  assert.equal((await gift(a, 'phantomray')).status, 200, 'the other player has their own Mythic for the day');
  // a new UTC day resets everything
  await call('POST', '/api/dev/time', { body: { offsetMs: 26 * 3600000 } });
  assert.equal((await gift(b, 'phantomray')).status, 200, 'a new day: Mythic again');
  assert.equal((await gift(b, 'cod')).status, 200);
  await call('POST', '/api/dev/time', { body: { offsetMs: 0 } });
});

test('the invite and the friend list are private to the player; nobody else can read or change them', async () => {
  const { a, b } = await linked();
  const stranger = await player('Nosy');
  assert.equal((await call('GET', '/api/friendship')).status, 401);
  assert.equal((await info(stranger)).linked.length, 0);
  assert.equal((await choose(stranger, a.code)).status, 409);
  assert.ok(!JSON.stringify(await info(stranger)).includes(b.name));
});
