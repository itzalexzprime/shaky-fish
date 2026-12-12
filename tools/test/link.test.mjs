// node --test tools/test/link.test.mjs
// One-minute transfer links: the code format and the server's record of each link (on a real in-memory SQLite).
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { LINK, newLinkCode, parseLink, formatLinkCode } from '../../shared/link.js';
import { initLinks, createLink, claimLink, finishLink, linkStatus, cancelLink } from '../../server/src/link-store.js';

// The same shape as a Durable Object's storage.sql
const fakeSql = () => {
  const db = new DatabaseSync(':memory:');
  return { exec(q, ...args) { const st = db.prepare(q); const rows = /^\s*select/i.test(q) ? st.all(...args) : (st.run(...args), []); return { toArray: () => rows }; } };
};
const fresh = () => { const sql = fakeSql(); initLinks(sql); return sql; };
const T = 1_000_000;

test('codes parse from a full link, a typed code, or not at all', () => {
  const code = newLinkCode();
  assert.equal(code.length, LINK.codeLength);
  assert.equal(parseLink(`https://example.test/game/?link=${code}`), code);
  assert.equal(parseLink(` ${formatLinkCode(code).toLowerCase()} `), code);
  assert.equal(parseLink('https://example.test/?ref=ABCD'), null);
  assert.equal(parseLink('hello'), null);
});

test('a link hands the account over once', () => {
  const sql = fresh();
  const { code } = createLink(sql, 'ME', 'DATA', T);
  assert.equal(linkStatus(sql, code, 'ME', T), 'waiting');
  assert.equal(claimLink(sql, code, T + 1000).data, 'DATA');
  assert.equal(claimLink(sql, code, T + 1001).error, 'no_such_link');
  assert.equal(linkStatus(sql, code, 'ME', T + 1002), 'claimed');
  assert.equal(finishLink(sql, code, T + 1003).ok, true);
  assert.equal(finishLink(sql, code, T + 1004).ok, true, 'a repeated "it arrived" is harmless');
  assert.equal(linkStatus(sql, code, 'ME', T + 2 * LINK.ttlMs), 'done');
});

test('a link stops working after a minute', () => {
  const sql = fresh();
  const { code } = createLink(sql, 'ME', 'DATA', T);
  assert.equal(claimLink(sql, code, T + LINK.ttlMs + 1).error, 'no_such_link');
  assert.equal(linkStatus(sql, code, 'ME', T + LINK.ttlMs + 1), 'gone');
});

test('a new link replaces the old one; other players are unaffected', () => {
  const sql = fresh();
  const a = createLink(sql, 'ME', 'ONE', T).code;
  const other = createLink(sql, 'YOU', 'HIS', T).code;
  const b = createLink(sql, 'ME', 'TWO', T + 10).code;
  assert.equal(claimLink(sql, a, T + 20).error, 'no_such_link');
  assert.equal(claimLink(sql, b, T + 20).data, 'TWO');
  assert.equal(claimLink(sql, other, T + 20).data, 'HIS');
});

test('only the owner can see or cancel a link', () => {
  const sql = fresh();
  const { code } = createLink(sql, 'ME', 'DATA', T);
  assert.equal(linkStatus(sql, code, 'YOU', T), 'gone');
  cancelLink(sql, code, 'YOU', T);
  assert.equal(linkStatus(sql, code, 'ME', T), 'waiting');
  assert.equal(cancelLink(sql, code, 'ME', T), 'gone');
  assert.equal(claimLink(sql, code, T).error, 'no_such_link');
});

test('a link being used cannot be cancelled away', () => {
  const sql = fresh();
  const { code } = createLink(sql, 'ME', 'DATA', T);
  claimLink(sql, code, T);
  assert.equal(cancelLink(sql, code, 'ME', T), 'claimed');
  assert.equal(createLink(sql, 'ME', 'AGAIN', T).error, 'arriving');
  finishLink(sql, code, T);
  assert.equal(cancelLink(sql, code, 'ME', T), 'done');
  assert.ok(createLink(sql, 'ME', 'BACK', T + 1).code, 'another device can be connected');
});

test('a link that was never confirmed expires', () => {
  const sql = fresh();
  const { code } = createLink(sql, 'ME', 'DATA', T);
  claimLink(sql, code, T);
  assert.equal(linkStatus(sql, code, 'ME', T + LINK.ttlMs + 1), 'gone');
  assert.equal(finishLink(sql, code, T + LINK.ttlMs + 1).error, 'no_such_link');
});
