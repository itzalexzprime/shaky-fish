// The server's record of each link that connects a device. `sql` is a Durable Object's storage.sql, so every function runs without
// interruption. A link goes: waiting -> claimed (the other device has the data) -> done (it saved it).
// The data is only held while the link is alive.
import { LINK, newLinkCode } from '../../shared/link.ts';

type LinkRow = { code: string; owner: string; data: string | null; state: string; expires: number };

export function initLinks(sql: SqlStorage) {
  sql.exec('CREATE TABLE IF NOT EXISTS links (code TEXT PRIMARY KEY, owner TEXT NOT NULL, data TEXT, state TEXT NOT NULL, expires INTEGER NOT NULL)');
  sql.exec('CREATE INDEX IF NOT EXISTS links_owner ON links (owner)');
}

const sweep = (sql: SqlStorage, now: number) => { sql.exec('DELETE FROM links WHERE expires < ?', now); };
const find = (sql: SqlStorage, code: string, now: number) => { sweep(sql, now); return sql.exec<LinkRow>('SELECT * FROM links WHERE code = ?', code).toArray()[0] ?? null; };

export function createLink(sql: SqlStorage, owner: string, data: string, now = Date.now()) {
  sweep(sql, now);
  if (sql.exec("SELECT code FROM links WHERE owner = ? AND state = 'claimed'", owner).toArray().length) return { error: 'arriving' };
  sql.exec("DELETE FROM links WHERE owner = ? AND state = 'waiting'", owner);
  const code = newLinkCode();
  sql.exec("INSERT INTO links (code, owner, data, state, expires) VALUES (?, ?, ?, 'waiting', ?)", code, owner, data, now + LINK.ttlMs);
  return { code, expiresInMs: LINK.ttlMs };
}

export function claimLink(sql: SqlStorage, code: string, now = Date.now()) {
  const row = find(sql, code, now);
  if (row?.state !== 'waiting') return { error: 'no_such_link' };
  sql.exec("UPDATE links SET state = 'claimed', expires = ? WHERE code = ?", now + LINK.ttlMs, code);
  return { data: row.data };
}

export function finishLink(sql: SqlStorage, code: string, now = Date.now()) {
  const row = find(sql, code, now);
  if (row?.state === 'done') return { ok: true };
  if (row?.state !== 'claimed') return { error: 'no_such_link' };
  sql.exec("UPDATE links SET state = 'done', data = NULL, expires = ? WHERE code = ?", now + LINK.keepDoneMs, code);
  return { ok: true };
}

export function linkStatus(sql: SqlStorage, code: string, owner: string, now = Date.now()) {
  const row = find(sql, code, now);
  return row && row.owner === owner ? row.state : 'gone';
}

// Returns what the link is now: 'gone' means cancelled (or never there), anything else could not be cancelled.
export function cancelLink(sql: SqlStorage, code: string, owner: string, now = Date.now()) {
  sql.exec("DELETE FROM links WHERE code = ? AND owner = ? AND state = 'waiting'", code, owner);
  return linkStatus(sql, code, owner, now);
}
