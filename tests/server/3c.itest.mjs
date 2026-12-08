import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { api, BASE, registered, reset, setTime, sleep } from './helpers.mjs';
import { validateCatch } from '../../shared/validate.js';
import { weekIdOf, weekStartOf, weekEndOf } from '../../shared/tournament.js';
import { formatCode } from '../../shared/names.js';

// A claim for a catch, and what the server should say it is worth.
const claim = (fishId, kg, mutations = [], size = null) => ({ fishId, kg, size, mutations });
const worth = (c) => { const v = validateCatch(c); assert.ok(v.ok, JSON.stringify(c)); return v.price; };
const submit = (p, c) => p.call('POST', '/api/tournament/submit', { catch: c });
const board = async () => (await api(BASE, 'GET', '/api/tournament')).data;
const mine = async (p) => (await p.call('GET', '/api/tournament/me')).data;
const claimWeek = (p, week) => p.call('POST', '/api/tournament/claim', { week });
const profileOf = (code) => api(BASE, 'GET', `/api/profile?code=${encodeURIComponent(code)}`);
const gap = () => sleep(350); // the test servers allow one entry every 300 ms

// The server's clock is moved with a time offset. This puts it at a chosen real moment.
const jumpTo = async (ms) => { const r = await setTime(ms - Date.now()); assert.equal(r.status, 200); };

describe('weekly tournament scores', () => {
  before(async () => { await reset(); });

  it('starts empty, with the week boundaries on Monday 00:00 UTC', async () => {
    const b = await board();
    assert.equal(b.entries, 0); assert.deepEqual(b.top, []); assert.equal(b.lastWeek, null);
    assert.equal(new Date(b.startsAt).getUTCDay(), 1);
    assert.equal(new Date(b.startsAt).getUTCHours(), 0);
    assert.equal(b.endsAt - b.startsAt, 7 * 86400000);
  });

  it('scores a player by the sell value of their best single catch and never lowers it', async () => {
    const p = await registered('Scorer One');
    const small = claim('sardine', 0.1); const big = claim('cod', 2, ['golden']); // a price depends on the fish and its mutations, not its weight
    assert.ok(worth(big) > worth(small));
    let r = await submit(p, small); assert.equal(r.status, 200); assert.equal(r.data.improved, true); assert.equal(r.data.score, worth(small));
    await gap();
    r = await submit(p, big); assert.equal(r.data.improved, true); assert.equal(r.data.score, worth(big));
    await gap();
    r = await submit(p, small); assert.equal(r.data.improved, false, 'a smaller catch does not replace the best one'); assert.equal(r.data.score, worth(big));
    assert.equal((await mine(p)).score, worth(big));
    assert.equal((await mine(p)).rank, 1);
  });

  it('ranks players by score, and the player who set a tied score first ranks higher', async () => {
    await reset();
    const [a, b, c, d] = [await registered('Rank A'), await registered('Rank B'), await registered('Rank C'), await registered('Rank D')];
    await submit(a, claim('cod', 2)); await gap();
    await submit(b, claim('cod', 2, ['golden'])); await gap();
    await submit(c, claim('cod', 3)); await gap(); // same value as A, but later
    await submit(d, claim('cod', 2, ['greedy']));
    const t = await board();
    assert.deepEqual(t.top.map((x) => x.name), ['Rank B', 'Rank D', 'Rank A', 'Rank C']);
    assert.deepEqual(t.top.map((x) => x.rank), [1, 2, 3, 4]);
    assert.equal(t.entries, 4);
    assert.equal((await mine(c)).rank, 4);
    assert.equal(worth(claim('cod', 2)), worth(claim('cod', 3)), 'A and C really tie');
    assert.ok(t.top.every((x) => x.fish?.fishId === 'cod'), 'the leaderboard shows which catch it was');
  });

  it('only believes possible catches: real fish, weights in range, valid mutations', async () => {
    const p = await registered('Faker');
    const cases = [
      claim('not-a-fish', 5), claim('cod', 9999), claim('cod', -3), claim('cod', 'heavy'), claim('cod', 1, ['made-up']),
      claim('cod', 1, ['greedy', 'greedy']), claim('cod', 1, ['cosmic']), claim('cod', 1, [], 'enormous'),
      { fishId: 'cod' }, 'cod', null, 42, [], { fishId: 'cod', kg: 1, mutations: 'greedy' },
    ];
    for (const [i, c] of cases.entries()) {
      const r = await submit(p, c);
      assert.equal(r.status, 400, `case ${i}: ${JSON.stringify(c)} -> ${r.status}`);
      await gap();
    }
    assert.equal((await mine(p)).score, 0, 'nothing was recorded');
    // A client-supplied price is ignored: the server works it out itself.
    const r = await submit(p, { ...claim('cod', 1), price: 999999999 });
    assert.equal(r.status, 200); assert.equal(r.data.score, worth(claim('cod', 1)));
  });

  it('refuses entries without a registered player, and entries that come too fast', async () => {
    const stranger = await api(BASE, 'POST', '/api/tournament/submit', { body: { catch: claim('cod', 1) } });
    assert.equal(stranger.status, 401);
    const ghost = { call: (m, p, b) => api(BASE, m, p, { key: 'a'.repeat(48), body: b }) };
    assert.equal((await ghost.call('POST', '/api/tournament/submit', { catch: claim('cod', 1) })).data.error, 'not_registered');
    const p = await registered('Speedy');
    assert.equal((await submit(p, claim('cod', 2))).status, 200);
    const fast = await submit(p, claim('cod', 3));
    assert.equal(fast.status, 429); assert.equal(fast.data.error, 'too_fast');
    const raw = await api(BASE, 'POST', '/api/tournament/submit', { key: p.key, raw: '{"catch": ' });
    assert.equal(raw.status, 400);
    const huge = await api(BASE, 'POST', '/api/tournament/submit', { key: p.key, body: { catch: claim('cod', 1), pad: 'x'.repeat(9000) } });
    assert.equal(huge.status, 413);
  });
});

describe('the weekly reset and prizes', () => {
  let winner, silver, bronze, fourth, fifth, outsider, week;
  before(async () => {
    await reset();
    week = weekIdOf(Date.now());
    [winner, silver, bronze, fourth, fifth, outsider] = [
      await registered('Gold Angler'), await registered('Silver Angler'), await registered('Bronze Angler'),
      await registered('Fourth Angler'), await registered('Fifth Angler'), await registered('Never Entered'),
    ];
    await submit(winner, claim('cod', 2, ['golden'])); await gap();
    await submit(silver, claim('cod', 2, ['greedy'])); await gap();
    await submit(bronze, claim('catfish', 5)); await gap();
    await submit(fourth, claim('cod', 2)); await gap();
    await submit(fifth, claim('carp', 2));
  });

  it('keeps the old week open until Monday 00:00 UTC, down to the last second', async () => {
    await jumpTo(weekEndOf(week) - 5000);
    assert.equal((await board()).week, week);
    assert.equal((await mine(winner)).reward, null, 'no prize yet');
    assert.equal((await claimWeek(winner, week)).status, 404);
  });

  it('starts a clean board on Monday, keeps last week\'s top three on show, and gives every entrant a result', async () => {
    await jumpTo(weekStartOf(week + 1) + 5000);
    const b = await board();
    assert.equal(b.week, week + 1);
    assert.equal(b.entries, 0); assert.deepEqual(b.top, []);
    assert.deepEqual(b.lastWeek.top.map((x) => x.name), ['Gold Angler', 'Silver Angler', 'Bronze Angler']);
    assert.equal((await mine(winner)).score, 0, 'the new week starts at zero');
    for (const p of [winner, silver, bronze, fourth, fifth]) assert.ok((await mine(p)).reward, 'every entrant has something to collect');
    assert.equal((await mine(outsider)).reward, null, 'someone who never entered gets nothing');
  });

  it('gives the top three a rod skin and a title, with the configured rewards', async () => {
    const w = (await mine(winner)).reward, s = (await mine(silver)).reward, b = (await mine(bronze)).reward;
    assert.equal(w.rank, 1); assert.equal(w.title, 'Weekly Champion'); assert.equal(w.skin, 'champion'); assert.equal(w.money, 250000); assert.deepEqual(w.bait, { golden: 3 });
    assert.equal(s.rank, 2); assert.equal(s.title, 'Weekly Silver'); assert.equal(s.skin, 'runnerup'); assert.equal(s.money, 150000);
    assert.equal(b.rank, 3); assert.equal(b.title, 'Weekly Bronze'); assert.equal(b.skin, 'third'); assert.equal(b.money, 100000);
  });

  it('gives everyone else who entered a small reward and no skin or title', async () => {
    for (const p of [fourth, fifth]) {
      const r = (await mine(p)).reward;
      assert.equal(r.money, 5000); assert.deepEqual(r.bait, { shiny: 2 });
      assert.equal(r.title, undefined); assert.equal(r.skin, undefined);
    }
    assert.equal((await mine(fourth)).reward.rank, 4);
    assert.equal((await mine(fifth)).reward.rank, 5);
  });

  it('pays each prize once, only to its owner, and only for a finished week', async () => {
    const ok = await claimWeek(winner, week);
    assert.equal(ok.status, 200); assert.equal(ok.data.reward.skin, 'champion');
    const again = await claimWeek(winner, week);
    assert.equal(again.status, 409); assert.equal(again.data.error, 'claimed');
    assert.equal((await claimWeek(outsider, week)).status, 404);
    assert.equal((await claimWeek(silver, week + 1)).status, 404, 'the current week has no prize yet');
    for (const bad of [-1, 'x', 1.5, null, 1e9]) assert.equal((await claimWeek(winner, bad)).status, 400);
    assert.equal((await mine(winner)).reward, null, 'a claimed prize is no longer pending');
    assert.ok((await mine(silver)).reward, 'the others still have theirs');
  });

  it('lets a new entry this week start from zero, and closes several skipped weeks correctly', async () => {
    const w = await registered('Late Starter');
    await submit(w, claim('cod', 4));
    await jumpTo(weekStartOf(week + 4) + 3600000); // three more weeks pass with nobody opening the game
    const b = await board();
    assert.equal(b.week, week + 4);
    assert.equal((await mine(w)).reward.week, week + 1);
    assert.equal((await mine(w)).reward.rank, 1);
    assert.equal((await mine(w)).reward.money, 250000);
  });
});

describe('public profiles and finding people by code', () => {
  before(async () => { await reset(); });
  const good = (over = {}) => ({ level: 12, title: 'Newcomer', titles: ['Newcomer'], rarest: claim('cod', 8), shelf: [claim('cod', 8), claim('cod', 2)], ...over });

  it('shares a validated profile that other people can look up by friend code', async () => {
    const p = await registered('Showoff');
    const put = await p.call('POST', '/api/profile', { profile: good() });
    assert.equal(put.status, 200);
    const code = formatCode(await p.publicId());
    const got = await profileOf(code);
    assert.equal(got.status, 200);
    assert.equal(got.data.name, 'Showoff'); assert.equal(got.data.code, code);
    assert.equal(got.data.profile.level, 12);
    assert.equal(got.data.profile.rarest.fishId, 'cod');
    assert.equal(got.data.profile.shelf.length, 2);
    assert.ok(got.data.profile.shelf.every((s) => typeof s.price === 'number'), 'prices are worked out by the server');
    assert.ok(!JSON.stringify(got.data).includes(p.key), 'the secret key is never exposed');
  });

  it('accepts the code in any case, with or without dashes or spaces, and the bare player ID', async () => {
    const p = await registered('Findable');
    const id = await p.publicId();
    for (const q of [formatCode(id), formatCode(id).toLowerCase(), id, id.toLowerCase(), formatCode(id).replace(/-/g, ' ')]) {
      const r = await profileOf(q);
      assert.equal(r.status, 200, q); assert.equal(r.data.name, 'Findable');
    }
    assert.equal((await profileOf(formatCode(id))).data.profile, null, 'someone who has not shared yet shows an empty profile');
  });

  it('says so when nobody has that code, and rejects codes that are not codes', async () => {
    assert.equal((await profileOf('AAAA-AAAA-AAAA')).status, 404);
    for (const bad of ['', 'x', 'not a code', '1111-1111-1111', 'AAAA-AAAA']) assert.equal((await profileOf(bad)).status, 400, bad);
  });

  it('rejects profiles that claim things that are not possible', async () => {
    const p = await registered('Bragger');
    await sleep(4100);
    const bad = [
      good({ level: 9999 }), good({ level: 0 }), good({ titles: ['Emperor of Everything'], title: null }), good({ title: 'Champion' }),
      good({ rarest: claim('cod', 9999) }), good({ shelf: Array(6).fill(claim('cod', 1)) }), good({ shelf: [claim('nonsense', 1)] }),
      good({ titles: 'Newcomer' }), null, 'profile', { level: 3 },
    ];
    for (const [i, prof] of bad.entries()) {
      const r = await p.call('POST', '/api/profile', { profile: prof });
      assert.ok(r.status === 400 || r.status === 429, `case ${i} -> ${r.status}`);
      if (r.status === 429) await sleep(4100);
    }
    assert.equal((await profileOf(formatCode(await p.publicId()))).data.profile, null, 'nothing bad was stored');
  });

  it('needs a registered player to share a profile, and slows down people who change it constantly', async () => {
    const anon = await api(BASE, 'POST', '/api/profile', { body: { profile: good() } });
    assert.equal(anon.status, 401);
    const p = await registered('Fidget');
    const codes = [];
    for (let i = 0; i < 6; i++) codes.push((await p.call('POST', '/api/profile', { profile: good({ level: 10 + i }) })).status);
    assert.ok(codes.includes(429), `expected a slow-down among ${codes}`);
    assert.equal(codes[0], 200);
  });
});

describe('finding players by nickname', () => {
  before(async () => { await reset(); await registered('Marlin Fisher'); await registered('marlowe'); await registered('Zed_Zed'); });
  const find = (q) => api(BASE, 'GET', `/api/players/search?q=${encodeURIComponent(q)}`);

  it('finds partial names, ignoring case, and returns a friend code that opens the profile', async () => {
    const r = await find('MARL');
    assert.equal(r.status, 200);
    assert.deepEqual(r.data.players.map((p) => p.name).sort(), ['Marlin Fisher', 'marlowe']);
    const prof = await profileOf(r.data.players[0].code);
    assert.equal(prof.status, 200);
    assert.ok(!JSON.stringify(r.data).includes('key'));
  });

  it('returns nothing for an unknown name, treats underscore literally, and refuses bad queries', async () => {
    assert.deepEqual((await find('nobody here')).data.players, []);
    assert.deepEqual((await find('zed_')).data.players.map((p) => p.name), ['Zed_Zed']);
    assert.equal((await find('z_d')).data.players.length, 0, '_ is not a wildcard');
    for (const bad of ['', 'a', 'x'.repeat(40), '%%', "a'; drop"]) assert.equal((await find(bad)).status, 400, bad);
  });

  it('slows down rapid searching', async () => {
    const codes = [];
    for (let i = 0; i < 14; i++) codes.push((await find('mar')).status);
    assert.ok(codes.includes(429), String(codes));
  });
});
