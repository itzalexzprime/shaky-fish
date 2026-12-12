// node --test tools/test/advent.test.mjs
// The Advent calendar in the game's own code: doors, quests, fallbacks and rewards. No server needed.
import test from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const { store } = await import('../../src/systems/store.js');
const christmas = await import('../../src/systems/christmas.js');
const Q = await import('../../src/systems/advent.js');
const A = await import('../../src/systems/actions.js');
const { checkState } = await import('../../src/systems/integrity.js');
const { validateProfile } = await import('../../shared/validate.js');
const { DOORS, REWARDS, hasOpened, claimable } = await import('../../shared/advent.js');
const { fishById } = await import('../../src/data/fish.js');
const { rods } = await import('../../src/data/rods.js');
const { DAY_MS } = await import('../../shared/christmas.js');

// a run whose newest open door is `day`
const startRun = (day = 1, over = {}) => {
  const now = Date.now();
  const startTime = now - (day - 1) * DAY_MS - 1000;
  christmas.sync({ eventId: 'christmas', runId: over.runId ?? 'x1', startTime, endTime: startTime + 15 * DAY_MS, active: true, ...over }, now);
  Q.tick();
};
const fresh = (day, over) => { christmas.sync(null, Date.now()); store.reset(); startRun(day, over); };
const caught = (c = {}) => {
  const s = store.get();
  store.set({ stats: { ...s.stats, caught: s.stats.caught + 1 } });
  Q.onCatch({ location: 'shore', weather: 'clear', night: false, tier: 0, mutated: false, bait: false, size: null, fishId: 'cod', ...c });
};
const door = (n) => Q.progressOf(DOORS[n - 1], Q.runState().doors[n]);

test('one door a day, none after the end, claimable until two days later', () => {
  const run = { startTime: 0, endTime: 7 * DAY_MS };
  assert.equal(hasOpened(run, 1, 0), true);
  assert.equal(hasOpened(run, 2, DAY_MS - 1), false);
  assert.equal(hasOpened(run, 7, 6 * DAY_MS), true);
  assert.equal(hasOpened(run, 8, 8 * DAY_MS), false, 'the event was over before door 8');
  assert.equal(claimable(run, 7, 9 * DAY_MS - 1), true);
  assert.equal(claimable(run, 7, 9 * DAY_MS), false);
});

test('every open door counts the same catch, and a locked door does not', () => {
  fresh(3);
  caught({ location: 'spikes', tier: 3, fishId: 'icicleeel' });
  assert.equal(door(1).value, 1);
  assert.equal(door(2).value, 1);
  assert.equal(Q.runState().doors[4], undefined);
  assert.equal(Q.doorStatus(1), 'ready');
  assert.equal(Q.doorStatus(2), 'open');
  assert.equal(Q.doorStatus(4), 'locked');
});

test('quest rules: streak resets on a repeat, rarity follows the level, species and places are counted once', () => {
  fresh(15);
  caught({ fishId: 'cod' }); caught({ fishId: 'perch' }); caught({ fishId: 'perch' });
  assert.equal(door(6).value, 2, 'the best streak so far stays on the bar');
  caught({ fishId: 'carp' }); caught({ fishId: 'bass', location: 'murk' });
  assert.equal(door(6).value, 3);
  assert.equal(door(11).value, 2);
  caught({ location: 'frost' });
  assert.equal(door(11).value, 3);
  assert.equal(door(7).value, 0, 'a common fish is not Rare');
  caught({ tier: 2 });
  assert.equal(door(7).value, 1);
  for (const id of ['iceperch', 'frozencod', 'icicleeel', 'iceperch', 'candycanecarp', 'santaclawscrab']) caught({ location: 'spikes', fishId: id, tier: 3 });
  assert.equal(door(15).value, 5);
});

test('levels: gained since the door opened, from any source', () => {
  fresh(3);
  assert.equal(door(3).value, 0);
  store.set({ level: 3, ledger: { ...store.get().ledger, xp: 1e12 } });
  assert.equal(door(3).value, 2);
});

test('fallbacks: no bait, event over, and waiting for night', () => {
  fresh(9);
  for (let i = 0; i < 15; i++) caught();
  assert.equal(Q.doorStatus(9), 'ready', 'no bait owned, so 15 catches open it');
  assert.equal(door(8).alt, null, 'no Frozen Spikes catches yet');
  for (let i = 0; i < 25; i++) caught({ location: 'spikes', fishId: 'iceperch' });
  assert.equal(Q.doorStatus(8), 'ready', '25 catches there also open the night door');

  fresh(4);
  const now = Date.now();
  christmas.sync({ eventId: 'christmas', runId: 'x1', startTime: now - 3 * DAY_MS - 1000, endTime: now - 500, active: false }, now);
  for (let i = 0; i < 15; i++) caught();
  assert.equal(Q.doorStatus(4), 'ready', 'no more snow there, so fishing counts');
  assert.equal(Q.doorStatus(1), 'ready');
});

test('door 14: a beginner may also open it with 20 catches there; a stronger player may not', () => {
  fresh(14);
  for (let i = 0; i < 20; i++) caught({ location: 'spikes', fishId: 'iceperch' });
  assert.equal(Q.doorStatus(14), 'ready');
  christmas.sync(null, Date.now()); store.reset(); store.set({ level: 40, ledger: { ...store.get().ledger, xp: 1e12 } }); startRun(14);
  for (let i = 0; i < 20; i++) caught({ location: 'spikes', fishId: 'iceperch' });
  assert.equal(Q.doorStatus(14), 'open');
});

test('progress can never exceed the catches made since the door opened', () => {
  fresh(2);
  const s = Q.runState();
  store.set({ advent: { x1: { ...s, doors: { ...s.doors, 2: { ...s.doors[2], main: 99 } } } } });
  assert.equal(door(2).value, 0);
  assert.equal(Q.doorStatus(2), 'open');
});

test('a cosmetic door is claimed once, gives its items, and the profile accepts the new titles and colors', () => {
  fresh(2);
  for (let i = 0; i < 10; i++) caught();
  assert.equal(Q.doorStatus(2), 'ready');
  A.applyAdventExtras(REWARDS[2]);
  Q.markClaimed(2, { pending: true });
  assert.equal(Q.doorStatus(2), 'claimed');
  assert.deepEqual(Q.runState().pending, [2]);
  assert.equal(store.get().bait.shiny, 3);
  assert.ok(store.get().titles.includes('Snowflake'));
  A.applyAdventExtras(REWARDS[6]);
  assert.equal(A.wearCosmetic('candyred'), true);
  assert.equal(A.wearCosmetic('holly'), false, 'not owned');
  const v = validateProfile({ level: 2, titles: ['Snowflake', "Santa's Favorite"], title: 'Snowflake', nameColor: 'candyred', frame: 'nonsense' });
  assert.equal(v.ok, true, v.reason);
  assert.equal(v.profile.nameColor, 'candyred');
  assert.equal(v.profile.frame, undefined);
});

test('a new run starts with fresh doors and keeps what was earned', () => {
  fresh(2);
  caught();
  A.applyAdventExtras(REWARDS[4]);
  Q.markClaimed(1);
  startRun(1, { runId: 'x2' });
  assert.equal(Q.runState().claimed[1], undefined);
  assert.equal(door(1).value, 0);
  assert.deepEqual(store.get().cosmetics.owned, ['snowflakes']);
});

test('Candy Cane Rod: from level 60, and fish caught in snow sell for 10% more without tripping the save check', () => {
  fresh(15);
  A.applyGift({ kind: 'rod', rodId: 'candycanerod' });
  assert.equal(A.equipRod('candycanerod'), false, 'level 60 first');
  store.set({ level: 60, xp: 0, ledger: { ...store.get().ledger, xp: 1e12 } });
  assert.equal(A.equipRod('candycanerod'), true);
  const rod = rods.find((r) => r.id === 'candycanerod');
  store.set({ location: 'spikes' });
  let sweet = null;
  for (let i = 0; i < 40 && !sweet; i++) { const r = A.recordCatch(fishById.frozencod, rod); if (r.item.sweet) sweet = r.item; }
  const snowing = Date.now() % (15 * 60000) < 10 * 60000; // the Frozen Spikes pattern: snow, snow, fog
  assert.equal(!!sweet, snowing);
  assert.deepEqual(checkState(store.get()), []);
});

test('the Candy Cane Rod cannot be bought, and a hand-added copy is caught', () => {
  fresh(15);
  store.set({ level: 200, xp: 0, money: 0, ledger: { ...store.get().ledger, xp: 1e12 } });
  assert.equal(A.rodAccess(rods.find((r) => r.id === 'candycanerod')).ok, false);
  assert.equal(A.buyRod('candycanerod').ok, false);
  const s = store.get();
  assert.ok(checkState({ ...s, ownedRods: [...s.ownedRods, 'candycanerod'] }).length, 'not given by the calendar');
});

test('a relic, fish and rod given by the server pass the save check', () => {
  fresh(15);
  A.applyGift({ kind: 'relic', relicId: 'halo', count: 1 });
  A.applyGift({ kind: 'fish', fishId: 'santaclawscrab', kg: 20, size: null, mutations: [] });
  A.applyGift({ kind: 'rod', rodId: 'candycanerod' });
  assert.deepEqual(checkState(store.get()), []);
});
