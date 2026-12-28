// node --test tools/test/xmas.test.mjs
// The Christmas Event in the game's own code: state from the server, XP, snow and baits. No server needed.
import test from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
(await import('../../src/systems/nyclock.js')).forceBoost(false); // these numbers are for an ordinary day, not the New Year boost
const { signText } = await import('../../src/systems/integrity.js');
const { storageKey } = await import('../../src/systems/storageKey.js');
const KEY = storageKey('shakyfish.save.v1');

// an edited v8 save: the version bump must not turn the signature check off
const edited = JSON.stringify({ version: 8, money: 999, level: 1, xp: 0, ledger: { earned: 999, xp: 0, trustedUid: 0, slackCaught: 0, baseRods: ['rusty'] } });
mem.set(KEY, edited);
mem.set(`${KEY}:sig`, signText('something else'));

const { store, migrate, SAVE_VERSION } = await import('../../src/systems/store.js');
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

test('a v8 save upgrades to the current version and keeps everything', () => {
  const out = migrate({ version: 8, money: 500, level: 7, xp: 3, ownedRods: ['rusty', 'bamboo'], rod: 'bamboo', bait: { worm: 4 }, titles: ['Newcomer'] });
  assert.equal(out.version, SAVE_VERSION);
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

// ---------------- Frozen Spikes ----------------
const R = await import('../../src/systems/roll.js');
const { rodContext } = await import('../../src/systems/rodEffects.js');
const { makeReelParams, makeReelState, stepReel } = await import('../../src/systems/reelSim.js');
const { checkState } = await import('../../src/systems/integrity.js');
const { validateCatch } = await import('../../shared/validate.js');
const { locationById } = await import('../../src/data/locations.js');
const { achievements } = await import('../../src/data/achievements.js');
const { locations } = await import('../../src/data/locations.js');

const spikes = locationById('spikes');
const open = () => christmas.sync(event(), Date.now());
const shut = () => christmas.sync(null, Date.now());
const sky = (night, weather) => ({ night, weather, season: 'winter', event: null });
const percent = (c, extra = {}) => {
  const list = R.fishWeightsFor({ location: 'spikes', conditions: c, ...extra });
  const total = list.reduce((s, x) => s + x.weight, 0);
  return Object.fromEntries(list.map((x) => [x.fish.id, (x.weight / total) * 100]));
};

test('Frozen Spikes is reachable only while the event runs', () => {
  store.reset(); shut();
  assert.equal(A.travelTo('spikes').ok, false);
  open();
  assert.equal(A.travelTo('spikes').ok, true, 'a level 1 player can go');
  shut();
  assert.equal(A.locationAccess(spikes).ok, false);
});

test('spawn weights: the proposed percentages at night in snow', () => {
  const p = percent(sky(true, 'snow'));
  const near = (id, v) => assert.ok(Math.abs(p[id] - v) < 1e-9, `${id} ${p[id]}`);
  near('iceperch', 10); near('frozencod', 9); near('icicleeel', 10); near('gingerbreadgoby', 10);
  near('polarauroraray', 10); near('santaclawscrab', 10); near('snowglobejelly', 10); near('frostspikewyrm', 1);
});

test('a night-only or snow-only fish gives its share to the others when it cannot bite', () => {
  const day = percent(sky(false, 'snow'));
  assert.equal(day.polarauroraray, undefined);
  assert.ok(Math.abs(day.iceperch - 100 / 9) < 1e-9, `${day.iceperch}`);
  const fog = percent(sky(true, 'fog'));
  assert.equal(fog.snowglobejelly, undefined);
  const dayFog = percent(sky(false, 'fog'));
  assert.ok(Math.abs(Object.values(dayFog).reduce((a, b) => a + b, 0) - 100) < 1e-9);
  assert.ok(Math.abs(dayFog.iceperch - 12.5) < 1e-9);
});

test('the roll follows the weights, and luck pushes toward the rarer tiers', () => {
  const n = 40000;
  const counts = {};
  for (let i = 0; i < n; i++) { const f = R.pickFish({ location: 'spikes', conditions: sky(true, 'snow') }); counts[f.id] = (counts[f.id] ?? 0) + 1; }
  assert.ok(Math.abs(counts.iceperch / n - 0.10) < 0.01);
  assert.ok(Math.abs(counts.frostspikewyrm / n - 0.01) < 0.004);
  assert.ok(percent(sky(true, 'snow'), { luck: 300 }).frostspikewyrm > 1);
});

test('always winter there, Snow with some Fog, on a fixed pattern that guarantees both within 15 minutes', () => {
  const t0 = Date.UTC(2026, 11, 20);
  const seen = [0, 5, 10].map((m) => W.atPlace(W.conditionsAt(t0 + m * 60000), 'spikes', {}));
  assert.deepEqual(seen.map((c) => c.season), ['winter', 'winter', 'winter']);
  assert.deepEqual([...seen.map((c) => c.weather)].sort(), ['fog', 'snow', 'snow']);
  assert.ok(seen.every((c) => c.weatherMsLeft > 0 && c.weatherMsLeft <= 10 * 60000));
  assert.equal(W.atPlace(W.conditionsAt(t0), 'shore', {}).season, W.conditionsAt(t0).season, 'other places keep the shared clock');
});

test('the shop: only in Frozen Spikes, level gates apply, and owners keep the rod after the event', () => {
  store.reset(); open();
  store.set({ level: 120, money: 800000, ledger: { ...store.get().ledger, earned: 800000, xp: 1e12 } });
  const rod = rods.find((r) => r.id === 'iciclerod');
  assert.equal(A.rodAccess(rod).ok, false, 'not from somewhere else');
  A.travelTo('spikes');
  assert.equal(A.buyRod('iciclerod').ok, true);
  assert.equal(A.buyRod('aurorarod').ok, false, 'level 250 first');
  shut();
  assert.equal(A.rodAccess(rod).kind, 'owned');
  assert.equal(A.buyRod('snowstormrod').ok, false, 'the shop is closed');
  A.travelTo('shore');
  assert.equal(A.equipRod('iciclerod'), true);
  assert.deepEqual(checkState(store.get()), []);
});

test('rod passives: winter, snow and night mutations', () => {
  const get = (id) => rods.find((r) => r.id === id);
  assert.equal(rodContext(get('iciclerod'), sky(false, 'clear'), 'shore').luck, Math.round(85 * 1.25));
  assert.equal(rodContext(get('iciclerod'), { ...sky(false, 'clear'), season: 'summer' }, 'shore').luck, 85);
  assert.equal(rodContext(get('snowstormrod'), sky(false, 'snow'), 'shore').luck, Math.round(190 * 1.4));
  assert.equal(rodContext(get('aurorarod'), sky(true, 'clear'), 'shore').boosts.golden, 1.15);
  assert.equal(rodContext(get('aurorarod'), sky(false, 'clear'), 'shore').boosts.golden, undefined);
});

test('Frost Spike Wyrm chills the bar but never drains progress below 10%', () => {
  const p = makeReelParams(fishById.frostspikewyrm, { control: 30 });
  assert.equal(p.behavior, 'chill');
  const s = makeReelState(p, () => 0.99);
  s.grace = 0; s.chill = { phase: 'on', t: 0, next: 6 }; s.progress = 0.11; s.fish = 0.97; s.bar = 0.2;
  for (let i = 0; i < 100; i++) stepReel(s, p, true, 0.016);
  assert.ok(s.progress >= 0.1 - 1e-9 && s.result === null, `${s.progress}`);
});

test('the new fish are valid everywhere: server checks, weights, book and achievements', () => {
  for (const f of ['iceperch', 'frostspikewyrm', 'santaclawscrab']) {
    assert.equal(validateCatch({ fishId: f, kg: fishById[f].kg[0], size: null, mutations: [], rod: 'iciclerod' }).ok, true, f);
  }
  const wanderer = achievements.find((a) => a.id === 'wanderer');
  assert.equal(wanderer.test({ visited: locations.filter((l) => !l.eventOnly).map((l) => l.id) }), true);
});

test('Santa\'s baits: sold by the pack in Frozen Spikes only, and kept after the event', () => {
  store.reset(); open();
  store.set({ money: 2000, ledger: { ...store.get().ledger, earned: 2000 } });
  assert.equal(A.buyBait('candycanebait').ok, false, 'only in Frozen Spikes');
  A.travelTo('spikes');
  assert.equal(A.buyBait('worm').ok, false, 'ordinary bait is not sold');
  assert.equal(A.buyBait('gingercrumb').ok, false, 'not enough D');
  assert.equal(A.buyBait('candycanebait').ok, true);
  assert.equal(store.get().money, 500);
  assert.equal(store.get().bait.candycanebait, 5);
  shut();
  assert.equal(A.buyBait('candycanebait').ok, false);
  assert.equal(A.selectBait('candycanebait'), true);
  assert.equal(A.consumeBait().luck, 60);
  assert.equal(store.get().bait.candycanebait, 4);
  assert.deepEqual(checkState(store.get()), []);
});
