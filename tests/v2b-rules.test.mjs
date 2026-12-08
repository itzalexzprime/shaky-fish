import { locations } from '../src/data/locations.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { installStorage, seeded } from './helpers.mjs';

installStorage();
const { store } = await import('../src/systems/store.js');
const A = await import('../src/systems/actions.js');
const R = await import('../src/systems/roll.js');
const W = await import('../src/systems/world.js');
const { fish, fishById, fishAvailable } = await import('../src/data/fish.js');
const { rodById } = await import('../src/data/rods.js');
const { balance } = await import('../src/data/balance.js');
const { junk, treasure } = await import('../src/data/junk.js');
const { quests, npcs, lore } = await import('../src/data/quests.js');
const { achievements, skins } = await import('../src/data/achievements.js');
const { boats } = await import('../src/data/boats.js');
const fresh = (patch = {}) => { installStorage(); store.reload(); W.setDebug({ offsetMs: 0, force: {} }); if (Object.keys(patch).length) store.set(patch); };

// ---------------- sizes ----------------
test('about 10 percent of fish are Tiny and about 10 percent are Giant', () => {
  const rng = seeded(5); let tiny = 0, giant = 0, colossal = 0; const n = 100000;
  for (let i = 0; i < n; i++) { const s = R.rollSize(fishById.cod, rng).size; if (s === 'tiny') tiny++; if (s === 'giant') giant++; if (s === 'colossal') colossal++; }
  assert.ok(Math.abs(tiny / n - 0.1) < 0.01, `tiny ${tiny / n}`);
  assert.ok(Math.abs(colossal / n - 0.01) < 0.004, `colossal ${colossal / n}`);
  assert.ok(Math.abs(giant / n - 0.09) < 0.01, `giant ${giant / n}`); // the top 1 percent is Colossal now
});

test('every fish rolls a weight inside its own KG range', () => {
  const rng = seeded(9);
  for (const f of fish) for (let i = 0; i < 200; i++) {
    const { kg } = R.rollSize(f, rng);
    assert.ok(kg >= f.kg[0] - 0.01 && kg <= f.kg[1] + 0.01, `${f.id} ${kg}`);
  }
});

test('Tiny sells for a little less and Giant sells for more', () => {
  const base = R.priceOf(fishById.cod, []);
  assert.equal(R.priceOf(fishById.cod, [], 'tiny'), Math.round(base * 0.8));
  assert.equal(R.priceOf(fishById.cod, [], 'giant'), Math.round(base * 1.5));
  assert.equal(R.priceOf(fishById.cod, ['golden', 'greedy']), 800, 'no size class keeps the v1 example exact');
  assert.equal(R.priceOf(fishById.cod, ['golden', 'greedy'], 'giant'), 1200);
});

test('size class of a record weight matches the roll bands', () => {
  assert.equal(R.sizeClassOf(fishById.cod, 0.8), 'tiny');
  assert.equal(R.sizeClassOf(fishById.cod, 12), 'colossal'); assert.equal(R.sizeClassOf(fishById.cod, 10), 'giant');
  assert.equal(R.sizeClassOf(fishById.cod, 4), null);
});

test('the record board keeps the biggest catch per fish', () => {
  fresh();
  let best = 0;
  for (let i = 0; i < 30; i++) { A.recordCatch(fishById.cod, rodById('rusty')); best = Math.max(best, store.get().bag.at(-1).kg); }
  assert.equal(store.get().book.cod.bestKg, best);
  assert.equal(store.get().book.cod.caught, 30);
});

// ---------------- junk and treasure ----------------
test('3 to 5 percent of bites bring up junk or treasure', () => {
  const rng = seeded(1); let hit = 0, chests = 0; const n = 200000;
  for (let i = 0; i < n; i++) { const r = R.rollJunk(rng); if (r) { hit++; if (r.kind === 'treasure') chests++; } }
  assert.ok(hit / n >= 0.03 && hit / n <= 0.05, `rate ${hit / n}`);
  assert.ok(chests > 0 && chests < hit);
});

test('there are plenty of funny junk items with tiny prices', () => {
  assert.ok(junk.length >= 8);
  for (const j of junk) { assert.ok(j.price >= 1 && j.price <= 10, j.id); assert.ok(j.desc.length > 10); }
  assert.ok(treasure.length >= 3);
});

test('junk lands in the bag and the junk book; it sells for a little', () => {
  fresh();
  A.recordJunk({ kind: 'junk', item: junk[0] });
  const s = store.get();
  assert.equal(s.bag[0].kind, 'junk'); assert.equal(s.junkBook[junk[0].id], 1); assert.equal(s.stats.junk, 1);
  assert.equal(A.sellOne(s.bag[0].uid), junk[0].price);
  assert.equal(store.get().money, junk[0].price);
});

test('treasure pays money and bait straight away', () => {
  fresh();
  A.recordJunk({ kind: 'treasure', item: treasure[0], money: 500, bait: { worm: 2 } });
  const s = store.get();
  assert.equal(s.money, 500); assert.equal(s.bait.worm, 2); assert.equal(s.stats.treasure, 1); assert.equal(s.bag.length, 0);
});

// ---------------- boats and the far zone ----------------
test('far-only fish never appear near the pier, and rarer fish are likelier far out', () => {
  const cond = { season: 'summer', night: false, weather: 'clear' };
  const far = fish.filter((f) => f.zone === 'far');
  assert.ok(far.length >= 6);
  for (const f of far) {
    assert.equal(fishAvailable(f, { location: f.loc[0], conditions: { ...cond, night: true, weather: 'fog' }, zone: 'near' }), false);
  }
  const rng = seeded(3);
  const rareShare = (zone) => { let rare = 0; for (let i = 0; i < 20000; i++) if (R.pickFish({ luck: 0, location: 'shore', conditions: cond, zone }, rng).tier >= 2) rare++; return rare / 20000; };
  assert.ok(rareShare('far') > rareShare('near') * 2, `${rareShare('far')} vs ${rareShare('near')}`);
  const seen = new Set();
  for (let i = 0; i < 20000; i++) seen.add(R.pickFish({ luck: 100, location: 'shore', conditions: cond, zone: 'far' }, rng).id);
  assert.ok(seen.has('shoaltuna'));
});

test('two boats exist; they are bought with money and a level', () => {
  assert.equal(boats.length, 2);
  fresh();
  assert.match(A.buyBoat('rowboat').reason, /level 20/);
  store.set({ level: 20 }); assert.match(A.buyBoat('rowboat').reason, /Not enough/);
  store.set({ money: 5000 });
  assert.equal(A.buyBoat('rowboat').ok, true);
  assert.equal(store.get().money, 0); assert.deepEqual(store.get().boats, ['rowboat']);
  assert.equal(A.buyBoat('rowboat').ok, false);
  assert.match(A.buyBoat('runner').reason, /level 70/);
});

test('you need a boat to go to the far zone, and the rowboat is not safe in storms', () => {
  fresh();
  assert.match(A.zoneChange('far').reason, /need a boat/);
  store.set({ level: 80, money: 1e6 }); A.buyBoat('rowboat');
  W.setDebug({ force: { weather: 'clear' } });
  assert.equal(A.setZone('far').ok, true); assert.equal(store.get().zone, 'far');
  assert.equal(A.setZone('near').ok, true);
  W.setDebug({ force: { weather: 'storm' } });
  assert.match(A.setZone('far').reason, /stormy/);
  A.buyBoat('runner');
  assert.equal(A.setZone('far').ok, true, 'the faster boat is safe in a storm');
  assert.ok(A.currentBoat().travelSeconds < boats[0].travelSeconds);
  W.setDebug({ force: {} });
});

test('travelling to another place brings you back to the near zone and counts as a visit', () => {
  fresh({ level: 80, money: 1e6 }); A.buyBoat('rowboat'); store.set({ zone: 'far' });
  A.travelTo('frost');
  assert.equal(store.get().zone, 'near');
  assert.deepEqual(store.get().visited.sort(), ['frost', 'shore']);
});

// ---------------- bait ----------------
test('bait is used up one per cast and only when selected', () => {
  fresh({ bait: { worm: 2, shiny: 0, golden: 0 } });
  assert.equal(A.consumeBait(), null);
  assert.equal(A.selectBait('shiny'), false, 'cannot select bait you do not have');
  assert.equal(A.selectBait('worm'), true);
  assert.equal(A.consumeBait().id, 'worm'); assert.equal(store.get().bait.worm, 1);
  assert.equal(A.consumeBait().id, 'worm'); assert.equal(store.get().bait.worm, 0);
  assert.equal(store.get().activeBait, null);
  assert.equal(A.consumeBait(), null);
});

// ---------------- quests and lore ----------------
test('each fisherman has 2 to 4 quests, and every quest unlocks lore', () => {
  assert.equal(npcs.length, 6); // Barnaby, Greta, Mags, then Iris (Rainbow Islands) and Hermes (Olymp) in v4a
  for (const n of npcs) { const qs = quests.filter((q) => q.npc === n.id); assert.ok(qs.length >= 2 && qs.length <= 4, n.id); assert.ok(qs.every((q) => npcs.find((x) => x.id === q.npc).loc)); }
  assert.deepEqual([...new Set(quests.map((q) => q.type))].sort(), ['catch', 'catchFish', 'level', 'sell']);
  for (const q of quests) assert.ok(lore.find((l) => l.id === q.lore), q.id);
  assert.ok(lore.some((l) => /Sea Titan/.test(l.text)) && lore.some((l) => /heartbeat/.test(l.text)) && lore.some((l) => /Zeus Fish/.test(l.text)));
});

test('quest progress, claim gates, rewards, titles and lore', () => {
  fresh();
  const q = (id) => quests.find((x) => x.id === id);
  assert.equal(A.claimQuest('b1').reason, 'Not finished yet');
  store.set({ stats: { ...store.get().stats, caught: 7 } });
  assert.deepEqual([A.questProgress(q('b1')).value, A.questProgress(q('b1')).done], [7, false]);
  store.set({ stats: { ...store.get().stats, caught: 12 } });
  const r = A.claimQuest('b1');
  assert.equal(r.ok, true);
  assert.equal(store.get().money, 200); assert.equal(store.get().bait.worm, 3);
  assert.ok(store.get().lore.includes('lore1')); assert.equal(r.lore.id, 'lore1');
  assert.equal(A.claimQuest('b1').reason, 'Already claimed');
  // a specific fish
  assert.equal(A.questProgress(q('b2')).done, false);
  store.set({ book: { cod: { caught: 1, bestKg: 2, mutations: [] } } });
  assert.equal(A.claimQuest('b2').ok, true);
  assert.ok(store.get().titles.includes('Cod Wrangler'));
  // selling total and level
  store.set({ stats: { ...store.get().stats, sold: 3000 }, level: 12 });
  assert.equal(A.claimQuest('b3').ok, true); assert.equal(A.claimQuest('b4').ok, true);
  assert.ok(store.get().titles.includes('Pier Regular'));
});

test('place-specific catch quests only count fish caught in that place', () => {
  fresh({ stats: { ...store.get().stats, caught: 40, byLoc: { shore: 40, frost: 3 } } });
  assert.equal(A.questProgress(quests.find((x) => x.id === 'g1')).value, 3);
  assert.equal(A.questProgress(quests.find((x) => x.id === 'm1')).value, 0);
});

test('catching fish counts per place and per zone', () => {
  fresh({ location: 'frost', zone: 'near' });
  A.recordCatch(fishById.frostperch, rodById('rusty'));
  store.set({ boat: 'rowboat', boats: ['rowboat'], zone: 'far' });
  A.recordCatch(fishById.icebreakerpike, rodById('rusty'));
  const s = store.get().stats;
  assert.equal(s.caught, 2); assert.equal(s.byLoc.frost, 2); assert.deepEqual([s.byZone.near, s.byZone.far], [1, 1]);
});

// ---------------- achievements, titles, skins ----------------
test('there are about 20 achievements; each gives a title and some unlock rod skins', () => {
  assert.ok(achievements.length >= 20 && achievements.length <= 26);
  assert.ok(achievements.every((a) => a.title));
  assert.equal(new Set(achievements.map((a) => a.title)).size, achievements.length, 'titles are unique');
  assert.ok(skins.length >= 6);
  for (const a of achievements) if (a.skin) assert.ok(skins.find((s) => s.id === a.skin), a.id);
});

test('achievements are earned once, give their title and skin, and can be chosen', () => {
  fresh();
  assert.deepEqual(A.checkAchievements(), []);
  store.set({ stats: { ...store.get().stats, caught: 1, mutated: 1, giants: 1 } });
  const got = A.checkAchievements().map((a) => a.id).sort();
  assert.deepEqual(got, ['firstCatch', 'giant', 'mutation']);
  assert.deepEqual(A.checkAchievements(), [], 'not earned twice');
  assert.ok(store.get().titles.includes('Newcomer') && store.get().titles.includes('Lucky Strike'));
  assert.equal(A.setTitle('Big Fish'), true); assert.equal(store.get().title, 'Big Fish');
  assert.equal(A.setTitle('Not A Title'), false);
  assert.equal(A.setSkin('storm'), false, 'locked skin');
  store.set({ book: { zeusfish: { caught: 1, bestKg: 100, mutations: [] } } });
  assert.ok(A.checkAchievements().some((a) => a.id === 'zeus'));
  assert.equal(A.setSkin('storm'), true); assert.equal(A.activeSkin().id, 'storm');
  assert.equal(A.setSkin(null), true);
});

test('special achievements: 3-mutation stack, first Agonoic, Cosmic, mythic, many types', () => {
  fresh();
  store.set({ stats: { ...store.get().stats, maxStack: 3, agonoic: 1, cosmic: 1, junk: 20, treasure: 1 }, boats: ['rowboat'], visited: locations.map((l) => l.id), level: 300 });
  const entry = { caught: 1, bestKg: 1, mutations: [] };
  store.set({ book: { ...Object.fromEntries(fish.slice(0, 50).map((f) => [f.id, entry])), phantomray: entry, zeusfish: entry } });
  const ids = A.checkAchievements().map((a) => a.id);
  for (const want of ['triple', 'agonoic', 'cosmic', 'junk20', 'treasure', 'skipper', 'wanderer', 'mythic', 'exotic', 'types10', 'types25', 'types50', 'lvl15', 'lvl50', 'lvl150', 'lvl300']) assert.ok(ids.includes(want), want);
});

test('finishing every quest earns Friend of the Lake and the Ember skin', () => {
  fresh({ quests: Object.fromEntries(quests.map((q) => [q.id, { claimed: true }])) });
  const ids = A.checkAchievements().map((a) => a.id);
  assert.ok(ids.includes('quests')); assert.ok(store.get().skins.includes('ember'));
});

// ---------------- trophy shelf ----------------
test('the trophy shelf holds up to 5 fish and keeps them after you sell', () => {
  fresh();
  for (let i = 0; i < 7; i++) A.recordCatch(fishById.cod, rodById('rusty'));
  const uids = store.get().bag.map((b) => b.uid);
  for (const uid of uids.slice(0, 5)) assert.equal(A.shelfAdd(uid).ok, true);
  assert.match(A.shelfAdd(uids[5]).reason, /full/);
  A.sellOne(uids[0]);
  assert.equal(store.get().shelf.length, 5);
  A.shelfRemove(0); assert.equal(store.get().shelf.length, 4);
  A.recordJunk({ kind: 'junk', item: junk[0] });
  assert.match(A.shelfAdd(store.get().bag.at(-1).uid).reason, /Only fish/);
});

// ---------------- daily login streak ----------------
test('daily reward: first day, same day twice, next day, skipped day, day 7 and the cycle', () => {
  fresh();
  const rng = () => 0.99; // never a surprise
  assert.equal(A.dailyStatus('2030-03-01').day, 1);
  const d1 = A.claimDaily('2030-03-01', rng);
  assert.equal(d1.ok, true); assert.equal(d1.day, 1); assert.equal(store.get().money, 100); assert.equal(store.get().bait.worm, 2);
  assert.equal(A.claimDaily('2030-03-01', rng).ok, false, 'only once a day');
  assert.equal(A.claimDaily('2030-03-02', rng).streak, 2);
  assert.equal(A.claimDaily('2030-03-04', rng).streak, 1, 'a missed day resets the streak');
  for (const [i, day] of ['2030-03-05', '2030-03-06', '2030-03-07', '2030-03-08', '2030-03-09'].entries()) assert.equal(A.claimDaily(day, rng).streak, i + 2);
  const d7 = A.claimDaily('2030-03-10', rng);
  assert.equal(d7.day, 7); assert.ok(d7.surprise, 'day 7 includes a mutation surprise');
  assert.equal(d7.surprise.mutations.length, 1);
  assert.ok(store.get().bag.some((b) => b.uid === d7.surprise.uid));
  assert.equal(A.claimDaily('2030-03-11', rng).day, 1, 'the cycle starts again');
});

test('a small chance of a mutation surprise on other days', () => {
  fresh();
  const lucky = A.claimDaily('2031-01-01', () => 0);
  assert.ok(lucky.surprise);
  const normal = A.claimDaily('2031-01-02', () => 0.5);
  assert.equal(normal.surprise, null);
});

test('the balance knobs for v2b are in the data files', () => {
  assert.equal(balance.junk.chance, 0.04);
  assert.equal(balance.size.giantMult, 1.5);
});
