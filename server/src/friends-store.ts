import { formatCode } from '../../shared/names.ts';
import { FRIENDS, DAY_MS } from '../../shared/friends.ts';

// The friend lists. A row (a, b) means "a added b". Both rows = friends; only (a, b) = b sees a friend request from a.
const fail = (error: string) => ({ error });
type PlayerRow = { id: string; name: string; flagged: number; link_code: string | null };
type FriendRow = { id: string; name: string; level: number; mutual: number };

export function initFriends(sql: SqlStorage) {
  sql.exec('CREATE TABLE IF NOT EXISTS friends (a TEXT NOT NULL, b TEXT NOT NULL, ts INTEGER NOT NULL, hidden INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (a, b))');
  sql.exec('CREATE INDEX IF NOT EXISTS friends_b ON friends (b)');
}

const has = (sql: SqlStorage, a: string, b: string) => sql.exec('SELECT 1 FROM friends WHERE a = ? AND b = ?', a, b).toArray().length > 0;
const count = (sql: SqlStorage, a: string) => sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM friends WHERE a = ?', a).one().n;
const put = (sql: SqlStorage, a: string, b: string, now: number) => sql.exec('INSERT INTO friends (a, b, ts) VALUES (?, ?, ?) ON CONFLICT (a, b) DO UPDATE SET hidden = 0', a, b, now);
const playerRow = (sql: SqlStorage, id: string) => sql.exec<PlayerRow>('SELECT id, name, flagged, link_code FROM players WHERE id = ?', id).toArray()[0];

export const friendCount = (sql: SqlStorage, a: string) => sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM friends f WHERE f.a = ? AND EXISTS (SELECT 1 FROM friends r WHERE r.a = f.b AND r.b = f.a)', a).one().n;
export const areFriends = (sql: SqlStorage, a: string, b: string) => has(sql, a, b) && has(sql, b, a);

// The secret half of my friend link. Without it, knowing someone's public code only lets you ask.
function linkCode(sql: SqlStorage, id: string) {
  const had = playerRow(sql, id).link_code;
  if (had) return had;
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  const code = [...bytes].map((b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b & 31]).join('');
  sql.exec('UPDATE players SET link_code = ? WHERE id = ?', code, id);
  return code;
}

const REQUESTS = `FROM friends f JOIN players p ON p.id = f.a WHERE f.b = ? AND f.hidden = 0 AND p.flagged = 0
  AND NOT EXISTS (SELECT 1 FROM friends r WHERE r.a = f.b AND r.b = f.a)`;
export const requestCount = (sql: SqlStorage, id: string) => sql.exec<{ n: number }>(`SELECT COUNT(*) AS n ${REQUESTS}`, id).one().n;

export function listFriends(sql: SqlStorage, id: string) {
  if (!playerRow(sql, id)) return fail('not_registered');
  const friends = sql.exec<FriendRow>(`SELECT p.id, p.name, p.level_seen AS level, EXISTS (SELECT 1 FROM friends r WHERE r.a = f.b AND r.b = f.a) AS mutual
    FROM friends f JOIN players p ON p.id = f.b WHERE f.a = ? ORDER BY p.name_lc`, id).toArray()
    .map((r) => ({ id: r.id, name: r.name, level: r.level, mutual: !!r.mutual }));
  const requests = sql.exec(`SELECT p.id, p.name, p.level_seen AS level ${REQUESTS} ORDER BY f.ts DESC LIMIT ${FRIENDS.waitingMax}`, id).toArray();
  return { friends, requests, linkCode: linkCode(sql, id) };
}

// link: the secret code from their link, if I opened it. It proves they invited me, so both sides are added at once.
export function addFriend(sql: SqlStorage, me: string, other: string, link: string | null, now = Date.now()) {
  if (me === other) return fail('self');
  const them = playerRow(sql, other), mine = playerRow(sql, me);
  if (!mine) return fail('not_registered');
  if (!them || them.flagged) return fail('no_such_player');
  if (mine.flagged) return fail('flagged');
  const invited = !!link && !!them.link_code && link === them.link_code; // a guessed code is worth nothing
  if (!has(sql, me, other)) {
    if (count(sql, me) >= FRIENDS.max) return fail('list_full');
    const answering = has(sql, other, me);
    if (!answering && !invited) {
      if (sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM friends WHERE a = ? AND ts > ?', me, now - DAY_MS).one().n >= FRIENDS.requestsPerDay) return fail('too_many_requests');
      if (requestCount(sql, other) >= FRIENDS.waitingMax) return fail('their_list_full');
    }
  }
  if (invited && !has(sql, other, me) && count(sql, other) >= FRIENDS.max) return fail('their_list_full');
  put(sql, me, other, now);
  if (invited) put(sql, other, me, now);
  return { ok: true, id: other, name: them.name, code: formatCode(other), mutual: has(sql, other, me) };
}

// Removing takes both rows away, so it does not turn into a request from them.
export function removeFriend(sql: SqlStorage, me: string, other: string) {
  sql.exec('DELETE FROM friends WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)', me, other, other, me);
  sql.exec('UPDATE players SET link_code = NULL WHERE id = ?', me); // they may still have my old link: from now on it only asks
  return { ok: true };
}

// Not now: the request is hidden from me. They still see me in their list as waiting.
export function hideRequest(sql: SqlStorage, me: string, other: string) {
  sql.exec('UPDATE friends SET hidden = 1 WHERE a = ? AND b = ?', other, me);
  return { ok: true };
}

// The lists used to live only in each player's save. They are copied over once.
export function importFriends(sql: SqlStorage, me: string, ids: string[], now = Date.now()) {
  if (!playerRow(sql, me)) return fail('not_registered');
  if (sql.exec<{ done: number }>('SELECT friends_moved AS done FROM players WHERE id = ?', me).one().done) return { ok: true, added: 0 };
  sql.exec('UPDATE players SET friends_moved = 1 WHERE id = ?', me);
  let n = 0;
  for (const other of ids) {
    if (other === me || has(sql, me, other) || !playerRow(sql, other) || count(sql, me) >= FRIENDS.max) continue;
    put(sql, me, other, now - DAY_MS); // these do not use up today's requests
    n += 1;
  }
  return { ok: true, added: n };
}
