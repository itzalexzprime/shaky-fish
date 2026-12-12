// node --test tools/test/server-admin.test.mjs
// Needs the Worker running locally with test hooks and an ADMIN_KEY in server/.dev.vars:
//   cd server && npx wrangler dev --port 8788      (SERVER_URL overrides the address)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { randomKey, publicIdFromKey, formatCode } from '../../shared/names.js';
import { EVENTS } from '../../shared/events.js';
import { CONSOLATION_NOTE } from '../../server/src/admin-state.js';
const real = (gifts) => gifts.filter((g) => g.note !== CONSOLATION_NOTE); // the 15,000 D thank-you is tested on its own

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
    // like a real client, back off when the Worker says slow_down (its per-address limit); a lockout is not retried
    if (res.status === 429 && data?.error === 'slow_down' && attempt < 6) { await sleep(((Number(res.headers.get('retry-after')) || 1) + 0.2) * 1000); continue; }
    return { status: res.status, data };
  }
};
const state = async () => (await call('GET', `/api/state?t=${Math.random()}`, { admin: null })).data; // a changing query string skips the 3 s edge cache
let n = 0;
async function newPlayer(prefix = 'Gifted') {
  const key = randomKey();
  const id = await publicIdFromKey(key);
  const name = `${prefix}${Date.now().toString(36).slice(-4)}${++n}`.slice(0, 16);
  assert.equal((await call('POST', '/api/register', { key, admin: null, body: { name } })).status, 200);
  return { key, id, name, code: formatCode(id) };
}
const ping = (p, level = 12) => call('POST', '/api/ping', { key: p.key, admin: null, body: { level } });

test('setup', async () => { assert.equal((await call('POST', '/api/dev/reset', { admin: null, body: {} })).status, 200); });

test('a wrong, missing or short key is refused; the right key works', async () => {
  assert.equal((await call('GET', '/api/admin/overview', { admin: null })).status, 403);
  assert.equal((await call('GET', '/api/admin/overview', { admin: 'wrong-key-wrong-key-wrong' })).status, 403);
  assert.equal((await call('GET', '/api/admin/overview', { admin: 'short' })).status, 403);
  assert.equal((await call('GET', '/api/admin/overview')).status, 200);
});

test('every one of the 15 events can be started and stopped, and the game state shows it', async () => {
  assert.equal(EVENTS.length, 15);
  for (const e of EVENTS) {
    const start = await call('POST', '/api/admin/event/start', { body: { id: e.id, minutes: 5 } });
    assert.equal(start.status, 200, `${e.id} did not start: ${JSON.stringify(start.data)}`);
    const live = (await state()).admin.events.find((x) => x.id === e.id);
    assert.ok(live, `${e.id} missing from /api/state`);
    assert.ok(live.endsAt > Date.now() + 4 * 60000 && live.endsAt < Date.now() + 6 * 60000, `${e.id} wrong end time`);
    const stop = await call('POST', '/api/admin/event/stop', { body: { id: e.id } });
    assert.equal(stop.status, 200);
    assert.ok(!(await state()).admin.events.some((x) => x.id === e.id), `${e.id} still running after stop`);
  }
  await call('POST', '/api/admin/event/start', { body: { id: 'luckyhour' } });
  await call('POST', '/api/admin/event/start', { body: { id: 'xprush', minutes: 10 } });
  assert.equal((await state()).admin.events.length, 2);
  await call('POST', '/api/admin/event/stop', { body: {} });
  assert.equal((await state()).admin.events.length, 0, 'stopping with no id stops everything');
});

test('bad event requests are refused', async () => {
  assert.equal((await call('POST', '/api/admin/event/start', { body: { id: 'nope' } })).status, 400);
  assert.equal((await call('POST', '/api/admin/event/start', { body: { id: 'luckyhour', minutes: 0 } })).status, 400);
  assert.equal((await call('POST', '/api/admin/event/start', { body: { id: 'luckyhour', minutes: 99999 } })).status, 400);
});

test('season, day or night and weather (including Rainbow) can be set, then cleared', async () => {
  const set = await call('POST', '/api/admin/world', { body: { season: 'summer', night: true, weather: 'rainbow', minutes: 30 } });
  assert.equal(set.status, 200);
  let w = (await state()).admin.world;
  assert.deepEqual([w.season, w.night, w.weather], ['summer', true, 'rainbow']);
  assert.ok(w.until > Date.now());
  await call('POST', '/api/admin/world', { body: { weather: 'storm' } }); // until cleared
  w = (await state()).admin.world;
  assert.equal(w.weather, 'storm'); assert.equal(w.season, 'summer'); assert.equal(w.until, null);
  assert.equal((await call('POST', '/api/admin/world', { body: { season: 'monsoon' } })).status, 400);
  assert.equal((await call('POST', '/api/admin/world', { body: {} })).status, 400);
  assert.equal((await call('POST', '/api/admin/world/clear', { body: {} })).status, 200);
  assert.equal((await state()).admin.world, null, 'back to the normal clock');
});

test('a global fish can be spawned, and the counters reset', async () => {
  for (const id of ['orca', 'megalodon', 'narwhal']) {
    const r = await call('POST', '/api/admin/fish/spawn', { body: { species: id } });
    assert.equal(r.status, 200, id);
    const sp = (await state()).species;
    assert.ok(sp.find((s) => s.id === id).spot, `${id} has no spot after spawning`);
    assert.equal(sp.filter((s) => s.spot).length, 1, 'only the spawned species is out');
  }
  await call('POST', '/api/dev/species', { admin: null, body: { id: 'orca', left: 3 } });
  assert.equal((await call('POST', '/api/admin/fish/reset', { body: {} })).status, 200);
  const orca = (await state()).species.find((s) => s.id === 'orca');
  assert.equal(orca.left, orca.total);
  assert.equal((await call('POST', '/api/admin/fish/spawn', { body: { species: 'kraken' } })).status, 400);
});

test('the Sea Titan can be started once', async () => {
  assert.equal((await call('POST', '/api/admin/boss/start', { body: {} })).status, 200);
  assert.equal((await state()).boss.status, 'active');
  assert.equal((await call('POST', '/api/admin/boss/start', { body: {} })).status, 409);
});

test('announcements reach the feed', async () => {
  assert.equal((await call('POST', '/api/admin/announce', { body: { text: 'Sunday show starts now' } })).status, 200);
  assert.ok((await state()).feed.some((f) => f.text === 'Sunday show starts now' && f.kind === 'admin'));
  assert.equal((await call('POST', '/api/admin/announce', { body: { text: ' ' } })).status, 400);
});

test('gifts: one player, all online, everyone; each kind; claimed once', async () => {
  const me = await newPlayer('Itzfriend');
  const other = await newPlayer('Bystander');
  assert.equal(real((await ping(me)).data.gifts).length, 0);

  const kinds = [
    { kind: 'money', amount: 5000 }, { kind: 'xp', amount: 900 }, { kind: 'rod', rodId: 'stormcaller' },
    { kind: 'fish', fishId: 'cod', size: 'giant', mutations: ['golden', 'greedy'] }, { kind: 'relic', relicId: 'pebble', count: 3 }, { kind: 'enchant', enchantId: 'lucky' },
  ];
  for (const gift of kinds) {
    const r = await call('POST', '/api/admin/gift', { body: { target: 'player', player: me.code, gift, note: 'for you' } });
    assert.equal(r.status, 200, `${gift.kind}: ${JSON.stringify(r.data)}`);
  }
  const waiting = real((await ping(me)).data.gifts);
  assert.equal(waiting.length, kinds.length);
  assert.equal(real((await ping(other)).data.gifts).length, 0, 'gifts for one player do not reach another');
  const first = await call('POST', '/api/gifts/claim', { key: me.key, admin: null, body: { id: waiting[waiting.length - 1].id } });
  assert.equal(first.status, 200);
  assert.ok(['money', 'xp', 'rod', 'fish', 'relic', 'enchant'].includes(first.data.gift.kind));
  assert.equal((await call('POST', '/api/gifts/claim', { key: me.key, admin: null, body: { id: waiting[waiting.length - 1].id } })).status, 409, 'claimed once');
  assert.equal((await call('POST', '/api/gifts/claim', { key: other.key, admin: null, body: { id: waiting[0].id } })).status, 409, 'not for them');
  const fishGift = waiting.find((g) => g.kind === 'fish');
  const claimed = await call('POST', '/api/gifts/claim', { key: me.key, admin: null, body: { id: fishGift.id } });
  assert.deepEqual([claimed.data.gift.fishId, claimed.data.gift.size, claimed.data.gift.mutations], ['cod', 'giant', ['golden', 'greedy']]);

  // all online players: both have pinged just now
  const online = await call('POST', '/api/admin/gift', { body: { target: 'online', gift: { kind: 'money', amount: 100 } } });
  assert.equal(online.status, 200);
  assert.ok(online.data.recipients >= 2);
  const late = await newPlayer('Latecomer'); // never pinged: not online, so no gift...
  assert.ok(!(await ping(late)).data.gifts.some((g) => g.id === online.data.id));
  // ...but 'everyone' reaches players who join later, and can be claimed later
  const all = await call('POST', '/api/admin/gift', { body: { target: 'everyone', gift: { kind: 'money', amount: 777 } } });
  assert.equal(all.status, 200);
  assert.ok((await ping(late)).data.gifts.some((g) => g.id === all.data.id));
});

test('impossible gifts are refused', async () => {
  const bad = [
    { kind: 'rod', rodId: 'nope' }, { kind: 'money', amount: -5 }, { kind: 'money', amount: 1e15 }, { kind: 'xp', amount: 1.5 },
    { kind: 'fish', fishId: 'nope' }, { kind: 'relic', relicId: 'pebble', count: 5000 }, { kind: 'enchant', enchantId: 'nope' }, { kind: 'banana' },
  ];
  for (const gift of bad) assert.equal((await call('POST', '/api/admin/gift', { body: { target: 'everyone', gift } })).status, 400, JSON.stringify(gift));
  assert.equal((await call('POST', '/api/admin/gift', { body: { target: 'player', player: 'nonsense', gift: { kind: 'money', amount: 5 } } })).status, 400);
});

test('players can be flagged and unflagged from the panel, and the overview shows who is online', async () => {
  const p = await newPlayer('Suspect');
  await ping(p, 42);
  let o = (await call('GET', '/api/admin/overview')).data;
  assert.ok(o.online.some((x) => x.name === p.name && x.level === 42 && x.flagged === false));
  assert.equal((await call('POST', '/api/admin/player/flag', { body: { code: p.code, flag: true, reason: 'testing' } })).status, 200);
  o = (await call('GET', '/api/admin/overview')).data;
  assert.ok(o.flagged.some((x) => x.name === p.name && x.reason === 'testing'));
  assert.ok(o.online.find((x) => x.name === p.name).flagged);
  assert.equal((await call('POST', '/api/admin/player/flag', { body: { code: p.code, flag: false } })).status, 200);
  assert.ok(!(await call('GET', '/api/admin/overview')).data.flagged.some((x) => x.name === p.name));
  assert.equal((await call('POST', '/api/admin/player/flag', { body: { code: 'AAAA-AAAA-AAAA', flag: true } })).status, 404);
  assert.ok(o.usage.requestsToday >= 0 && 'high' in o.usage, 'the overview reports free-plan usage');
});

test('every action is in the audit log', async () => {
  const log = (await call('GET', '/api/admin/audit?limit=300')).data.audit;
  const seen = new Set(log.map((a) => a.action));
  for (const a of ['event.start', 'event.stop', 'world.set', 'world.clear', 'fish.spawn', 'fish.reset', 'boss.start', 'announce', 'gift', 'player.flag', 'player.unflag']) assert.ok(seen.has(a), `no audit entry for ${a}`);
  assert.ok(log.every((a) => a.ts > 0 && a.actor && a.detail));
  assert.equal((await call('GET', '/api/admin/audit', { admin: null })).status, 403);
});

test('the 15,000 D thank-you is ONLY for players who were offline for the whole show', async () => {
  await call('POST', '/api/dev/reset', { admin: null, body: {} });
  const thanks = (gifts) => gifts.filter((g) => g.note === CONSOLATION_NOTE);
  const online = await newPlayer('Showgoer');
  const away = await newPlayer('Awayfromkb'); // registered, but not in the game during the show: never pings until it is over
  const observer = await newPlayer('Observer');
  await ping(online); // the only one online when the show starts
  assert.equal(thanks((await ping(observer)).data.gifts).length, 0, 'nothing is paid before a panel event (a natural meteor shower never calls the panel)');
  // the show: a panel event and a gift to everyone online
  assert.equal((await call('POST', '/api/admin/event/start', { body: { id: 'luckyhour', minutes: 5 } })).status, 200);
  assert.equal((await call('POST', '/api/admin/gift', { body: { target: 'online', gift: { kind: 'money', amount: 777 } } })).status, 200);
  // the player who was online gets the event gift and NO thank-you
  const mine = (await ping(online)).data.gifts;
  assert.equal(thanks(mine).length, 0, 'someone who was online for the event gets no 15,000 D');
  assert.equal(mine.length, 1, 'but still gets the gift sent to everyone online');
  // someone who logs in while the show is still running saw it too: no thank-you, now or later
  const visitor = await newPlayer('Visitor');
  assert.equal(thanks((await ping(visitor)).data.gifts).length, 0, 'logging in during the show means seeing it');
  // more panel events in the same show do not start another one
  await call('POST', '/api/admin/event/start', { body: { id: 'xprush', minutes: 5 } });
  // the show is over (20 minutes later)
  await call('POST', '/api/dev/time', { admin: null, body: { offsetMs: 25 * 60000 } });
  const back = (await ping(away)).data.gifts;
  assert.equal(back.length, 1, 'a player who was offline for the whole show gets exactly the thank-you and nothing else');
  assert.equal(back[0].note, CONSOLATION_NOTE);
  const claim = await call('POST', '/api/gifts/claim', { key: away.key, admin: null, body: { id: back[0].id } });
  assert.deepEqual(claim.data.gift, { kind: 'money', amount: 15000 });
  assert.equal((await call('POST', '/api/gifts/claim', { key: away.key, admin: null, body: { id: back[0].id } })).status, 409, 'once');
  assert.equal(thanks((await ping(online)).data.gifts).length, 0, 'still nothing for the one who was online');
  assert.equal(thanks((await ping(visitor)).data.gifts).length, 0, 'still nothing for the one who logged in during the show');
  assert.equal(thanks((await ping(observer)).data.gifts).length, 0, 'the observer pinged before the show, so was not offline either... and never sees it as new');
  const late = await newPlayer('Latecomer'); // made an account after the show started: was never part of it, so no free money from new accounts
  assert.equal(thanks((await ping(late)).data.gifts).length, 0, 'accounts created after the show started never get the thank-you');
  // a later show (12+ hours on) pays again, to whoever misses that one
  const away2 = await newPlayer('Awayagain'); // registered, stays away for the second show
  await call('POST', '/api/dev/time', { admin: null, body: { offsetMs: 14 * 3600000 } });
  await call('POST', '/api/admin/event/start', { body: { id: 'fastbites', minutes: 5 } });
  await call('POST', '/api/dev/time', { admin: null, body: { offsetMs: 14 * 3600000 + 20 * 60000 } });
  assert.equal(thanks((await ping(away2)).data.gifts).length, 1, 'the next show pays again, to someone who missed it');
  await call('POST', '/api/dev/time', { admin: null, body: { offsetMs: 0 } });
  assert.ok((await call('GET', '/api/admin/audit?limit=300')).data.audit.some((a) => a.action === 'consolation'));
});

test('joining an event late still gets it; only missing all of it pays the thank-you', async () => {
  await call('POST', '/api/dev/reset', { admin: null, body: {} });
  const thanks = (r) => r.data.gifts.filter((g) => g.note === CONSOLATION_NOTE);
  const late = await newPlayer('Lateone');
  const missed = await newPlayer('Missedit');
  await call('POST', '/api/admin/event/start', { body: { id: 'luckyhour', minutes: 60 } });
  // half way through: the event is still handed out, and arriving now counts as being there
  await call('POST', '/api/dev/time', { admin: null, body: { offsetMs: 30 * 60000 } });
  const seen = await ping(late);
  assert.ok(seen.data.admin.events.some((e) => e.id === 'luckyhour'), 'a late joiner gets the running event');
  assert.equal(thanks(seen).length, 0);
  // stopped early: whoever arrives afterwards skipped the whole event
  await call('POST', '/api/admin/event/stop', { body: { id: 'luckyhour' } });
  await call('POST', '/api/dev/time', { admin: null, body: { offsetMs: 31 * 60000 } });
  assert.equal(thanks(await ping(missed)).length, 1, 'arriving after Stop means the whole event was missed');
  // a short event is over when it is over, not five minutes later
  await call('POST', '/api/dev/reset', { admin: null, body: {} });
  const afterwards = await newPlayer('Afterwards');
  await call('POST', '/api/admin/event/start', { body: { id: 'fastbites', minutes: 1 } });
  await call('POST', '/api/dev/time', { admin: null, body: { offsetMs: 3 * 60000 } });
  assert.equal(thanks(await ping(afterwards)).length, 1, 'a 1-minute event is missed by someone arriving at minute 3');
  await call('POST', '/api/dev/time', { admin: null, body: { offsetMs: 0 } });
});

test('five wrong keys lock the address out, even for the right key; the key itself is never echoed', async () => {
  await call('POST', '/api/dev/reset', { admin: null, body: {} });
  for (let i = 0; i < 5; i++) assert.equal((await call('GET', '/api/admin/overview', { admin: `wrong-key-number-${i}-padding` })).status, 403);
  const locked = await call('GET', '/api/admin/overview');
  assert.equal(locked.status, 429);
  assert.ok(!JSON.stringify(locked.data).includes(KEY));
  await call('POST', '/api/dev/reset', { admin: null, body: {} }); // test hook clears the lockout
  assert.equal((await call('GET', '/api/admin/overview')).status, 200);
});
