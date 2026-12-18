// node --test tools/test/integrity.test.mjs
// Edit a save by hand and it must be flagged; normal play must never be flagged.
import test from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };

const A = await import('../../src/systems/actions.js');
const R = await import('../../src/systems/roll.js');
const { conditions } = await import('../../src/systems/world.js');
const { rodContext } = await import('../../src/systems/rodEffects.js');
const { quests } = await import('../../src/data/quests.js');
const { rods } = await import('../../src/data/rods.js');
const { checkState, signText } = await import('../../src/systems/integrity.js');
const { store, SAVE_VERSION } = await import('../../src/systems/store.js');
let n = 0;
// loads a fresh copy of the store module from whatever is in localStorage right now (like a page reload)
const reload = async () => (await import(`../../src/systems/store.js?load=${++n}`)).store;
const KEY = 'shakyfish.save.v1';

function play(catches, seedRng = Math.random) {
  for (let i = 0; i < catches; i++) {
    const s = store.get(), rod = A.currentRod(), c = conditions(), ctx = rodContext(rod, c, s.location);
    const f = R.pickFish({ luck: ctx.luck, location: s.location, zone: s.zone, conditions: c, rareBoost: ctx.rareBoost, exoticBoost: ctx.exoticBoost }, seedRng);
    A.recordCatch(f, rod);
    if (i % 3 === 0) A.sellAll();
    for (const q of quests) A.claimQuest(q.id);
    const cand = rods.filter((r) => !r.unlock && !r.requires && r.price > 0 && A.rodAccess(r, store.get()).ok && r.luck > A.currentRod().luck).sort((a, b) => b.luck - a.luck)[0];
    if (cand) A.buyRod(cand.id);
    if (store.get().bag.length > 12) A.sellAll();
  }
  store.flush();
}

test('normal play is never flagged, across several thousand catches and purchases', async () => {
  store.reset();
  for (let round = 0; round < 8; round++) {
    play(400);
    assert.deepEqual(checkState(store.get()), [], `round ${round}: ${checkState(store.get()).join('; ')}`);
    assert.equal(store.audit().modified, false);
  }
  assert.ok(store.get().level > 40, 'the playthrough actually progressed');
  const back = await reload();
  assert.equal(back.get().flags.modified, false, 'a normal reload is not flagged');
  assert.equal(back.get().level, store.get().level);
});

test('editing the save file by hand flags it, keeps it, and turns online off', async () => {
  store.reset(); play(60); store.flush();
  const saved = JSON.parse(mem.get(KEY));
  const edited = { ...saved, money: saved.money + 9999999 };
  mem.set(KEY, JSON.stringify(edited)); // the signature no longer matches
  const s = await reload();
  assert.equal(s.get().flags.modified, true);
  assert.match(s.get().flags.reasons[0], /changed outside the game/);
  assert.equal(s.get().money, edited.money, 'the save is kept, not deleted');
  assert.equal(s.isModified(), true);
});

test('a forger who re-signs the file is still caught by the number checks', async () => {
  const forge = async (mutate, expect) => {
    store.reset(); play(80); store.flush();
    const saved = JSON.parse(mem.get(KEY));
    const text = JSON.stringify(mutate(saved));
    mem.set(KEY, text); mem.set(`${KEY}:sig`, signText(text));
    const s = await reload();
    assert.equal(s.get().flags.modified, true, `not flagged: ${expect}`);
    assert.match(s.get().flags.reasons.join(' | '), expect);
  };
  await forge((x) => ({ ...x, money: x.ledger.earned + 5000000 }), /more money than was ever earned/);
  await forge((x) => ({ ...x, level: 900, xp: 0 }), /level is higher than the XP earned/);
  await forge((x) => ({ ...x, level: 5, xp: 99999999 }), /XP does not match/);
  await forge((x) => ({ ...x, level: 1, xp: 0, ownedRods: [...x.ownedRods, 'mrfish'] }), /rod mrfish is not unlocked/);
  await forge((x) => ({ ...x, bag: [...x.bag, { uid: 99999, fishId: 'cod', kg: 5, size: null, mutations: ['golden', 'greedy', 'shaky', 'electric'], price: 1e9 }], nextUid: 100000 }), /impossible mutations|wrong price/);
  await forge((x) => ({ ...x, bag: [...x.bag, { uid: 99999, fishId: 'cod', kg: 9000, size: null, mutations: [], price: 20 }], nextUid: 100000 }), /impossible weight/);
  await forge((x) => ({ ...x, bag: [...x.bag, { uid: 99999, fishId: 'cod', kg: 5, size: null, mutations: [], price: 99999999 }], nextUid: 100000 }), /wrong price/);
  await forge((x) => ({ ...x, book: { ...x.book, cod: { caught: 99999, bestKg: 5, mutations: [] } } }), /more fish in the book than were caught/);
});

test('the last good save can be restored and clears the flag', async () => {
  store.reset(); play(120); store.flush();
  // the backup is written every couple of minutes, so make sure one exists for this test
  const text = mem.get(KEY); mem.set(`${KEY}:backup`, JSON.stringify({ at: Date.now() - 60000, text, sig: signText(text) }));
  const goodLevel = JSON.parse(text).level;
  const edited = { ...JSON.parse(text), money: 123456789012 };
  mem.set(KEY, JSON.stringify(edited));
  const s = await reload();
  assert.equal(s.isModified(), true);
  assert.ok(s.backupInfo(), 'a backup is on offer');
  assert.equal(s.restoreBackup(), true);
  assert.equal(s.isModified(), false);
  assert.equal(s.get().level, goodLevel);
  assert.ok(s.get().money < 1e11);
  const again = await reload();
  assert.equal(again.isModified(), false, 'the restored save stays clean after a reload');
});

test('a tampered backup is refused', async () => {
  store.reset(); play(30); store.flush();
  const text = mem.get(KEY);
  mem.set(`${KEY}:backup`, JSON.stringify({ at: Date.now(), text: text.replace('"money":', '"money":9'), sig: signText(text) }));
  const s = await reload();
  assert.equal(s.backupInfo(), null);
});

test('an old unsigned v6 save is trusted once and gets sealed, never flagged', async () => {
  mem.clear();
  const v6 = { version: 6, money: 5000000, xp: 100, level: 22, ownedRods: ['rusty', 'bamboo', 'coral', 'reef', 'stormcaller', 'zeusrod'], rod: 'reef', bag: [{ uid: 3, fishId: 'cod', kg: 2, size: null, mutations: [], price: 999 }],
    book: { cod: { caught: 40, bestKg: 5, mutations: [] }, ghostfish: { caught: 3 } }, stats: { caught: 12 }, nextUid: 30, quests: {}, achievements: {}, relics: {} };
  mem.set(KEY, JSON.stringify(v6));
  const s = await reload();
  assert.equal(s.isModified(), false);
  assert.equal(s.get().level, 22);
  assert.equal(s.get().money, 5000000);
  assert.deepEqual(s.get().ownedRods, v6.ownedRods);
  assert.ok(mem.get(`${KEY}:before-v${SAVE_VERSION}`), 'the original file is kept next to the upgraded one');
  s.flush();
  assert.equal((await reload()).isModified(), false, 'sealed, so the next load verifies');
});

test('gifts marked legit pass the checks', async () => {
  store.reset(); play(40);
  const s = store.get();
  const uid = s.nextUid;
  store.set({ ownedRods: [...s.ownedRods, 'mrfish'], bag: [...s.bag, { uid, fishId: 'cod', kg: 5, size: null, mutations: ['golden', 'greedy', 'shaky', 'electric'], price: 123 }], nextUid: uid + 1,
    legit: { ...s.legit, rods: [...s.legit.rods, 'mrfish'], uids: [...s.legit.uids, uid] } });
  assert.deepEqual(checkState(store.get()), []);
});
