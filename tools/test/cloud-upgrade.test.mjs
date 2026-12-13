// node --test tools/test/cloud-upgrade.test.mjs
// A linked device that updates the game must not look as if it had been played, or two devices are asked to choose
// between identical games.
import test from 'node:test';
import assert from 'node:assert/strict';

const storage = new Map();
globalThis.localStorage = { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)), removeItem: (k) => storage.delete(k) };

const SAVE = 'shakyfish.save.v1';
const SYNC = 'shakyfish.sync';
const { signText } = await import('../../src/systems/integrity.js');
// The fingerprint exactly as the version 8 game took it.
const v8Mark = ({ xmas, hints, friendship, flags, ...progress }) => signText(JSON.stringify(progress));
const v8 = { version: 8, money: 500, xp: 10, level: 2, ownedRods: ['rusty'], rod: 'rusty', friendship: null };
const v8Text = JSON.stringify(v8);
storage.set(SAVE, v8Text);
storage.set(`${SAVE}:sig`, signText(v8Text));
storage.set(SYNC, JSON.stringify({ rev: 3, mark: v8Mark(v8) }));

const { store } = await import('../../src/systems/store.js');
const cloud = await import('../../src/online/cloud.js');

const record = () => JSON.parse(storage.get(SYNC));

test('a device that had nothing new when it updated still has nothing new', () => {
  cloud.rebase();
  assert.equal(cloud.hasChanges(), false);
  assert.equal(record().mark, cloud.markOfSave(v8Text), 'matches what another updated device would upload');
  assert.equal(record().rev, 3);
});

test('a device with progress it never uploaded still counts as played', () => {
  storage.set(SYNC, JSON.stringify({ rev: 3, mark: v8Mark({ ...v8, money: 100 }) }));
  cloud.rebase();
  assert.equal(cloud.hasChanges(), true);
});

test('a calendar door opening by itself is not playing; progress on it is', () => {
  const door = (main, caught) => ({ main, alt: 0, spare: 0, seen: [], base: { caught, level: 2 } });
  const saveWith = (advent) => JSON.stringify({ ...store.get(), advent });
  const none = cloud.markOfSave(saveWith({}));
  const opened = { run1: { doors: { 1: door(0, 4) }, claimed: {}, pending: [] } };
  assert.equal(cloud.markOfSave(saveWith(opened)), none);
  assert.notEqual(cloud.markOfSave(saveWith({ run1: { ...opened.run1, doors: { 1: door(1, 4) } } })), none);
  assert.notEqual(cloud.markOfSave(saveWith({ run1: { ...opened.run1, claimed: { 1: true } } })), none);
});
