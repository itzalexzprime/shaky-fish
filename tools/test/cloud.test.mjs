// node --test tools/test/cloud.test.mjs
// The shared account's save on the server: who wins when two devices upload (on a real in-memory SQLite).
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { CLOUD } from '../../shared/link.js';
import { initCloud, openCloud, pushCloud, pullCloud } from '../../server/src/cloud-store.js';

const fakeSql = () => {
  const db = new DatabaseSync(':memory:');
  return { exec(q, ...args) { const st = db.prepare(q); const rows = /^\s*select/i.test(q) ? st.all(...args) : (st.run(...args), []); return { toArray: () => rows }; } };
};
const fresh = () => { const sql = fakeSql(); initCloud(sql); return sql; };
const copy = (save, version = 9) => ({ save, sig: `sig-${save}`, version });
const later = (n) => 1_000_000 + n * CLOUD.minPushMs;

test('an account that was never linked accepts nothing', () => {
  const sql = fresh();
  assert.equal(pushCloud(sql, 'ME', { ...copy('A'), baseRev: 1 }, later(0)).error, 'not_linked');
  assert.equal(pullCloud(sql, 'ME', 0).error, 'not_linked');
});

test('linking stores the save; a device that is up to date downloads nothing', () => {
  const sql = fresh();
  const { rev } = openCloud(sql, 'ME', copy('A'), null, later(0));
  assert.deepEqual(pullCloud(sql, 'ME', 0), { rev, save: 'A', sig: 'sig-A' });
  assert.deepEqual(pullCloud(sql, 'ME', rev), { rev });
});

test('an upload based on the newest copy wins; one based on an old copy is refused', () => {
  const sql = fresh();
  const { rev } = openCloud(sql, 'ME', copy('start'), null, later(0));
  const phone = pushCloud(sql, 'ME', { ...copy('phone'), baseRev: rev }, later(1));
  assert.equal(phone.rev, rev + 1);
  const pc = pushCloud(sql, 'ME', { ...copy('pc'), baseRev: rev }, later(2));
  assert.deepEqual([pc.error, pc.rev], ['conflict', rev + 1]);
  assert.equal(pullCloud(sql, 'ME', 0).save, 'phone');
});

test('a second link from a connected device keeps the stored save; a newly linking one replaces it', () => {
  const sql = fresh();
  const { rev } = openCloud(sql, 'ME', copy('A'), null, later(0));
  assert.equal(openCloud(sql, 'ME', copy('stale'), rev, later(1)).rev, rev);
  assert.equal(pullCloud(sql, 'ME', 0).save, 'A');
  assert.equal(openCloud(sql, 'ME', copy('B'), null, later(2)).rev, rev + 1);
  assert.equal(pullCloud(sql, 'ME', 0).save, 'B');
});

test('uploads are limited in rate, and an older game cannot overwrite a newer one', () => {
  const sql = fresh();
  const { rev } = openCloud(sql, 'ME', copy('new', 10), null, later(0));
  assert.equal(pushCloud(sql, 'ME', { ...copy('x', 10), baseRev: rev }, later(0) + 1).error, 'slow_down');
  assert.equal(pushCloud(sql, 'ME', { ...copy('x', 9), baseRev: rev }, later(1)).error, 'old_game');
});
