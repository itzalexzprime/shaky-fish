// node --test tools/test/xmas.test.mjs
// The Christmas Event in the game's own code: state from the server, XP, snow and baits. No server needed.
import test from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const { signText } = await import('../../src/systems/integrity.js');
const { storageKey } = await import('../../src/systems/storageKey.js');
const KEY = storageKey('shakyfish.save.v1');

// an edited v8 save: the version bump must not turn the signature check off
const edited = JSON.stringify({ version: 8, money: 999, level: 1, xp: 0, ledger: { earned: 999, xp: 0, trustedUid: 0, slackCaught: 0, baseRods: ['rusty'] } });
mem.set(KEY, edited);
mem.set(`${KEY}:sig`, signText('something else'));

const { store, migrate } = await import('../../src/systems/store.js');
const christmas = await import('../../src/systems/christmas.js');
const W = await import('../../src/systems/world.js');
const A = await import('../../src/systems/actions.js');
const { catchXp, questXp } = await import('../../src/systems/xp.js');
const { fishById } = await import('../../src/data/fish.js');
const { rods } = await import('../../src/data/rods.js');
const { balance } = await import('../../src/data/balance.js');
const { XMAS, DAY_MS } = await import('../../shared/christmas.js');

const event = (over = {}) => {
  const now = Date.now();
  return { eventId: 'christmas', runId: 'x1', startTime: now - 1000, endTime: now + 15 * DAY_MS, active: true, ...over };
};

test('a v8 save with a wrong seal is still caught after the version bump', () => {
  assert.equal(store.isModified(), true);
  store.reset();
});

test('a v8 save upgrades to v9 and keeps everything', () => {
  const out = migrate({ version: 8, money: 500, level: 7, xp: 3, ownedRods: ['rusty', 'bamboo'], rod: 'bamboo', bait: { worm: 4 }, titles: ['Newcomer'] });
  assert.equal(out.version, 9);
  assert.equal(out.money, 500);
  assert.equal(out.level, 7);
  assert.deepEqual(out.ownedRods, ['rusty', 'bamboo']);
  assert.equal(out.bait.worm, 4);
  assert.equal(out.xmas, null);
  assert.deepEqual(out.hints, {});
});

test('the event comes from the server, ends on time, and the device clock cannot extend it', () => {
  const realNow = Date.now;
  christmas.sync(event(), Date.now());
  assert.equal(christmas.isActive(), true);
  assert.equal(christmas.xpBoost(), XMAS.xpMult);

  christmas.sync(event({ endTime: realNow() + 60000 }), realNow());
  Date.now = () => realNow() + 120000; // time passes
  assert.equal(christmas.isActive(), false, 'expired');
  christmas.tick();
  Date.now = () => realNow() - 30 * DAY_MS; // the device clock is turned back
  assert.equal(christmas.isActive(), false, 'still expired');
  Date.now = realNow;

  christmas.sync(event({ active: false, endTime: realNow() }), realNow());
  assert.equal(christmas.isActive(), false, 'stopped');
  christmas.sync(null, realNow());
  assert.equal(store.get().xmas, null);
  assert.equal(christmas.isActive(), false, 'no event on the server means no event');
});

test('XP: x1.5 on catches (also the first-catch bonus), quests and achievements, on top of other boosts', () => {
  const ctx = { tier: 2, secret: false, mutations: [], size: null, firstCatch: true, level: 30, xpMult: 2 };
  const plain = catchXp(ctx, () => 0.5);
  assert.equal(catchXp({ ...ctx, boost: 1.5 }, () => 0.5), Math.round(plain * 1.5));
  const q = { type: 'catch' };
  assert.equal(questXp(q, 30, 1.5), Math.round(questXp(q, 30) * 1.5));

  store.reset();
  christmas.sync(event(), Date.now());
  const boosted = A.recordCatch(fishById.cod, rods[0], { xpMult: 1 }).xpGain;
  christmas.sync(null, Date.now());
  store.reset();
  const normal = A.recordCatch(fishById.cod, rods[0], { xpMult: 1 }).xpGain;
  assert.ok(boosted > normal, `${boosted} > ${normal}`);
});

test('snow: x3 weight in winter, capped at 60%, and only inside the event window', () => {
  const winter = balance.world.weatherWeights.winter;
  const boost = { mult: XMAS.snowWeightMult, maxShare: XMAS.maxSnowShare };
  const w = W.boostSnow(winter, boost);
  const share = w.snow / Object.values(w).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(share - 0.6) < 1e-9, `share ${share}`);
  assert.equal(W.boostSnow(winter, { mult: 3, maxShare: 0.95 }).snow, winter.snow * 3);
  assert.equal(W.boostSnow(balance.world.weatherWeights.summer, boost), balance.world.weatherWeights.summer, 'no snow outside winter');

  // many winter blocks: about 44% normally, about 60% during the event, unchanged outside the window
  const { SEASON, WEATHER_BLOCK, YEAR } = W.CONSTANTS;
  const winterStarts = [];
  for (let y = 0; y < 40; y++) for (let t = 3 * SEASON; t < 4 * SEASON; t += WEATHER_BLOCK) winterStarts.push(Math.ceil((y * YEAR + t) / WEATHER_BLOCK));
  const inWinter = winterStarts.filter((b) => (b * WEATHER_BLOCK) % YEAR >= 3 * SEASON);
  const rate = (bst) => inWinter.filter((b) => W.weatherForBlock(b, bst) === 'snow').length / inWinter.length;
  const all = { ...boost, start: 0, end: Number.MAX_SAFE_INTEGER };
  assert.ok(Math.abs(rate(null) - 0.44) < 0.04, `plain ${rate(null)}`);
  assert.ok(Math.abs(rate(all) - 0.6) < 0.04, `boosted ${rate(all)}`);
  assert.equal(rate({ ...boost, start: 0, end: 1 }), rate(null), 'a finished event changes nothing');
});

test('baits: equip, one is used per cast, unequip, and none left', () => {
  store.reset();
  store.set({ bait: { worm: 2, shiny: 0, golden: 0 } });
  assert.equal(A.selectBait('shiny'), false, 'cannot equip what you do not have');
  assert.equal(A.selectBait('worm'), true);
  assert.equal(A.consumeBait().id, 'worm');
  assert.equal(store.get().bait.worm, 1);
  A.consumeBait();
  assert.equal(store.get().activeBait, null, 'the last one unequips itself');
  assert.equal(A.consumeBait(), null);
});
