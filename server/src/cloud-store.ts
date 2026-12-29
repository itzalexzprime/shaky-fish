// The save shared by a linked account's devices. There is one copy with a revision number: an upload is only taken
// if it was made from the newest revision, so one device can never silently write over the other's progress.
// A row exists only for accounts that made a link; everyone else stores nothing here.
import { CLOUD } from '../../shared/link.ts';
import type { Res } from './util.ts';

type CloudData = { save: string; sig: string; version: number };
type CloudRow = { owner: string; save: string; sig: string; version: number; rev: number; updated: number };

export function initCloud(sql: SqlStorage) {
  sql.exec('CREATE TABLE IF NOT EXISTS cloud (owner TEXT PRIMARY KEY, save TEXT NOT NULL, sig TEXT NOT NULL, version INTEGER NOT NULL, rev INTEGER NOT NULL, updated INTEGER NOT NULL)');
}

const find = (sql: SqlStorage, owner: string) => sql.exec<CloudRow>('SELECT * FROM cloud WHERE owner = ?', owner).toArray()[0] ?? null;
const write = (sql: SqlStorage, owner: string, { save, sig, version }: CloudData, rev: number, now: number) => {
  sql.exec('INSERT INTO cloud (owner, save, sig, version, rev, updated) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(owner) DO UPDATE SET save = excluded.save, sig = excluded.sig, version = excluded.version, rev = excluded.rev, updated = excluded.updated',
    owner, save, sig, version, rev, now);
  return { rev };
};

// Called when a device makes a link. A device that is already connected (it has a baseRev) leaves the stored copy
// alone; one that is linking for the first time provides it.
export function openCloud(sql: SqlStorage, owner: string, data: CloudData, baseRev: number | null, now = Date.now()) {
  const row = find(sql, owner);
  if (row && baseRev != null) return { rev: row.rev };
  return write(sql, owner, data, (row?.rev ?? 0) + 1, now);
}

export function pushCloud(sql: SqlStorage, owner: string, data: CloudData & { baseRev?: unknown }, now = Date.now()): Res<{ rev: number }, { rev?: number; retryMs?: number }> {
  const row = find(sql, owner);
  if (!row) return { error: 'not_linked' };
  if (data.baseRev !== row.rev) return { error: 'conflict', rev: row.rev };
  if (data.version < row.version) return { error: 'old_game' };
  if (now - row.updated < CLOUD.minPushMs) return { error: 'slow_down', retryMs: CLOUD.minPushMs - (now - row.updated) };
  return write(sql, owner, data, row.rev + 1, now);
}

export function pullCloud(sql: SqlStorage, owner: string, haveRev: number) {
  const row = find(sql, owner);
  if (!row) return { error: 'not_linked' };
  return row.rev > haveRev ? { rev: row.rev, save: row.save, sig: row.sig } : { rev: row.rev };
}
