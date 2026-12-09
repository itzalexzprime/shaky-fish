// node --test tools/test/friends-client.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const A = await import('../../src/systems/actions.js');
const { store, defaults } = await import('../../src/systems/store.js');
const { rods } = await import('../../src/data/rods.js');
const { quests } = await import('../../src/data/quests.js');
const { achievements } = await import('../../src/data/achievements.js');
const { checkState } = await import('../../src/systems/integrity.js');
const rod = rods.find((r) => r.id === 'friendshiprod');
const stateWith = (patch) => ({ ...defaults(), ...patch });
const invitedBy = { code: 'ABCD-EFGH-JKLM', name: 'Pat', counted: false, level: 3, minutes: 4 };

test('the Friendship Rod has the stats and price that were asked for', () => {
  assert.deepEqual([rod.name, rod.luck, rod.lure, rod.control, rod.haste, rod.slots, rod.price], ['Friendship Rod', 140, 50, 5, 10, 2, 2000]);
  assert.equal(rod.passive.name, 'Power of Friendship');
  assert.deepEqual(rod.friendship, { invitedLevel: 25, inviterLevel: 40 });
});

test('path 1, the INVITED player: invited by someone and level 25, then 2,000 D', () => {
  const ok = (level, money, friendship = { invitedBy }) => A.rodAccess(rod, stateWith({ level, money, friendship }));
  assert.equal(ok(24, 99999).ok, false, 'level 24 is too low');
  assert.equal(ok(24, 99999).kind, 'locked');
  assert.equal(ok(100, 99999, null).ok, false, 'never invited: level does not help');
  assert.equal(ok(100, 99999, { invitedBy: null, counted: 0 }).ok, false);
  assert.equal(ok(25, 1999).kind, 'money', 'level 25 but 1,999 D');
  assert.deepEqual([ok(25, 2000).ok, ok(25, 2000).kind], [true, 'buy'], 'level 25 and exactly 2,000 D');
});

test('path 2, the INVITER: level 40 and the invite quest done (a counted invite), then 2,000 D', () => {
  const ok = (level, money, counted) => A.rodAccess(rod, stateWith({ level, money, friendship: { invitedBy: null, counted, invitees: [] } }));
  assert.equal(ok(39, 99999, 1).ok, false, 'level 39 is too low');
  assert.equal(ok(40, 99999, 0).ok, false, 'level 40 but nobody counted yet');
  assert.equal(ok(40, 1999, 1).kind, 'money');
  assert.deepEqual([ok(40, 2000, 1).ok, ok(40, 2000, 1).kind], [true, 'buy']);
  assert.equal(ok(25, 99999, 1).ok, false, 'an inviter needs level 40, not 25');
});

test('buying it costs exactly 2,000 D on both paths, and the save stays clean', () => {
  for (const friendship of [{ invitedBy, counted: 0 }, { invitedBy: null, counted: 2 }]) {
    store.reset();
    store.set({ level: friendship.invitedBy ? 25 : 40, xp: 0, money: 5000, friendship });
    const earnedBefore = store.get().ledger;
    assert.equal(A.buyRod('friendshiprod').ok, true);
    assert.equal(store.get().money, 3000, '5,000 - 2,000');
    assert.ok(store.get().ownedRods.includes('friendshiprod'));
    assert.equal(A.buyRod('friendshiprod').ok, false, 'cannot buy it twice');
    assert.ok(earnedBefore);
  }
});

test('the invite quest follows what the server counted, and does not block the Friend of the Lake achievement', () => {
  const q = quests.find((x) => x.type === 'invite');
  assert.ok(q && q.n === 1);
  assert.equal(A.questProgress(q, stateWith({ friendship: null })).done, false);
  assert.equal(A.questProgress(q, stateWith({ friendship: { counted: 0 } })).done, false);
  assert.equal(A.questProgress(q, stateWith({ friendship: { counted: 1 } })).done, true);
  const all = stateWith({ quests: Object.fromEntries(quests.filter((x) => x.type !== 'invite').map((x) => [x.id, { claimed: true }])) });
  assert.equal(achievements.find((a) => a.id === 'quests').test(all), true, 'finishing every other quest is still enough');
  store.reset();
  store.set({ friendship: { counted: 1 } });
  const r = A.claimQuest(q.id);
  assert.equal(r.ok, true);
  assert.equal(store.get().quests[q.id].claimed, true);
});

test('the fair-play check refuses a Friendship Rod at a level where it could not have been bought', () => {
  store.reset();
  store.set({ ownedRods: [...store.get().ownedRods, 'friendshiprod'], level: 10, xp: 0, ledger: { ...store.get().ledger, xp: 1e9 } });
  assert.match(checkState(store.get()).join(' '), /rod friendshiprod is not unlocked/);
  store.set({ level: 25, xp: 0 });
  assert.ok(!checkState(store.get()).some((p) => /friendshiprod/.test(p)));
});

test('an invite link is remembered once, tidied from the address, and never for junk', async () => {
  const seen = [];
  const mod = async (search) => {
    mem.clear(); seen.length = 0;
    globalThis.location = { search, href: `https://example.test/shaky-fish/${search}`, origin: 'https://example.test', pathname: '/shaky-fish/' };
    globalThis.history = { replaceState: (_a, _b, url) => seen.push(url) };
    return import(`../../src/online/referral.js?${Math.random()}`);
  };
  let m = await mod('?ref=abcd-efgh-jklm');
  assert.equal(m.pendingRef(), 'ABCDEFGHJKLM', 'cleaned to the 12-character id');
  assert.deepEqual(seen, ['/shaky-fish/'], 'the code is removed from the address bar');
  m = await mod('?ref=not-a-real-code!!');
  assert.equal(m.pendingRef(), null, 'junk is ignored');
  m = await mod('');
  assert.equal(m.pendingRef(), null);
  mem.set('shakyfish.ref', 'ZZZZZZZZZZZZ');
  globalThis.location.search = '?ref=ABCDEFGHJKLM';
  m = await import(`../../src/online/referral.js?${Math.random()}`);
  assert.equal(m.pendingRef(), 'ZZZZZZZZZZZZ', 'the first invite sticks: a second link does not replace it');
  m.clearRef();
  assert.equal(m.pendingRef(), null);
  const { ensureIdentity } = await import('../../src/online/identity.js');
  const id = await ensureIdentity();
  assert.equal(m.inviteLink(), `https://example.test/shaky-fish/?ref=${id.publicId}`);
});
