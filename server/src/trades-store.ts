import { TRADE, checkFish, checkWant, matchesWant, fairness, valueOf } from '../../shared/trades.ts';
import { DAY_MS } from '../../shared/friends.ts';
import { areFriends } from './friends-store.ts';
import type { TradeFish } from '../../shared/trades.ts';

type TradeStatus = 'open' | 'countered' | 'done' | 'declined' | 'cancelled' | 'expired';
type TradeRow = { id: number; a: string; b: string; a_key: string; b_key: string | null; give: string; want: string; back: string | null; status: TradeStatus; ts: number; ended: number | null };
type PersonRow = { id: string; name: string; level: number; flagged: number };
type DeliveryRow = { id: number; player: string; trade: number; why: string; sender: string | null; items: string; ts: number };

// Trades between friends. Fish that are offered leave the player's bag and are held here until the trade ends; then every fish goes out as a
// delivery, which stays until the player's game says it has it. Both steps can be repeated safely: an offer or answer carries a key made by
// the game, and a repeat with the same key finds the same trade.
//   a offers `give` and may ask for species (`want`). b answers with fish. Exactly what was asked for closes the trade at once;
//   anything else goes back to a, who accepts or declines.
//   status: open (b's turn) | countered (a's turn) | done | declined | cancelled | expired
const fail = (error: string, extra = {}) => ({ error, ...extra });
const OPEN = "status IN ('open', 'countered')";

export function initTrades(sql: SqlStorage) {
  sql.exec(`CREATE TABLE IF NOT EXISTS trades (id INTEGER PRIMARY KEY AUTOINCREMENT, a TEXT NOT NULL, b TEXT NOT NULL, a_key TEXT NOT NULL UNIQUE, b_key TEXT,
    give TEXT NOT NULL, want TEXT NOT NULL, back TEXT, status TEXT NOT NULL, ts INTEGER NOT NULL, ended INTEGER)`);
  sql.exec('CREATE INDEX IF NOT EXISTS trades_a ON trades (a, status)');
  sql.exec('CREATE INDEX IF NOT EXISTS trades_b ON trades (b, status)');
  sql.exec('CREATE TABLE IF NOT EXISTS deliveries (id INTEGER PRIMARY KEY AUTOINCREMENT, player TEXT NOT NULL, trade INTEGER NOT NULL, why TEXT NOT NULL, sender TEXT, items TEXT NOT NULL, ts INTEGER NOT NULL)');
  if (!sql.exec<{ name: string }>('PRAGMA table_info(deliveries)').toArray().some((c) => c.name === 'acked')) sql.exec('ALTER TABLE deliveries ADD COLUMN acked INTEGER');
  sql.exec('CREATE INDEX IF NOT EXISTS deliveries_player ON deliveries (player)');
}

const row = (sql: SqlStorage, id: number) => sql.exec<TradeRow>('SELECT * FROM trades WHERE id = ?', id).toArray()[0];
const person = (sql: SqlStorage, id: string) => sql.exec<PersonRow>('SELECT id, name, level_seen AS level, flagged FROM players WHERE id = ?', id).toArray()[0];
const deliver = (sql: SqlStorage, player: string, trade: number, why: string, sender: string | null, items: TradeFish[], now: number) => { if (items?.length) sql.exec('INSERT INTO deliveries (player, trade, why, sender, items, ts) VALUES (?, ?, ?, ?, ?, ?)', player, trade, why, sender, JSON.stringify(items), now); };

function finish(sql: SqlStorage, t: TradeRow, status: TradeStatus, now: number) {
  const give = JSON.parse(t.give), back = t.back ? JSON.parse(t.back) : [];
  sql.exec('UPDATE trades SET status = ?, ended = ? WHERE id = ?', status, now, t.id);
  if (status === 'done') {
    deliver(sql, t.b, t.id, 'traded', t.a, give, now);
    deliver(sql, t.a, t.id, 'traded', t.b, back, now);
  } else {
    deliver(sql, t.a, t.id, status, null, give, now);
    deliver(sql, t.b, t.id, status, null, back, now);
  }
}

// Offers nobody answered within a day give everything back. Runs whenever trades are looked at.
function expire(sql: SqlStorage, now: number) {
  for (const t of sql.exec<TradeRow>(`SELECT * FROM trades WHERE ${OPEN} AND ts < ?`, now - TRADE.lifeMs).toArray()) finish(sql, t, 'expired', now);
  sql.exec(`DELETE FROM trades WHERE NOT ${OPEN} AND ended < ?`, now - TRADE.keepMs);
  sql.exec('DELETE FROM deliveries WHERE acked < ?', now - TRADE.redeliverMs);
}

// How many trades wait for me, and whether fish are on their way (for the badge and to know when to ask for more).
export function tradeCount(sql: SqlStorage, id: string, now = Date.now()) {
  expire(sql, now);
  return sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM trades WHERE (b = ? AND status = 'open') OR (a = ? AND status = 'countered')", id, id).one().n
    + sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM deliveries WHERE player = ? AND acked IS NULL', id).one().n;
}

const names = (sql: SqlStorage, id: string) => { const p = person(sql, id); return { id, name: p?.name ?? '?', level: p?.level ?? 1 }; };
const shape = (sql: SqlStorage, t: TradeRow, me: string) => ({
  id: t.id, mine: t.a === me, status: t.status, with: names(sql, t.a === me ? t.b : t.a), endsAt: t.ts + TRADE.lifeMs,
  give: JSON.parse(t.give), want: JSON.parse(t.want), back: t.back ? JSON.parse(t.back) : [],
});

export function listTrades(sql: SqlStorage, me: string, now = Date.now()) {
  expire(sql, now);
  const list = (which: string) => sql.exec<DeliveryRow>(`SELECT * FROM deliveries WHERE player = ? AND ${which}`, me).toArray().map((d) => ({ id: d.id, why: d.why, from: d.sender ? names(sql, d.sender).name : null, items: JSON.parse(d.items) as TradeFish[] }));
  return {
    level: person(sql, me)?.level ?? 1, // the level the fairness rule uses for me
    trades: sql.exec<TradeRow>(`SELECT * FROM trades WHERE (a = ? OR b = ?) AND ${OPEN} ORDER BY id DESC`, me, me).toArray().map((t) => shape(sql, t, me)),
    deliveries: list('acked IS NULL ORDER BY id LIMIT 50'),
    recent: list('acked IS NOT NULL ORDER BY id DESC LIMIT 100'), // already received by one of my devices; the game skips the ones its save knows
  };
}

export function offerTrade(sql: SqlStorage, me: string, { key, to, give, want }: { key: string; to: string; give: unknown; want?: unknown }, now = Date.now()) {
  expire(sql, now);
  const before = sql.exec<{ id: number; a: string }>('SELECT id, a FROM trades WHERE a_key = ?', key).toArray()[0];
  if (before) return before.a === me ? { ok: true, id: before.id, again: true } : fail('bad_key');
  const fish = checkFish(give);
  if (fish.error) return fish;
  const ask = checkWant(want ?? []);
  if (ask.error) return ask;
  if (person(sql, me)?.flagged || person(sql, to)?.flagged) return fail('flagged');
  if (me === to || !areFriends(sql, me, to)) return fail('not_friends');
  if (sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM trades WHERE a = ? AND ${OPEN}`, me).one().n >= TRADE.openPerPlayer) return fail('too_many_open');
  if (sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM trades WHERE a = ? AND ts > ?', me, now - DAY_MS).one().n >= TRADE.offersPerDay) return fail('too_many_today');
  sql.exec("INSERT INTO trades (a, b, a_key, give, want, status, ts) VALUES (?, ?, ?, ?, ?, 'open', ?)", me, to, key, JSON.stringify(fish.items), JSON.stringify(ask.want), now);
  return { ok: true, id: sql.exec<{ id: number }>('SELECT id FROM trades WHERE a_key = ?', key).one().id };
}

const fair = (sql: SqlStorage, t: TradeRow, back: TradeFish[]) => fairness({ value: valueOf(JSON.parse(t.give)), level: person(sql, t.a)?.level ?? 1 }, { value: valueOf(back), level: person(sql, t.b)?.level ?? 1 });

// b puts fish on the table.
export function answerTrade(sql: SqlStorage, me: string, { id, key, give }: { id: number; key: string; give: unknown }, now = Date.now()) {
  expire(sql, now);
  const t = row(sql, id);
  if (!t || t.b !== me) return fail('no_such_trade');
  if (t.b_key === key) return { ok: true, status: t.status, again: true };
  if (t.status !== 'open') return fail('closed');
  const fish = checkFish(give);
  if (fish.error) return fish;
  if (person(sql, me)?.flagged || person(sql, t.a)?.flagged) return fail('flagged');
  if (!areFriends(sql, t.a, t.b)) return fail('not_friends');
  const rule = fair(sql, t, fish.items!);
  if (!rule.ok) return fail('unfair', { needed: rule.needed, share: rule.share });
  sql.exec("UPDATE trades SET back = ?, b_key = ?, status = 'countered', ts = ? WHERE id = ?", JSON.stringify(fish.items), key, now, id);
  if (matchesWant(fish.items!, JSON.parse(t.want))) { finish(sql, row(sql, id)!, 'done', now); return { ok: true, status: 'done' }; }
  return { ok: true, status: 'countered' };
}

// a agrees to what b put on the table.
export function acceptTrade(sql: SqlStorage, me: string, id: number, now = Date.now()) {
  expire(sql, now);
  const t = row(sql, id);
  if (!t || t.a !== me) return fail('no_such_trade');
  if (t.status === 'done') return { ok: true, status: 'done', again: true };
  if (t.status !== 'countered') return fail('closed');
  if (person(sql, t.a)?.flagged || person(sql, t.b)?.flagged) return fail('flagged');
  if (!areFriends(sql, t.a, t.b)) return fail('not_friends');
  const rule = fair(sql, t, JSON.parse(t.back!));
  if (!rule.ok) return fail('unfair', { needed: rule.needed, share: rule.share });
  finish(sql, t, 'done', now);
  return { ok: true, status: 'done' };
}

// Either side may stop an open trade. Everything goes back to where it came from.
export function endTrade(sql: SqlStorage, me: string, id: number, now = Date.now()) {
  expire(sql, now);
  const t = row(sql, id);
  if (!t || (t.a !== me && t.b !== me)) return fail('no_such_trade');
  if (t.status !== 'open' && t.status !== 'countered') return { ok: true, status: t.status, again: true };
  finish(sql, t, t.a === me ? 'cancelled' : 'declined', now);
  return { ok: true };
}

// Two players who are no longer friends have nothing open between them.
export function endTradesBetween(sql: SqlStorage, a: string, b: string, now = Date.now()) {
  for (const t of sql.exec<TradeRow>(`SELECT * FROM trades WHERE ${OPEN} AND ((a = ? AND b = ?) OR (a = ? AND b = ?))`, a, b, b, a).toArray()) finish(sql, t, 'cancelled', now);
}

export function ackDeliveries(sql: SqlStorage, me: string, ids: number[], now = Date.now()) {
  for (const id of ids) sql.exec('UPDATE deliveries SET acked = ? WHERE id = ? AND player = ? AND acked IS NULL', now, id, me);
  return { ok: true };
}
