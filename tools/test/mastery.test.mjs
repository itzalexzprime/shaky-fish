// node --test tools/test/mastery.test.mjs
// Rod mastery and streaks: quests, buffs, the mastered rod, streak bonuses. No browser or server needed.
import test from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
(await import('../../src/systems/nyclock.ts')).forceBoost(false); // these numbers are for an ordinary day, not the New Year boost
const { store } = await import('../../src/systems/store.ts');
const M = await import('../../src/systems/mastery.ts');
const { MASTERY } = await import('../../src/data/mastery.ts');
const { rodById } = await import('../../src/data/rods.ts');

// a small seeded random generator so every run is the same
const seeded = (seed) => () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const fresh = () => { store.reset(); store.set({ ownedRods: ['rusty', 'reef', 'chronos', 'aurorarod', 'wetnoodle'], rod: 'reef' }); };
const types = (qs) => qs.map((q) => q.type).sort();
const ctx = (over = {}) => ({ rodId: 'reef', tier: 0, mutated: false, size: null, night: false, weather: 'clear', location: 'shore', fishId: 'cod', ...over });
const setEntry = (rodId, entry) => store.set({ mastery: { ...store.get().mastery, rods: { ...store.get().mastery.rods, [rodId]: entry } } });

test('quests: 3 for a normal rod, 4 for level 250 and up, never two of one type', () => {
  assert.equal(M.pickQuests(rodById('reef'), 1).length, 3);
  assert.equal(M.pickQuests(rodById('aurorarod'), 1).length, 4);
  for (let seed = 1; seed < 40; seed++) {
    const qs = M.pickQuests(rodById('aurorarod'), seed);
    assert.equal(new Set(qs.map((q) => q.type)).size, qs.length);
    assert.ok(qs.every((q) => q.n > 0 && q.progress === 0));
  }
});

test('quests: different seeds give different sets, and "avoid" keeps the old types out', () => {
  const sets = new Set(Array.from({ length: 30 }, (_, i) => types(M.pickQuests(rodById('reef'), i + 1)).join()));
  assert.ok(sets.size > 3, 'seeds vary the set');
  const old = M.pickQuests(rodById('reef'), 5);
  for (let seed = 1; seed < 30; seed++) {
    const next = M.pickQuests(rodById('reef'), seed, old.map((q) => q.type));
    assert.ok(next.every((q) => !old.some((o) => o.type === q.type)), 'a redo shares no template with the last set when the pool allows');
  }
});

test('buff: every kind stays inside its allowed range', () => {
  const rng = seeded(42);
  const seen = new Set();
  for (let i = 0; i < 2000; i++) {
    const b = M.rollBuff(rodById('reef'), rng);
    seen.add(b.kind);
    if (b.kind === 'luck') assert.ok(b.mul >= 1.3 && b.mul <= 1.8);
    if (b.kind === 'haste') assert.ok(b.points >= 40 && b.points <= 98);
    if (b.kind === 'size') assert.ok(b.k >= 1.3 && b.k <= 2.0);
    if (b.kind === 'mutation') assert.ok(MASTERY.mutationPool.includes(b.mutation) && b.boost >= 3 && b.boost <= 8);
    if (b.kind === 'passives') assert.ok(b.passives.length === 2 && b.passives[0] !== b.passives[1] && b.passives.every((p) => MASTERY.passivePool.includes(p)));
  }
  assert.deepEqual([...seen].sort(), [...MASTERY.buffKinds].sort(), 'all six kinds can come up');
});

test('buff: the weights decide, and a rod with 60+ haste never rolls the haste buff', () => {
  assert.equal(M.rollBuff(rodById('reef'), () => 0).kind, 'luck');
  assert.equal(M.rollBuff(rodById('reef'), () => 0.9999).kind, 'null');
  for (let i = 0; i < 1500; i++) assert.notEqual(M.rollBuff(rodById('chronos'), seeded(i + 1)).kind, 'haste'); // Chronos has 60 haste
});

test('mastered rod: a luck buff still helps a rod with 0 or 1 luck', () => {
  const buff = { kind: 'luck', mul: 1.5 };
  const mastered = (id) => M.masteredRod(rodById(id), { status: 'mastered', buff });
  assert.ok(mastered('rusty').luck >= 50, 'Rusty Stick (0 luck) gains 50 points');
  assert.ok(mastered('wetnoodle').luck > 1, 'Wet Noodle (1 luck) gains too');
  assert.equal(mastered('reef').luck, Math.round(Math.max(40 * 1.5, 40 + 50)), 'the spec formula: max(luck*mul, luck+(mul-1)*100)');
});

test('mastered rod: each buff kind lands on the right stat, and an unmastered rod is returned untouched', () => {
  const reef = rodById('reef');
  assert.equal(M.masteredRod(reef, null), reef);
  assert.equal(M.masteredRod(reef, { status: 'active', buff: { kind: 'luck', mul: 1.8 } }), reef);
  const m = (buff) => M.masteredRod(reef, { status: 'mastered', buff });
  assert.equal(m({ kind: 'haste', points: 50 }).haste, reef.haste + 50);
  assert.equal(m({ kind: 'mutation', mutation: 'golden', boost: 5 }).effects.mutBoost.golden, 5);
  assert.equal(m({ kind: 'size', k: 1.6 }).effects.sizeBoost, 1.6);
  const p = m({ kind: 'passives', passives: ['grip', 'gust'] }).effects;
  assert.equal(p.grip, true);
  assert.equal(p.gust, 2);
  const n = m({ kind: 'null' });
  assert.equal(n.effects.nullSwap, true);
  assert.equal(n.haste, reef.haste + 120);
  assert.ok(n.luck >= Math.round(reef.luck * 1.9));
  assert.equal(n.effects.mastered, true);
  const stack = M.masteredRod({ ...reef, effects: { ...reef.effects, mutBoost: { golden: 2 } } }, { status: 'mastered', buff: { kind: 'mutation', mutation: 'golden', boost: 4 } });
  assert.equal(stack.effects.mutBoost.golden, 8, 'a boosted mutation multiplies what the rod already has');
});

test('catching: only the equipped rod counts, and only what the quest asks for', () => {
  fresh();
  setEntry('reef', { status: 'active', times: 0, seed: 1, buff: null, quests: [{ type: 'mutated', n: 3, progress: 0 }, { type: 'giant', n: 3, progress: 0 }] });
  M.onCatch(ctx({ mutated: true }));
  M.onCatch(ctx({ size: 'giant' }));
  M.onCatch(ctx({ size: 'colossal', mutated: true }));
  M.onCatch(ctx({ rodId: 'rusty', mutated: true }));
  const q = M.entryOf('reef').quests;
  assert.equal(q[0].progress, 2);
  assert.equal(q[1].progress, 2);
  assert.equal(M.entryOf('rusty').quests.length >= 3, true, 'a rod gets its quests the first time it catches');
});

test('catching: tier and distinct-species quests count what they ask for', () => {
  fresh();
  setEntry('reef', { status: 'active', times: 0, seed: 1, buff: null, quests: [{ type: 'rare', n: 5, tier: 2, progress: 0 }, { type: 'species', n: 5, progress: 0, seen: [] }] });
  M.onCatch(ctx({ tier: 1, fishId: 'a' }));
  M.onCatch(ctx({ tier: 2, fishId: 'a' }));
  M.onCatch(ctx({ tier: 3, fishId: 'b' }));
  const q = M.entryOf('reef').quests;
  assert.equal(q[0].progress, 2, 'tier 2 or better only');
  assert.equal(q[1].progress, 2, 'two different species');
});

test('there is no streak quest, and no streak at all until the rod is mastered', () => {
  const rod = rodById('aurorarod');
  for (let seed = 1; seed < 60; seed++) assert.ok(M.pickQuests(rod, seed).every((q) => q.type !== 'streak'), 'no streak quest in any set');
  fresh();
  setEntry('reef', { status: 'active', times: 0, seed: 1, buff: null, quests: [{ type: 'night', n: 99, progress: 0 }] });
  for (let i = 0; i < 6; i++) assert.equal(M.onCatch(ctx()).streak, 0);
  assert.equal(store.get().mastery.streak.n, 0, 'six catches on an unmastered rod build nothing');
  assert.equal(store.get().mastery.streak.best, 0);
});

test('the catch that masters a rod does not count as streak 1; the next one does', () => {
  fresh();
  setEntry('reef', { status: 'active', times: 0, seed: 1, buff: null, quests: [{ type: 'mutated', n: 1, progress: 0 }] });
  const done = M.onCatch(ctx({ mutated: true }), seeded(3));
  assert.equal(done.completed, true);
  assert.equal(done.streak, 0);
  assert.equal(M.onCatch(ctx()).streak, 1);
  assert.equal(M.onCatch(ctx()).streak, 2);
});

test('finishing the last quest masters the rod and rolls one buff, once', () => {
  fresh();
  setEntry('reef', { status: 'active', times: 0, seed: 1, buff: null, quests: [{ type: 'mutated', n: 2, progress: 1 }] });
  const out = M.onCatch(ctx({ mutated: true }), seeded(7));
  assert.equal(out.completed, true);
  const e = M.entryOf('reef');
  assert.equal(e.status, 'mastered');
  assert.ok(MASTERY.buffKinds.includes(e.buff.kind));
  const before = JSON.stringify(e.buff);
  const again = M.onCatch(ctx({ mutated: true }), seeded(99));
  assert.equal(again.completed, false);
  assert.equal(JSON.stringify(M.entryOf('reef').buff), before, 'the buff never re-rolls on its own');
});

test('streak: counts up on a mastered rod, resets on an escape or a rod switch, best is kept', () => {
  fresh();
  setEntry('reef', { status: 'mastered', times: 1, seed: 1, quests: [], buff: { kind: 'luck', mul: 1.5 } });
  setEntry('rusty', { status: 'mastered', times: 1, seed: 1, quests: [], buff: { kind: 'luck', mul: 1.5 } });
  for (let i = 0; i < 5; i++) M.onCatch(ctx());
  assert.equal(store.get().mastery.streak.n, 5);
  M.onEscape();
  assert.equal(store.get().mastery.streak.n, 0);
  assert.equal(store.get().mastery.streak.best, 5);
  M.onCatch(ctx()); M.onCatch(ctx());
  M.onRodChange('rusty');
  assert.equal(store.get().mastery.streak.n, 0);
  M.onCatch(ctx({ rodId: 'rusty' }));
  assert.equal(store.get().mastery.streak.n, 1);
});

test('streak bonuses: luck and XP grow with the streak and stop at their caps; Flamy starts at 20', () => {
  assert.deepEqual(M.streakBonus(0), { luckMul: 1, xpMul: 1 });
  assert.deepEqual(M.streakBonus(100), { luckMul: 1.5, xpMul: 2 });
  assert.deepEqual(M.streakBonus(500), { luckMul: 1.5, xpMul: 2 });
  assert.equal(M.flamyBoost(19), 0);
  assert.equal(M.flamyBoost(20), 1, '1 in 60 at streak 20');
  assert.equal(M.flamyBoost(100), 4, '1 in 15 at streak 100');
  assert.equal(M.flamyBoost(900), 4);
  assert.ok(M.flamyBoost(60) > 1 && M.flamyBoost(60) < 4);
});

test('redo: wipes the buff and progress, bumps the count, and the new quests differ', () => {
  fresh();
  const old = M.pickQuests(rodById('reef'), 3);
  setEntry('reef', { status: 'mastered', times: 1, seed: 3, buff: { kind: 'luck', mul: 1.7 }, quests: old.map((q) => ({ ...q, progress: q.n })) });
  store.set({ mastery: { ...store.get().mastery, streak: { n: 12, rod: 'reef', best: 12 } } });
  const e = M.redo('reef', seeded(11));
  assert.equal(e.status, 'active');
  assert.equal(e.buff, null);
  assert.equal(e.times, 2);
  assert.ok(e.quests.every((q) => q.progress === 0));
  assert.ok(e.quests.every((q) => !old.some((o) => o.type === q.type)));
  assert.equal(store.get().mastery.streak.n, 0);
  assert.equal(M.masteredRod(rodById('reef'), M.entryOf('reef')), rodById('reef'), 'the rod is plain again');
});

test('odd entries in the save do not crash: a broken entry is rebuilt on the next catch', () => {
  fresh();
  setEntry('reef', {});
  assert.doesNotThrow(() => M.onCatch(ctx()));
  assert.ok(Array.isArray(M.entryOf('reef').quests) && M.entryOf('reef').quests.length >= 3);
  assert.equal(M.entryOf('nosuchrod'), null);
  assert.equal(M.redo('nosuchrod'), null);
});

// ---------------- Task 3: wiring into rolls, rod stats, XP and the reel ----------------
const A = await import('../../src/systems/actions.ts');
const { rollSize } = await import('../../src/systems/roll.ts');
const { rodContext } = await import('../../src/systems/rodEffects.ts');
const { makeReelParams } = await import('../../src/systems/reelSim.ts');
const { fishById } = await import('../../src/data/fish.ts');
const clear = { night: false, weather: 'clear', season: 'summer', event: null };
const masteredReef = (extra = {}) => ({ ...rodById('reef'), effects: { ...rodById('reef').effects, mastered: true, ...extra } });

test('size buff: a higher k pushes weights up and keeps them inside the fish range', () => {
  const f = fishById.cod;
  const mean = (k) => { const rng = seeded(5); let sum = 0; for (let i = 0; i < 4000; i++) { const r = rollSize(f, rng, k); assert.ok(r.kg >= f.kg[0] && r.kg <= f.kg[1]); sum += r.kg; } return sum / 4000; };
  assert.ok(mean(2) > mean(1) * 1.1, 'k=2 averages clearly heavier');
  assert.equal(rollSize(f, seeded(9)).kg, rollSize(f, seeded(9), 1).kg, 'k=1 changes nothing');
});

test('streak luck and Flamy only apply to a mastered rod, and only from the right streak', () => {
  const luckAt = (rod) => rodContext(rod, clear, 'shore').luck;
  assert.equal(luckAt(masteredReef({ streak: 100 })), Math.round(40 * 1.5));
  assert.equal(luckAt(masteredReef({ streak: 0 })), 40);
  assert.equal(luckAt({ ...rodById('reef'), effects: { streak: 100 } }), 40, 'a rod that is not mastered ignores the streak');
  assert.equal(rodContext(masteredReef({ streak: 100 }), clear, 'shore').boosts.flamy, 4);
  assert.equal(rodContext(masteredReef({ streak: 19 }), clear, 'shore').boosts.flamy, undefined);
  assert.equal(rodContext(masteredReef({ streak: 20 }), clear, 'shore').boosts.flamy, 1);
});

test('reel: haste is capped at 80, or 90 while a mastered rod is in hand', () => {
  const fill = (stats) => makeReelParams(fishById.cod, stats).fill;
  assert.equal(fill({ haste: 120 }), fill({ haste: 80 }), 'normal cap');
  assert.ok(fill({ haste: 90, hasteCap: 90 }) > fill({ haste: 90 }), 'the higher cap lets 90 haste count');
  assert.equal(fill({ haste: 120, hasteCap: 90 }), fill({ haste: 90, hasteCap: 90 }));
});

test('currentRod: the mastery buff and the streak reach the rod the game uses', () => {
  fresh();
  setEntry('reef', { status: 'mastered', times: 1, seed: 1, quests: [], buff: { kind: 'haste', points: 50 } });
  store.set({ mastery: { ...store.get().mastery, streak: { n: 7, rod: 'reef', best: 7 } } });
  const rod = A.currentRod();
  assert.equal(rod.haste, rodById('reef').haste + 50);
  assert.equal(rod.effects.mastered, true);
  assert.equal(rod.effects.streak, 7);
  store.set({ mastery: { ...store.get().mastery, streak: { n: 7, rod: 'rusty', best: 7 } } });
  assert.equal(A.currentRod().effects.streak, 0, 'a streak from another rod does not carry over');
});

test('recordCatch: a main catch moves quests and, on a mastered rod, the streak; a bonus fish does not', () => {
  fresh();
  A.recordCatch(fishById.cod, A.currentRod());
  assert.equal(store.get().mastery.streak.n, 0, 'no streak before mastery');
  setEntry('reef', { status: 'mastered', times: 1, seed: 1, quests: [], buff: { kind: 'luck', mul: 1.5 } });
  const reef = A.currentRod();
  A.recordCatch(fishById.cod, reef);
  A.recordCatch(fishById.cod, reef);
  assert.equal(store.get().mastery.streak.n, 2);
  A.recordCatch(fishById.cod, reef, { bonus: true });
  A.recordCatch(fishById.cod, reef, { duplicate: true });
  assert.equal(store.get().mastery.streak.n, 2, 'bonus fish and Double Trouble copies do not count');
  assert.equal(M.entryOf('reef').status, 'mastered');
});

test('recordCatch: XP grows with the streak of a mastered rod', () => {
  const realRandom = Math.random;
  Math.random = () => 0.999; // no mutations, a fixed XP roll
  try {
    const xpAt = (streak) => {
      fresh();
      store.set({ level: 100, xp: 0 });
      setEntry('reef', { status: 'mastered', times: 1, seed: 1, quests: [], buff: { kind: 'luck', mul: 1.3 } });
      store.set({ mastery: { ...store.get().mastery, streak: { n: streak, rod: 'reef', best: streak } } });
      A.recordCatch(fishById.trout, A.currentRod()); // first catch of a species pays extra, so do it twice and read the second
      store.set({ mastery: { ...store.get().mastery, streak: { n: streak, rod: 'reef', best: streak } } });
      return A.recordCatch(fishById.trout, A.currentRod()).xpGain;
    };
    const ratio = xpAt(100) / xpAt(0);
    assert.ok(Math.abs(ratio - 2) < 0.02, `streak 100 doubles XP (got x${ratio.toFixed(3)})`);
  } finally { Math.random = realRandom; }
});

test('switching rods in the game resets the streak', () => {
  fresh();
  store.set({ mastery: { ...store.get().mastery, streak: { n: 9, rod: 'reef', best: 9 } } });
  assert.equal(A.equipRod('rusty'), true);
  assert.equal(store.get().mastery.streak.n, 0);
});

// ---------------- Task 4: the Null Rod swap ----------------
const { makeReelState, makeReelParams: reelParams, swapReel } = await import('../../src/systems/reelSim.ts');
const swapCtx = { luck: 100, location: 'shore', zone: 'near', conditions: { night: false, weather: 'clear', season: 'summer', event: null }, revealHidden: false, rareBoost: 1, exoticBoost: 1 };

test('swap: the new fish is never a lower tier and never the same fish', () => {
  const rng = seeded(21);
  for (let i = 0; i < 200; i++) {
    const nf = M.swapFish(fishById.salmon, swapCtx, rng); // Rare
    assert.ok(nf, 'there is always something at this tier or better here');
    assert.ok(nf.tier >= fishById.salmon.tier);
    assert.notEqual(nf.id, 'salmon');
  }
});

test('swap: secret fish refuse it', () => {
  assert.equal(M.swapFish(fishById.sashaturtle, swapCtx, seeded(1)), null);
});

test('swap: progress drops to at most 30%, a short calm starts, and the new fish sets the rules', () => {
  const p = reelParams(fishById.cod, { control: 10 });
  const s = makeReelState(p);
  s.progress = 0.9; s.bar = 0.62; s.barV = 0.2; s.time = 4;
  const out = swapReel(s, { control: 10 }, fishById.zeusfish);
  assert.equal(out.p.tier, fishById.zeusfish.tier);
  assert.equal(out.s.progress, 0.3);
  assert.equal(out.s.grace, 0.7);
  assert.equal(out.s.bar, 0.62, 'the bar does not jump');
  assert.equal(out.s.time, 4, 'time keeps running, so a Gust cannot be restarted by swapping');
  const low = makeReelState(p); low.progress = 0.1;
  assert.equal(swapReel(low, {}, fishById.zeusfish).s.progress, 0.1, 'a swap never adds progress');
});

// ---------------- Task 5: words and the golden skin ----------------
const { buffText } = await import('../../src/data/mastery.ts');

test('buff text reads plainly for every kind', () => {
  assert.equal(buffText({ kind: 'luck', mul: 1.62 }), 'Luck +62%');
  assert.equal(buffText({ kind: 'haste', points: 55 }), 'Haste +55');
  assert.equal(buffText({ kind: 'mutation', mutation: 'golden', boost: 5 }), 'Golden mutation 5x more likely');
  assert.equal(buffText({ kind: 'passives', passives: ['fastBites', 'grip'] }), 'Quick bite and Grip');
  assert.equal(buffText({ kind: 'size', k: 1.6 }), 'Bigger fish');
  assert.match(buffText({ kind: 'null' }), /^Null Rod: \+90% luck, \+120 haste/);
});

test('golden skin: gold-leaning colours, sparkles, and it only shows on a mastered rod unless the player picked a skin', () => {
  const skin = M.goldenSkinFor(rodById('reef'));
  const toward = (a, b) => Math.abs(((a >> 16) & 255) - 0xc9) + Math.abs(((a >> 8) & 255) - 0xa2) + Math.abs((a & 255) - 0x3a) < Math.abs(((b >> 16) & 255) - 0xc9) + Math.abs(((b >> 8) & 255) - 0xa2) + Math.abs((b & 255) - 0x3a);
  assert.ok(toward(skin.shaft, rodById('reef').look.shaft), 'the shaft is closer to gold than the plain rod');
  assert.ok(skin.particles.length >= 2);
  fresh();
  assert.equal(A.activeSkin(), null, 'plain rod, no skin');
  setEntry('reef', { status: 'mastered', times: 1, seed: 1, quests: [], buff: { kind: 'luck', mul: 1.5 } });
  assert.equal(A.activeSkin().id, 'golden');
  store.set({ skins: ['frost'], skin: 'frost' });
  assert.equal(A.activeSkin().id, 'frost', 'a skin the player chose wins');
});
