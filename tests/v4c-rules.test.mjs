import test from 'node:test';
import assert from 'node:assert/strict';
import { installStorage, seeded } from './helpers.mjs';

installStorage();
const { store, migrate } = await import('../src/systems/store.js');
const A = await import('../src/systems/actions.js');
const R = await import('../src/systems/roll.js');
const W = await import('../src/systems/world.js');
const M = await import('../src/systems/magic.js');
const { rollSecret, SECRET_ODDS, SECRET_FISH } = await import('../src/systems/secret.js');
const { fish, fishById, fishAvailable, describeReq } = await import('../src/data/fish.js');
const { rodById, rods } = await import('../src/data/rods.js');
const { enchants, enchantById } = await import('../src/data/enchants.js');
const { relics } = await import('../src/data/relics.js');
const { locationById } = await import('../src/data/locations.js');
const { rodContext } = await import('../src/systems/rodEffects.js');
const { validateCatch } = await import('../shared/validate.js');
const { announce } = await import('../shared/world.js');
const { balance } = await import('../src/data/balance.js');

const fresh = (initial = {}) => { installStorage(); store.reload(); if (Object.keys(initial).length) store.set(initial); };
const NIGHT = { season: 'summer', night: true, weather: 'clear', event: null };
const claimed = (...ids) => Object.fromEntries(ids.map((id) => [id, { claimed: true }]));

// ---------------- events ----------------
test('night events: only at night, the same for everyone, and about the promised frequency', () => {
  const C = W.CONSTANTS;
  let blood = 0, meteor = 0, nights = 0;
  for (let k = 0; k < 6000; k++) {
    const night = balance.world.epoch + k * C.CYCLE + C.HALF + 1000;
    const day = balance.world.epoch + k * C.CYCLE + 1000;
    assert.equal(W.eventAt(day), null, 'never in the day');
    const e = W.eventAt(night);
    assert.deepEqual(e, W.eventAt(night));
    nights++;
    if (e?.id === 'bloodmoon') blood++;
    if (e?.id === 'meteor') meteor++;
  }
  assert.ok(blood / nights > 0.06 && blood / nights < 0.11, `blood ${blood / nights}`);
  assert.ok(meteor / nights > 0.11 && meteor / nights < 0.18, `meteor ${meteor / nights}`);
  assert.equal(W.conditionsAt(balance.world.epoch + C.HALF + 1000, { event: 'bloodmoon' }).event.name, 'Blood Moon');
  assert.equal(W.conditionsAt(balance.world.epoch + C.HALF + 1000, { event: null }).event, null);
});

test('event fish only show up during their event; Blood Moon raises the Cursed chance for every rod', () => {
  const crimson = fishById.crimsoncarp, comet = fishById.cometray;
  const c = (id) => ({ ...NIGHT, event: id ? { id } : null });
  assert.equal(fishAvailable(crimson, { location: 'shore', conditions: c(null) }), false);
  assert.equal(fishAvailable(crimson, { location: 'shore', conditions: c('meteor') }), false);
  assert.equal(fishAvailable(crimson, { location: 'shore', conditions: c('bloodmoon') }), true);
  assert.equal(fishAvailable(comet, { location: 'frost', conditions: c('meteor') }), true);
  assert.equal(describeReq(crimson), 'Blood Moon');
  const rod = rodById('rusty');
  assert.equal(rodContext(rod, c(null), 'shore').boosts.cursed, undefined);
  assert.ok(rodContext(rod, c('bloodmoon'), 'shore').boosts.cursed > 0);
  const rng = seeded(5); let cursed = 0; const N = 60000;
  const boosts = rodContext(rodById('trident'), c('bloodmoon'), 'shore').boosts;
  for (let i = 0; i < N; i++) if (R.rollMutations(4, { tier: 4, location: 'shore', boosts }, rng).includes('cursed')) cursed++;
  assert.ok(cursed / N > 0.005 && cursed / N < 0.05, `cursed ${cursed / N}`);
});

// ---------------- Owl's Land ----------------
test("Owl's Land: level 300, night only, and an elevator token (4,000 D) or the unlimited pass (100,000 D)", () => {
  const owl = locationById('owl');
  const night = { night: true };
  W.setDebug({ force: { night: true } });
  fresh({ level: 299, money: 1e6 });
  assert.equal(A.locationAccess(owl).kind, 'level');
  store.set({ level: 300 });
  assert.equal(A.locationAccess(owl).kind, 'elevator');
  assert.equal(A.travelTo('owl').ok, false);
  assert.equal(M.buyElevatorToken().ok, true);
  assert.equal(store.get().money, 1e6 - 4000);
  assert.equal(A.travelTo('owl').ok, true);
  assert.equal(store.get().location, 'owl');
  assert.equal(store.get().elevator.tokens, 0); // the ride used the token
  A.travelTo('shore');
  assert.equal(A.travelTo('owl').ok, false); // no token left
  assert.equal(M.buyElevatorPass().ok, true);
  assert.equal(store.get().money, 1e6 - 4000 - 100000);
  A.travelTo('owl'); A.travelTo('shore'); assert.equal(A.travelTo('owl').ok, true);
  assert.equal(store.get().elevator.pass, true);
  assert.equal(M.buyElevatorToken().ok, false); // pass owners do not need tokens
  // daytime: closed
  W.setDebug({ force: { night: false } });
  assert.equal(A.locationAccess(owl).kind, 'night');
  W.setDebug({ force: {} });
  void night;
});

test("Owl's Land has 16 fish of its own and always something to catch at night", () => {
  const owlFish = fish.filter((f) => f.loc.includes('owl'));
  assert.equal(owlFish.length, 16);
  assert.ok(owlFish.filter((f) => f.tier === 6).length >= 5);
  for (const weather of W.WEATHERS) assert.ok(fish.some((f) => fishAvailable(f, { location: 'owl', conditions: { ...NIGHT, weather: weather === 'snow' ? 'clear' : weather } })));
});

// ---------------- relics and enchants ----------------
test('relics: Normal any time, Space at night (a lot in a Meteor Shower), Celestial from Mythic and up, Event only in the event', () => {
  const always = () => 0;
  assert.deepEqual(M.rollRelicDrops({ tier: 0, c: { night: false, event: null } }, always), { pebble: 1 });
  assert.deepEqual(M.rollRelicDrops({ tier: 5, c: { night: true, event: null } }, always), { pebble: 1, stardust: 1, halo: 1 });
  assert.deepEqual(M.rollRelicDrops({ tier: 3, c: { night: true, event: { id: 'bloodmoon' } } }, always), { pebble: 1, stardust: 1, bloodshard: 1 });
  assert.deepEqual(M.rollRelicDrops({ tier: 3, c: { night: true, event: { id: 'meteor' } } }, always), { pebble: 1, stardust: 1, meteorfrag: 1 });
  const rng = seeded(2); let n = 0;
  for (let i = 0; i < 20000; i++) n += M.rollRelicDrops({ tier: 3, c: { night: true, event: { id: 'meteor' } } }, rng).stardust ?? 0;
  assert.ok(n / 20000 > 0.1 && n / 20000 < 0.14);
  assert.equal(relics.length, 5);
});

test('enchants: cost relics and D, one per rod, replacing the old one, and the rod really changes', () => {
  fresh({ money: 1e9, relics: { pebble: 20, stardust: 3 }, ownedRods: ['rusty', 'bamboo'], rod: 'rusty' });
  const lucky = enchantById.lucky;
  const base = rodById('rusty');
  assert.equal(M.enchantStatus(store.get(), 'rusty', 'starlit').ok, true);
  assert.equal(M.enchantStatus(store.get(), 'rusty', 'celestialluck').ok, false); // no Halo Shards
  assert.equal(M.enchantStatus(store.get(), 'bowl', 'lucky').ok, false); // not owned
  assert.equal(M.applyEnchant('rusty', 'lucky').ok, true);
  assert.equal(store.get().relics.pebble, 20 - lucky.cost.pebble);
  assert.equal(store.get().money, 1e9 - lucky.money);
  assert.equal(A.currentRod().luck, Math.round(base.luck * 1.25) || base.luck);
  // enchant on a rod with real luck
  M.applyEnchant('rusty', 'steady');
  assert.equal(store.get().enchants.rusty, 'steady'); // replaced
  assert.equal(A.currentRod().control, base.control + 25);
  assert.equal(M.applyEnchant('rusty', 'steady').ok, false); // already on it
  // the same enchant on a different rod is fine
  store.set({ rod: 'bamboo' });
  assert.equal(A.currentRod().control, rodById('bamboo').control);
  assert.equal(M.applyEnchant('bamboo', 'toughline').ok, true);
  assert.equal(A.currentRod().effects.grip, true);
  assert.ok(enchants.filter((e) => e.group === 'joke').every((e) => Object.keys(e.cost).length === 0));
  assert.deepEqual([...new Set(enchants.map((e) => e.group))].sort(), ['celestial', 'event', 'joke', 'normal', 'space']);
});

test('enchanted rods feed the reel and the luck rules: Starlit is a night bonus and Weightless a bigger bar', () => {
  const rod = M.enchantedRod(rodById('zeusrod'), 'starlit');
  assert.ok(rodContext(rod, { ...NIGHT, night: true }, 'shore').luck > rodContext(rod, { ...NIGHT, night: false }, 'shore').luck);
  assert.equal(M.enchantedRod(rodById('rusty'), 'weightless').effects.gust, 3);
  assert.equal(M.enchantedRod(rodById('rusty'), 'nope'), rodById('rusty'));
  const joke = M.enchantedRod(rodById('rusty'), 'slippery');
  assert.equal(joke.control, 0); // never below zero
});

// ---------------- Mutation Machine ----------------
test('the Mutation Machine: level 100 and Hermes\'s quests; about 25 percent of the value; good or bad; at most 3 mutations', () => {
  const f = fishById.cod;
  const item = (uid, mutations = []) => ({ uid, fishId: 'cod', kg: 3, size: null, mutations, price: R.priceOf(f, mutations, null, 3) });
  fresh({ level: 99, money: 1e6, bag: [item(1)] });
  assert.equal(M.useMachine(1).ok, false);
  store.set({ level: 100 });
  assert.equal(M.useMachine(1).ok, false); // quests missing
  store.set({ quests: claimed('h1', 'h2') });
  assert.equal(M.machineAccess().ok, true);
  const before = store.get().bag[0].price;
  const good = M.useMachine(1, () => 0.99); // rng high: not bad, picks the last good one
  assert.equal(good.ok, true); assert.equal(good.bad, false);
  assert.equal(good.cost, Math.round(before * 0.25));
  assert.equal(store.get().money, 1e6 - good.cost);
  assert.ok(store.get().bag[0].price > before, 'a good mutation raises the price');
  assert.ok(store.get().book.cod === undefined || store.get().book.cod.mutations.includes(good.mutation));
  store.set({ bag: [item(2)] });
  const bad = M.useMachine(2, () => 0); // rng low: bad
  assert.equal(bad.bad, true);
  assert.ok(['unlucky', 'small'].includes(bad.mutation));
  assert.ok(store.get().bag[0].price < R.priceOf(f, [], null, 3));
  store.set({ bag: [item(3, ['golden', 'greedy', 'shaky'])] });
  assert.equal(M.useMachine(3).ok, false);
  store.set({ money: 0, bag: [item(4)] });
  assert.equal(M.useMachine(4).reason, 'Not enough D');
  // across many runs about 30 percent are bad
  fresh({ level: 100, money: 1e12, quests: claimed('h1', 'h2') });
  const rng = seeded(11); let bads = 0;
  for (let i = 0; i < 2000; i++) { store.set({ bag: [item(1)] }); if (M.useMachine(1, rng).bad) bads++; }
  assert.ok(bads / 2000 > 0.25 && bads / 2000 < 0.35, `bad ${bads / 2000}`);
});

// ---------------- Secret rarity ----------------
test('Secret: Sasha and Masha, about 1 in 5,000,000, 8 to 9 kg, 100,000 D per kg, no mutations or size', () => {
  assert.equal(SECRET_ODDS, 5000000);
  assert.deepEqual(SECRET_FISH.map((f) => f.name).sort(), ['Masha', 'Sasha']);
  assert.equal(rollSecret(() => 0.5), null);
  assert.equal(rollSecret(() => 0).secret, true);
  let hits = 0; const rng = seeded(9);
  for (let i = 0; i < 2000000; i++) if (rollSecret(rng)) hits++;
  assert.ok(hits <= 6, `hits ${hits}`);
  for (const f of SECRET_FISH) {
    assert.deepEqual(f.kg, [8, 9]);
    assert.equal(R.priceOf(f, [], null, 8.5), 850000);
    assert.equal(fish.filter((x) => fishAvailable(x, { location: 'olymp', conditions: NIGHT })).includes(f), false);
  }
  fresh({ money: 0 });
  const r = A.recordCatch(fishById.sashaturtle, rodById('trident'));
  assert.deepEqual(r.item.mutations, []);
  assert.equal(r.item.size, null);
  assert.equal(r.item.price, Math.round(r.item.kg * 100000));
  assert.ok(r.item.kg >= 8 && r.item.kg <= 9);
});

test('Secret catches validate on the server side, fake ones do not, and the announcement is worded', () => {
  const ok = validateCatch({ fishId: 'mashaturtle', kg: 8.4, size: null, mutations: [] });
  assert.equal(ok.ok, true);
  assert.equal(ok.price, 840000);
  assert.equal(validateCatch({ fishId: 'mashaturtle', kg: 8.4, size: 'giant', mutations: [] }).ok, false);
  assert.equal(validateCatch({ fishId: 'mashaturtle', kg: 8.4, size: null, mutations: ['golden'] }).ok, false);
  assert.equal(validateCatch({ fishId: 'mashaturtle', kg: 12, size: null, mutations: [] }).ok, false);
  assert.equal(announce.secret('Ann', 'Sasha'), 'Ann caught Sasha, a Secret fish!');
});

// ---------------- endgame rods and the online rods ----------------
test('15 new rods: seasonal, joke, endgame and four that need the online world', () => {
  assert.equal(rods.length, 36);
  for (const id of ['starlight', 'chronos', 'kinggreed', 'touchgrass', 'blossom', 'sunburn', 'harvest', 'slotmachine', 'overflow', 'wetnoodle', 'mrfish', 'orcafang', 'megalodonjaw', 'titanspine', 'leviathanfang']) assert.ok(rods.some((r) => r.id === id), id);
  const spring = { ...NIGHT, night: false, season: 'spring' }, summer = { ...spring, season: 'summer' };
  assert.equal(rodContext(rodById('blossom'), spring, 'shore').luck, 2 * rodContext(rodById('blossom'), summer, 'shore').luck);
  assert.equal(rodContext(rodById('touchgrass'), spring, 'shore').luck, 6 * rodContext(rodById('touchgrass'), spring, 'frost').luck);
  assert.equal(rodById('slotmachine').slots, 5);
  assert.ok(rods.every((r) => r.level <= 1000));
});

test('online rods are crafted from global-fish teeth and Titan Scales, and teeth only drop from a confirmed global catch', () => {
  fresh({ level: 900, money: 1e12, materials: { titanScale: 30, abyssPearl: 0, krakenInk: 0, orcaTooth: 0, megalodonTooth: 0, narwhalTusk: 0 } });
  assert.equal(A.rodAccess(rodById('titanspine')).kind, 'craft');
  assert.equal(A.rodAccess(rodById('orcafang')).ok, false);
  assert.match(A.rodAccess(rodById('orcafang')).reason, /0\/1 Orca Tooth/);
  // a local (unconfirmed) Orca catch gives no tooth; a server-confirmed one does
  for (let i = 0; i < 5; i++) A.recordCatch(fishById.orca, rodById('rusty'));
  assert.equal(store.get().materials.orcaTooth, 0);
  A.recordCatch(fishById.orca, rodById('rusty'), { fromGlobal: true });
  assert.equal(store.get().materials.orcaTooth, 1);
  assert.equal(A.buyRod('orcafang').ok, true);
  assert.equal(store.get().materials.orcaTooth, 0);
  assert.equal(store.get().materials.titanScale, 25);
  assert.equal(A.buyRod('titanspine').ok, true);
  assert.equal(store.get().materials.titanScale, 0);
  assert.equal(A.rodAccess(rodById('leviathanfang')).ok, false);
});

// ---------------- numbers ----------------
test('40 new fish, level cap 1000, and a save from v4b migrates to v6 without losing anything', () => {
  assert.equal(fish.filter((f) => f.v4c).length, 40);
  assert.equal(balance.xp.maxLevel, 1000);
  let prev = 0;
  for (const l of [1, 100, 500, 800, 999]) { const x = A.xpForNext(l); assert.ok(x > prev); prev = x; }
  const old = { version: 5, money: 123, level: 700, ownedRods: ['rusty', 'trident'], rod: 'trident', location: 'abyss', materials: { titanScale: 2, abyssPearl: 7 }, unlocked: ['rainbow'] };
  const s = migrate(old);
  assert.equal(s.version, 6);
  assert.equal(s.money, 123); assert.equal(s.level, 700); assert.equal(s.location, 'abyss');
  assert.deepEqual(s.relics, {}); assert.deepEqual(s.enchants, {}); assert.deepEqual(s.elevator, { pass: false, tokens: 0 });
  assert.equal(s.materials.abyssPearl, 7); assert.equal(s.materials.orcaTooth, 0);
  assert.deepEqual(s.unlocked, ['rainbow']);
  const odd = migrate({ version: 5, relics: 'x', enchants: [], elevator: { pass: 'yes', tokens: -3 } });
  assert.deepEqual(odd.relics, {}); assert.deepEqual(odd.enchants, {}); assert.deepEqual(odd.elevator, { pass: false, tokens: 0 });
});
