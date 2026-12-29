import { BANNER } from '../../shared/banner.ts';
import { formatCode } from '../../shared/names.ts';
import type { Res } from './util.ts';

// Photo banners. One row per player: `live` is the picture everyone sees, `wait` the one the owner has not looked at yet.
//   hidden: somebody reported the live picture, so nobody sees it until the owner decides. kept: the owner looked at it after a report and
//   it stays, so the same picture cannot be hidden again by the next report. refused: how many the owner turned down.
const DAY_MS = 86400000;
const fail = (error: string, extra = {}) => ({ error, ...extra });
export type BannerKind = 'new' | 'reported';
type BannerRow = { player: string; live: string | null; hidden: number; kept: number; wait: string | null; wait_ts: number | null; checked: number; refused: number; day: number; used: number };
type ListedRow = BannerRow & { name: string };

export function initBanners(sql: SqlStorage) {
  sql.exec(`CREATE TABLE IF NOT EXISTS banners (player TEXT PRIMARY KEY, live TEXT, hidden INTEGER NOT NULL DEFAULT 0, kept INTEGER NOT NULL DEFAULT 0,
    wait TEXT, wait_ts INTEGER, checked INTEGER NOT NULL DEFAULT 0, refused INTEGER NOT NULL DEFAULT 0, day INTEGER NOT NULL DEFAULT 0, used INTEGER NOT NULL DEFAULT 0)`);
}
const row = (sql: SqlStorage, id: string) => sql.exec<BannerRow>('SELECT * FROM banners WHERE player = ?', id).toArray()[0];

export function myBanner(sql: SqlStorage, id: string, now = Date.now()) {
  const b = row(sql, id);
  return { live: b?.live ?? null, hidden: !!b?.hidden, wait: b?.wait ?? null, off: (b?.refused ?? 0) >= BANNER.maxRefused, left: BANNER.perDay - (b && b.day === Math.floor(now / DAY_MS) ? b.used : 0) };
}

// Counts the upload before the picture is checked, so refused pictures use up the day's tries too.
export function startUpload(sql: SqlStorage, id: string, now = Date.now()): Res<{ ok: true }> {
  const me = sql.exec<{ flagged: number }>('SELECT flagged FROM players WHERE id = ?', id).toArray()[0];
  if (!me) return fail('not_registered');
  if (me.flagged) return fail('flagged');
  const mine = myBanner(sql, id, now);
  if (mine.off) return fail('banners_off');
  if (mine.wait) return fail('already_waiting');
  if (mine.left <= 0) return fail('daily_limit');
  const day = Math.floor(now / DAY_MS);
  sql.exec('INSERT INTO banners (player, day, used) VALUES (?, ?, 1) ON CONFLICT (player) DO UPDATE SET used = CASE WHEN day = excluded.day THEN used + 1 ELSE 1 END, day = excluded.day', id, day);
  return { ok: true };
}
export function storeUpload(sql: SqlStorage, id: string, pixels: string, checked: boolean, now = Date.now()): Res<{ ok: true }> {
  if (row(sql, id)?.wait) return fail('already_waiting');
  sql.exec('UPDATE banners SET wait = ?, wait_ts = ?, checked = ? WHERE player = ?', pixels, now, checked ? 1 : 0, id);
  return { ok: true };
}
// The player takes their own pictures away.
export function removeBanner(sql: SqlStorage, id: string) {
  sql.exec('UPDATE banners SET live = NULL, hidden = 0, kept = 0, wait = NULL WHERE player = ?', id);
  return { ok: true };
}

export const publicBanner = (sql: SqlStorage, id: string) => { const b = row(sql, id); return b?.live && !b.hidden ? b.live : null; };

export function reportBanner(sql: SqlStorage, id: string) {
  sql.exec('UPDATE banners SET hidden = 1 WHERE player = ? AND live IS NOT NULL AND kept = 0', id);
  return { ok: true };
}

// ---- the owner ----
export function listBanners(sql: SqlStorage, limit = 12) {
  const shape = (kind: BannerKind, pixels: 'live' | 'wait') => (b: ListedRow) => ({ kind, code: formatCode(b.player), name: b.name, pixels: b[pixels], checked: !!b.checked, refused: b.refused, ts: b.wait_ts });
  const base = 'SELECT b.*, p.name FROM banners b JOIN players p ON p.id = b.player WHERE';
  return {
    waiting: sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM banners WHERE wait IS NOT NULL OR hidden = 1').one().n,
    banners: [...sql.exec<ListedRow>(`${base} b.hidden = 1 LIMIT ?`, limit).toArray().map(shape('reported', 'live')), ...sql.exec<ListedRow>(`${base} b.wait IS NOT NULL ORDER BY b.wait_ts LIMIT ?`, limit).toArray().map(shape('new', 'wait'))].slice(0, limit),
  };
}
// Refusing counts against the player. Two refusals and they cannot upload photos any more.
// ts: when the picture the owner looked at was sent. A picture that was swapped meanwhile has to be looked at again.
export function decideBanner(sql: SqlStorage, id: string, kind: BannerKind, ok: boolean, ts: unknown = null): Res<{ ok: true; off: boolean }> {
  const b = row(sql, id);
  if (kind === 'reported' ? !b?.hidden : !b?.wait) return fail('nothing_waiting');
  if (kind === 'new' && b!.wait_ts !== ts) return fail('changed');
  if (kind === 'reported') sql.exec(ok ? 'UPDATE banners SET hidden = 0, kept = 1 WHERE player = ?' : 'UPDATE banners SET live = NULL, hidden = 0, kept = 0, refused = refused + 1 WHERE player = ?', id);
  else if (ok) sql.exec('UPDATE banners SET live = wait, wait = NULL, hidden = 0, kept = 0 WHERE player = ?', id);
  else sql.exec('UPDATE banners SET wait = NULL, refused = refused + 1 WHERE player = ?', id);
  return { ok: true, off: row(sql, id)!.refused >= BANNER.maxRefused };
}
export function allowBanners(sql: SqlStorage, id: string) { sql.exec('UPDATE banners SET refused = 0 WHERE player = ?', id); return { ok: true }; }
