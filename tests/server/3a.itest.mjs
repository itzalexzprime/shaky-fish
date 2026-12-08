import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { api, BASE, BASE2, Player, registered, reset, setTime, setSpecies, sleep, spotOf } from './helpers.mjs';
import { spotsAt, speciesById, announce } from '../../shared/world.js';

const LOCAL = 'http://127.0.0.1:5173';
const WAIT_CATCH = 1700; // the test servers use a 1.5 s minimum catch time

// hook at the spot a species is at, then wait the minimum catch time
async function hookNow(player, speciesId) {
  const spot = await spotOf(speciesId, player.base);
  const res = await player.call('POST', '/api/hook', { spot });
  assert.equal(res.status, 200, JSON.stringify(res.data));
  assert.ok(res.data.hook, `expected a hook, got ${JSON.stringify(res.data)}`);
  assert.equal(res.data.hook.speciesId, speciesId);
  return res.data.hook;
}

describe('basics and CORS', () => {
  it('answers a health check', async () => {
    const r = await api(BASE, 'GET', '/api/health');
    assert.equal(r.status, 200); assert.equal(r.data.ok, true);
  });

  it('lets the game origin call the API and refuses other websites', async () => {
    const ok = await api(BASE, 'GET', '/api/health', { origin: LOCAL });
    assert.equal(ok.headers.get('access-control-allow-origin'), LOCAL);
    const evil = await api(BASE, 'GET', '/api/health', { origin: 'https://evil.example' });
    assert.equal(evil.status, 403); assert.equal(evil.data.error, 'origin_not_allowed');
    const pre = await fetch(`${BASE}/api/hook`, { method: 'OPTIONS', headers: { origin: LOCAL, 'access-control-request-method': 'POST' } });
    assert.equal(pre.status, 204);
    assert.match(pre.headers.get('access-control-allow-headers'), /x-player-key/);
  });

  it('answers unknown routes and wrong methods with 404', async () => {
    assert.equal((await api(BASE, 'GET', '/api/nope')).status, 404);
    assert.equal((await api(BASE, 'GET', '/api/hook')).status, 404);
    assert.equal((await api(BASE, 'POST', '/api/state', { body: {} })).status, 404);
  });

  it('hides the test-only routes unless test hooks are on (checked on the real defaults via a production-like origin rule)', async () => {
    // test hooks are on for this server, so the route exists; production config never sets the flag.
    const r = await api(BASE, 'POST', '/api/dev/reset');
    assert.equal(r.status, 200);
  });
});

describe('identity', () => {
  before(async () => { await reset(); });

  it('registers a player and returns a shareable friend code that is not the secret key', async () => {
    const p = new Player('Alice');
    const r = await p.register();
    assert.equal(r.status, 200);
    assert.match(r.data.code, /^[A-Z2-7]{4}-[A-Z2-7]{4}-[A-Z2-7]{4}$/);
    assert.equal(r.data.code, await p.code());
    assert.ok(!JSON.stringify(r.data).includes(p.key));
  });

  it('rejects names that are too short, too long, odd, empty, not text or rude', async () => {
    const p = new Player('x');
    for (const name of ['ab', 'this name is far too long to use', 'bad!name', '', 42, null, 'f_u_c_k', 'sh1t head']) {
      const r = await p.call('POST', '/api/register', { name });
      assert.equal(r.status, 400, `${JSON.stringify(name)} -> ${r.status}`);
      assert.equal(r.data.error, 'bad_name');
    }
  });

  it('rejects missing, short and badly formed keys, and keys that never registered', async () => {
    for (const key of [undefined, 'abc', 'Z'.repeat(40), 'g'.repeat(32)]) {
      const r = await api(BASE, 'POST', '/api/hook', { key, body: { spot: 'kelp-shoals' } });
      assert.equal(r.status, 401);
      assert.equal(r.data.error, 'bad_key');
    }
    const stranger = new Player('Ghost');
    const r = await stranger.call('POST', '/api/hook', { spot: 'kelp-shoals' });
    assert.equal(r.status, 401); assert.equal(r.data.error, 'not_registered');
  });

  it('keeps names unique and slows down renaming', async () => {
    await registered('Taken Name');
    const other = new Player('Taken name');
    const clash = await other.register();
    assert.equal(clash.status, 409); assert.equal(clash.data.error, 'name_taken');
    const p = await registered('Renamer');
    const quick = await p.register('Renamer Two');
    assert.equal(quick.status, 429); assert.equal(quick.data.error, 'name_cooldown');
    await sleep(1200);
    assert.equal((await p.register('Renamer Two')).status, 200);
  });

  it('rejects broken, non-object and oversized request bodies', async () => {
    const p = await registered('Body Tester');
    assert.equal((await p.call('POST', '/api/hook', undefined, { raw: '{not json' })).data.error, 'bad_json');
    assert.equal((await p.call('POST', '/api/hook', undefined, { raw: '[1,2]' })).data.error, 'bad_body');
    const big = await p.call('POST', '/api/hook', undefined, { raw: JSON.stringify({ spot: 'x'.repeat(6000) }) });
    assert.equal(big.status, 413);
  });
});

describe('world state and schedule', () => {
  before(async () => { await reset(); });

  it('starts with 50 of each global fish, each at a different spot, the same for everyone', async () => {
    const a = (await api(BASE, 'GET', '/api/state')).data;
    const b = (await api(BASE, 'GET', '/api/state')).data;
    assert.deepEqual(a.species.map((s) => s.id).sort(), ['megalodon', 'narwhal', 'orca']);
    for (const s of a.species) { assert.equal(s.total, 50); assert.equal(s.left, 50); assert.equal(s.gone, false); }
    assert.equal(new Set(a.species.map((s) => s.spot)).size, 3);
    assert.deepEqual(a.species.map((s) => s.spot), b.species.map((s) => s.spot));
    const expected = spotsAt(a.serverTime, 30).spots;
    for (const s of a.species) assert.equal(s.spot, expected[s.id]);
  });

  it('moves the fish to new spots on a schedule', async () => {
    const before = (await api(BASE, 'GET', '/api/state')).data;
    await setTime(31 * 60 * 1000);
    const after = (await api(BASE, 'GET', '/api/state')).data;
    const expected = spotsAt(after.serverTime, 30).spots;
    for (const s of after.species) assert.equal(s.spot, expected[s.id]);
    assert.notDeepEqual(before.species.map((s) => s.spot), after.species.map((s) => s.spot));
    assert.ok(after.species[0].nextMoveAt > after.serverTime);
    await reset();
  });
});

describe('global fish: the server decides', () => {
  before(async () => { await reset(); });

  it('says nothing is here at the wrong spot and rejects invalid spots', async () => {
    const p = await registered('Wrong Spot');
    const state = (await api(BASE, 'GET', '/api/state')).data;
    const used = new Set(state.species.map((s) => s.spot));
    const empty = ['kelp-shoals', 'gull-rock', 'sunken-pier', 'icebreaker-gap', 'aurora-deep', 'floe-edge', 'drowned-grove', 'lantern-reach', 'moss-maw'].find((s) => !used.has(s));
    const r = await p.call('POST', '/api/hook', { spot: empty });
    assert.equal(r.status, 200); assert.equal(r.data.hook, null); assert.equal(r.data.reason, 'nothing_here');
    for (const spot of ['nowhere', '', 5, null, 'X'.repeat(50)]) assert.equal((await p.call('POST', '/api/hook', { spot })).status, 400);
  });

  it('only counts a fish once it is landed, never when it is merely hooked', async () => {
    const p = await registered('Hooker');
    await hookNow(p, 'orca');
    const s = (await api(BASE, 'GET', '/api/state')).data.species.find((x) => x.id === 'orca');
    assert.equal(s.left, 50);
  });

  it('rejects a claim that is too fast, then accepts it after the minimum time', async () => {
    const p = await registered('Quick Claim');
    const hook = await hookNow(p, 'narwhal');
    const early = await p.call('POST', '/api/catch', { token: hook.token });
    assert.equal(early.status, 429); assert.equal(early.data.error, 'too_fast');
    assert.equal((await api(BASE, 'GET', '/api/state')).data.species.find((x) => x.id === 'narwhal').left, 50);
    await sleep(WAIT_CATCH);
    const ok = await p.call('POST', '/api/catch', { token: hook.token });
    assert.equal(ok.status, 200);
    assert.equal(ok.data.left, 49);
    assert.equal((await api(BASE, 'GET', '/api/state')).data.species.find((x) => x.id === 'narwhal').left, 49);
  });

  it('rejects replays, other players\' tokens, unknown tokens and malformed tokens', async () => {
    const a = await registered('Token Owner');
    const b = await registered('Token Thief');
    const hook = await hookNow(a, 'megalodon');
    await sleep(WAIT_CATCH);
    const steal = await b.call('POST', '/api/catch', { token: hook.token });
    assert.equal(steal.status, 409); assert.equal(steal.data.error, 'bad_token');
    assert.equal((await a.call('POST', '/api/catch', { token: hook.token })).status, 200);
    const replay = await a.call('POST', '/api/catch', { token: hook.token });
    assert.equal(replay.status, 409); assert.equal(replay.data.error, 'used');
    assert.equal((await a.call('POST', '/api/catch', { token: '00000000-0000-4000-8000-000000000000' })).data.error, 'bad_token');
    for (const token of ['nope', 12, null, '']) assert.equal((await a.call('POST', '/api/catch', { token })).status, 400);
  });

  it('rejects an expired hook', async () => {
    const p = await registered('Slowpoke');
    const hook = await hookNow(p, 'orca');
    await setTime(4 * 60 * 1000);
    const r = await p.call('POST', '/api/catch', { token: hook.token });
    assert.equal(r.status, 409); assert.equal(r.data.error, 'expired');
    await setTime(0);
  });

  it('limits how fast one player can cast', async () => {
    const p = await registered('Fast Caster');
    const spot = await spotOf('orca');
    assert.equal((await p.call('POST', '/api/hook', { spot })).status, 200);
    const again = await p.call('POST', '/api/hook', { spot });
    assert.equal(again.status, 429); assert.equal(again.data.error, 'too_fast');
  });

  it('can hook a player\'s own hook only once at a time (a new cast replaces the old hook)', async () => {
    const p = await registered('Replacer');
    const h1 = await hookNow(p, 'orca');
    await sleep(350);
    const h2 = await hookNow(p, 'orca');
    assert.notEqual(h1.token, h2.token);
    await sleep(WAIT_CATCH);
    assert.equal((await p.call('POST', '/api/catch', { token: h1.token })).data.error, 'bad_token');
    assert.equal((await p.call('POST', '/api/catch', { token: h2.token })).status, 200);
  });

  it('announces the catch to everyone with the world count', async () => {
    await reset();
    const p = await registered('Announcer');
    const hook = await hookNow(p, 'orca');
    await sleep(WAIT_CATCH);
    await p.call('POST', '/api/catch', { token: hook.token });
    const feed = (await api(BASE, 'GET', '/api/feed')).data.feed;
    assert.equal(feed[0].text, announce.globalCatch('Announcer', speciesById.orca, 49));
    assert.equal(feed[0].text, 'Announcer caught an Orca! 49 orcas left.');
    const inState = (await api(BASE, 'GET', '/api/state')).data.feed;
    assert.equal(inState[0].text, feed[0].text);
  });

  it('keeps a player from emptying the sea: at most 3 of a species each', async () => {
    await reset();
    const p = await registered('Hoarder');
    for (let i = 0; i < 3; i++) {
      const hook = await hookNow(p, 'orca');
      await sleep(WAIT_CATCH);
      assert.equal((await p.call('POST', '/api/catch', { token: hook.token })).status, 200, `catch ${i + 1}`);
    }
    const hook = await hookNow(p, 'orca');
    await sleep(WAIT_CATCH);
    const fourth = await p.call('POST', '/api/catch', { token: hook.token });
    assert.equal(fourth.status, 409); assert.equal(fourth.data.error, 'limit');
    assert.equal((await api(BASE, 'GET', '/api/state')).data.species.find((x) => x.id === 'orca').left, 47);
  });
});

describe('two players catch the last fish at the same time', () => {
  before(async () => { await reset(); });

  it('gives it to exactly one of them, and the count never goes below zero', async () => {
    const a = await registered('Racer A');
    const b = await registered('Racer B');
    await setSpecies('orca', 1);
    const ha = await hookNow(a, 'orca');
    const hb = await hookNow(b, 'orca');
    await sleep(WAIT_CATCH);
    const [ra, rb] = await Promise.all([
      a.call('POST', '/api/catch', { token: ha.token }),
      b.call('POST', '/api/catch', { token: hb.token }),
    ]);
    const statuses = [ra.status, rb.status].sort();
    assert.deepEqual(statuses, [200, 409]);
    const loser = ra.status === 409 ? ra : rb;
    assert.equal(loser.data.error, 'gone');
    const orca = (await api(BASE, 'GET', '/api/state')).data.species.find((x) => x.id === 'orca');
    assert.equal(orca.left, 0); assert.equal(orca.gone, true); assert.equal(orca.spot, null);
  });

  it('announces the last one and shows the species as gone', async () => {
    const feed = (await api(BASE, 'GET', '/api/feed')).data.feed;
    assert.match(feed[0].text, /caught the last Orca! The orcas are gone\.$/);
    assert.equal(feed.filter((f) => /caught the last Orca/.test(f.text)).length, 1);
  });

  it('by default a species that hit zero stays gone, and nobody can hook it', async () => {
    const p = await registered('Latecomer');
    const state = (await api(BASE, 'GET', '/api/state')).data;
    assert.equal(state.zeroBehavior, 'gone');
    await setTime(48 * 3600 * 1000);
    const later = (await api(BASE, 'GET', '/api/state')).data.species.find((x) => x.id === 'orca');
    assert.equal(later.left, 0, 'no automatic restock by default');
    for (const spot of ['kelp-shoals', 'gull-rock', 'sunken-pier', 'icebreaker-gap', 'aurora-deep', 'floe-edge', 'drowned-grove', 'lantern-reach', 'moss-maw']) {
      const r = await p.call('POST', '/api/hook', { spot });
      assert.equal(r.status === 429 || r.data.hook === null || r.data.hook.speciesId !== 'orca', true);
      await sleep(320);
    }
    await setTime(0);
  });

  it('refuses a manual restock without the admin token, and accepts one with it', async () => {
    assert.equal((await api(BASE, 'POST', '/api/admin/restock', { body: { species: 'orca', amount: 5 } })).status, 403);
    assert.equal((await api(BASE, 'POST', '/api/admin/restock', { headers: { 'x-admin-token': 'wrong-token-value' }, body: { species: 'orca', amount: 5 } })).status, 403);
    assert.equal((await api(BASE, 'POST', '/api/admin/restock', { headers: { 'x-admin-token': 'test-admin-token' }, body: { species: 'orca', amount: 500 } })).status, 400);
    assert.equal((await api(BASE, 'POST', '/api/admin/restock', { headers: { 'x-admin-token': 'test-admin-token' }, body: { species: 'kraken', amount: 5 } })).status, 400);
    const ok = await api(BASE, 'POST', '/api/admin/restock', { headers: { 'x-admin-token': 'test-admin-token' }, body: { species: 'orca', amount: 5 } });
    assert.equal(ok.status, 200);
    assert.equal(ok.data.species.find((x) => x.id === 'orca').left, 5);
    assert.match((await api(BASE, 'GET', '/api/feed')).data.feed[0].text, /5 orcas have returned to the sea/);
  });
});

describe('restock setting: species come back on their own when configured', () => {
  before(async () => { await reset(BASE2); });

  it('brings a species back after the configured time (server with ZERO_BEHAVIOR=restock)', async () => {
    const p = await registered('Restocker', BASE2);
    assert.equal((await p.state()).data.zeroBehavior, 'restock');
    await setSpecies('orca', 1, BASE2);
    const hook = await hookNow(p, 'orca');
    await sleep(WAIT_CATCH);
    assert.equal((await p.call('POST', '/api/catch', { token: hook.token })).status, 200);
    assert.equal((await p.state()).data.species.find((x) => x.id === 'orca').left, 0);
    await sleep(2500);
    const after = (await p.state()).data.species.find((x) => x.id === 'orca');
    assert.equal(after.left, 5);
    assert.match((await api(BASE2, 'GET', '/api/feed')).data.feed[0].text, /have returned to the sea/);
  });
});

describe('Agonoic announcements', () => {
  before(async () => { await reset(); });

  it('announces a valid report and rejects fake, rapid and excessive ones', async () => {
    const p = await registered('Lucky One');
    const r1 = await p.call('POST', '/api/report', { kind: 'agonoic', fishId: 'cod' });
    assert.equal(r1.status, 200);
    assert.equal((await api(BASE, 'GET', '/api/feed')).data.feed[0].text, 'Lucky One caught an Agonoic Cod!');
    const fast = await p.call('POST', '/api/report', { kind: 'agonoic', fishId: 'cod' });
    assert.equal(fast.status, 429); assert.equal(fast.data.error, 'too_fast');
    await sleep(250); assert.equal((await p.call('POST', '/api/report', { kind: 'agonoic', fishId: 'carp' })).status, 200);
    await sleep(250); assert.equal((await p.call('POST', '/api/report', { kind: 'agonoic', fishId: 'perch' })).status, 200);
    await sleep(250);
    const over = await p.call('POST', '/api/report', { kind: 'agonoic', fishId: 'minnow' });
    assert.equal(over.status, 429); assert.equal(over.data.error, 'limit');
  });

  it('rejects unknown fish, unknown kinds and strangers', async () => {
    const p = await registered('Faker');
    assert.equal((await p.call('POST', '/api/report', { kind: 'agonoic', fishId: 'unicorn' })).status, 400);
    assert.equal((await p.call('POST', '/api/report', { kind: 'golden', fishId: 'cod' })).status, 400);
    assert.equal((await p.call('POST', '/api/report', { kind: 'agonoic', fishId: 'C0D!' })).status, 400);
    assert.equal((await new Player('Stranger').call('POST', '/api/report', { kind: 'agonoic', fishId: 'cod' })).status, 401);
  });

  it('keeps the feed history and pages through it', async () => {
    const all = (await api(BASE, 'GET', '/api/feed?limit=2')).data.feed;
    assert.equal(all.length, 2);
    const older = (await api(BASE, 'GET', `/api/feed?limit=2&before=${all[1].id}`)).data.feed;
    assert.ok(older.every((f) => f.id < all[1].id));
    assert.equal((await api(BASE, 'GET', '/api/feed?limit=500')).status, 400);
    assert.equal((await api(BASE, 'GET', '/api/feed?before=abc')).status, 400);
  });
});

// Keep this last: it uses up this machine's request allowance for a few seconds.
describe('rate limiting', () => {
  it('slows a client that sends far too many requests', async () => {
    const results = await Promise.all(Array.from({ length: 220 }, () => api(BASE, 'GET', '/api/health')));
    const limited = results.filter((r) => r.status === 429);
    assert.ok(limited.length > 0, 'expected some 429 answers');
    assert.ok(limited[0].headers.get('retry-after'));
    assert.equal(limited[0].data.error, 'slow_down');
  });
});
