import test from 'node:test';
import assert from 'node:assert/strict';
import { readConfig, DEFAULTS } from '../../shared/config.js';
import { GLOBAL_SPECIES, SPOTS, spotsAt, announce, withArticle } from '../../shared/world.js';
import { randomKey, publicIdFromKey, formatCode, parseCode, validateName } from '../../shared/names.js';
import { validateCatch, validateProfile } from '../../shared/validate.js';
import { fish, fishById, fishAvailable } from '../../src/data/fish.js';
import { priceOf } from '../../src/systems/roll.js';

test('there are exactly three global fish with 50 of each, and none show up in normal fishing', () => {
  assert.deepEqual(GLOBAL_SPECIES.map((s) => [s.id, s.total]), [['orca', 50], ['megalodon', 50], ['narwhal', 50]]);
  for (const s of GLOBAL_SPECIES) {
    const f = fishById[s.id];
    assert.ok(f && f.zone === 'global' && f.global && f.tier === 6, s.id);
    for (const location of ['shore', 'frost', 'murk']) for (const zone of ['near', 'far']) {
      assert.equal(fishAvailable(f, { location, zone, conditions: { season: 'winter', night: true, weather: 'storm' }, revealHidden: true }), false);
    }
  }
  assert.equal(fish.filter((f) => !f.zone).length, 166, 'the 66 core fish plus 30 v4a, 30 v4b and 40 v4c fish');
});

test('the move schedule is the same for everyone, never puts two species together, and changes over time', () => {
  const t = Date.UTC(2026, 11, 8, 12, 0, 0);
  const a = spotsAt(t), b = spotsAt(t + 1000);
  assert.deepEqual(a, b, 'same block gives the same answer');
  assert.equal(new Set(Object.values(a.spots)).size, 3);
  const seen = new Set();
  for (let i = 0; i < 40; i++) {
    const s = spotsAt(t + i * 30 * 60000);
    assert.equal(new Set(Object.values(s.spots)).size, 3);
    for (const spot of Object.values(s.spots)) assert.ok(SPOTS.some((x) => x.id === spot));
    seen.add(JSON.stringify(s.spots));
  }
  assert.ok(seen.size > 30, 'the fish really move around');
  assert.equal(spotsAt(t, 30).nextMoveAt % (30 * 60000), 0);
  assert.ok(a.nextMoveAt > t && a.nextMoveAt - t <= 30 * 60000);
});

test('every spot belongs to a real place, so a boat is needed to reach it', () => {
  for (const s of SPOTS) { assert.ok(['shore', 'frost', 'murk'].includes(s.loc)); assert.ok(s.x >= 0 && s.x <= 100 && s.y >= 0 && s.y <= 100); }
  assert.equal(new Set(SPOTS.map((s) => s.id)).size, SPOTS.length);
});

test('announcement wording', () => {
  const orca = GLOBAL_SPECIES[0];
  assert.equal(announce.globalCatch('Sam', orca, 37), 'Sam caught an Orca! 37 orcas left.');
  assert.equal(announce.globalCatch('Sam', GLOBAL_SPECIES[1], 3), 'Sam caught a Megalodon! 3 megalodons left.');
  assert.equal(announce.agonoic('Sam', 'Cod'), 'Sam caught an Agonoic Cod!');
  assert.equal(announce.lastOne('Sam', orca), 'Sam caught the last Orca! The orcas are gone.');
  assert.equal(withArticle('Narwhal'), 'a Narwhal');
  assert.equal(announce.bossDefeated(['Ann']), 'The Sea Titan was defeated! Final catch by Ann.');
  assert.equal(announce.bossDefeated(['Ann', 'Bo']), 'The Sea Titan was defeated! Final catch by Ann and Bo.');
});

test('config: defaults match the spec and server variables override them', () => {
  assert.equal(DEFAULTS.zeroBehavior, 'gone', 'default: gone until a manual restock');
  const c = readConfig({ HOOK_CHANCE: '0.5', ZERO_BEHAVIOR: 'restock', MIN_CATCH_MS: 'oops', BOSS_HP: '10' });
  assert.equal(c.hookChance, 0.5); assert.equal(c.zeroBehavior, 'restock'); assert.equal(c.bossHp, 10);
  assert.equal(c.minCatchMs, DEFAULTS.minCatchMs, 'junk values are ignored');
  assert.equal(readConfig({ ZERO_BEHAVIOR: 'bananas' }).zeroBehavior, 'gone');
});

test('player IDs: the public ID comes from the key, the key is never shared, codes parse in any style', async () => {
  const key = randomKey();
  assert.match(key, /^[a-f0-9]{48}$/);
  const id = await publicIdFromKey(key);
  assert.match(id, /^[A-Z2-7]{12}$/);
  assert.equal(await publicIdFromKey(key), id);
  assert.notEqual(await publicIdFromKey(randomKey()), id);
  assert.ok(!id.toLowerCase().includes(key.slice(0, 6)));
  assert.equal(parseCode(formatCode(id).toLowerCase()), id);
  assert.equal(parseCode(` ${formatCode(id)} `), id);
  for (const bad of ['', 'ABC', 'ABCD-EFGH-IJK1', null, 42, 'ABCD-EFGH-JKLM-NOPQ']) assert.equal(parseCode(bad), null, String(bad));
});

test('display names: length, characters and a basic filter', () => {
  for (const ok of ['Sam', 'Mira_99', 'Old Barnaby', 'a-b-c', 'X'.repeat(16)]) assert.equal(validateName(ok).ok, true, ok);
  for (const bad of ['ab', 'X'.repeat(17), 'no!', ' ', '-bad', 'bad-', 'sh1t', 'F u c k', 'n4zi', 'h1tler fan', 'sl_ut', 'x'.repeat(2)]) assert.equal(validateName(bad).ok, false, bad);
  assert.equal(validateName('  Spaced   out  ').name, 'Spaced out');
  assert.equal(validateName(null).ok, false);
});

const good = (over = {}) => ({ fishId: 'cod', kg: 3, size: null, mutations: [], ...over });

test('catch validation: accepts real catches and recomputes the price', () => {
  const r = validateCatch(good({ mutations: ['golden', 'greedy'] }));
  assert.equal(r.ok, true); assert.equal(r.price, 800);
  assert.equal(validateCatch(good({ size: 'giant', kg: 12 })).price, priceOf(fishById.cod, [], 'giant'));
  assert.equal(validateCatch(good({ fishId: 'phantomray', kg: 100, mutations: ['cosmic'] })).price, priceOf(fishById.phantomray, ['cosmic']));
});

test('catch validation: rejects fake fish, weights, sizes and mutations', () => {
  const bad = [
    null, 'cod', [], good({ fishId: 'dragon' }), good({ kg: 9999 }), good({ kg: -1 }), good({ kg: 'heavy' }), good({ kg: NaN }),
    good({ size: 'huge' }), good({ size: 'giant', kg: 1 }), good({ size: 'tiny', kg: 12 }),
    good({ mutations: ['cosmic'] }), good({ mutations: ['golden', 'golden'] }), good({ mutations: ['nope'] }),
    good({ mutations: ['golden', 'greedy', 'shaky', 'ghost'] }), good({ mutations: 'golden' }),
  ];
  bad.forEach((c, i) => assert.equal(validateCatch(c).ok, false, `case ${i}: ${JSON.stringify(c)}`));
});

test('profile validation: only real titles, real fish, at most 5 on the shelf', () => {
  const ok = validateProfile({ level: 20, title: 'Newcomer', titles: ['Newcomer', 'Collector'], rarest: good(), shelf: [good(), good({ fishId: 'trout', kg: 2 })] });
  assert.equal(ok.ok, true);
  assert.equal(ok.profile.shelf[0].price, 20);
  const bad = [
    { level: 0, titles: [] }, { level: 1001, titles: [] }, { level: 5, titles: ['Emperor of Everything'] }, { level: 5, titles: ['Newcomer'], title: 'Collector' },
    { level: 5, titles: ['Newcomer', 'Newcomer'] }, { level: 5, titles: [], shelf: Array(6).fill(good()) }, { level: 5, titles: [], shelf: [good({ fishId: 'x' })] },
    { level: 5, titles: [], rarest: good({ kg: 1e9 }) }, null, 'hi',
  ];
  bad.forEach((p, i) => assert.equal(validateProfile(p).ok, false, `case ${i}`));
});
