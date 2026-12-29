import { NEWYEAR, giftOpen, wishOpen, checkWish } from '../../shared/newyear.ts';
import type { Wish } from '../../shared/types.ts';
import type { WorldDO } from './world-do.ts';
import type { Res } from './util.ts';
import type { XmasOverview } from './xmas-state.ts';

type NyGift = typeof NEWYEAR.gift;

// The New Year gift and wish on the server, mixed into WorldDO. One row per player and kind, for ever.
// Asking again (a lost answer, a wiped save) returns what was stored, so nobody can get a second gift or change a wish.
const fail = (error: string) => ({ error });

export const newyearMethods = {
  initNewyear(this: WorldDO): void {
    this.sql.exec('CREATE TABLE IF NOT EXISTS newyear (player TEXT NOT NULL, kind TEXT NOT NULL, ts INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (player, kind))');
  },

  nyRow<T>(this: WorldDO, player: string, kind: 'gift' | 'wish'): T | null {
    const row = this.sql.exec<{ data: string }>('SELECT data FROM newyear WHERE player = ? AND kind = ?', player, kind).toArray()[0];
    return row ? JSON.parse(row.data) : null;
  },

  nyStore<T>(this: WorldDO, player: string, kind: 'gift' | 'wish', data: T): T {
    this.sql.exec('INSERT INTO newyear (player, kind, ts, data) VALUES (?, ?, ?, ?)', player, kind, this.now(), JSON.stringify(data));
    return data;
  },

  nyGift(this: WorldDO, player: string): Res<{ ok: true; gift: NyGift; again?: boolean }> {
    const had = this.nyRow<NyGift>(player, 'gift');
    if (had) return { ok: true, gift: had, again: true };
    if (!giftOpen(this.now())) return fail('closed');
    return { ok: true, gift: this.nyStore(player, 'gift', NEWYEAR.gift) };
  },

  // The game pays the price; the server only remembers what was wished for. An answer for an earlier wish is marked `again`.
  nyWish(this: WorldDO, player: string, wish: { rodId?: unknown; enchants?: unknown }): Res<{ ok: true; wish: Wish; again?: boolean }> {
    const had = this.nyRow<Wish>(player, 'wish');
    if (had) return { ok: true, wish: had, again: true };
    if (!wishOpen(this.now())) return fail('closed');
    const check = checkWish(wish);
    if (check.error) return check;
    return { ok: true, wish: this.nyStore(player, 'wish', { rodId: wish.rodId as string, enchants: [...wish.enchants as string[]] }) };
  },

  // ---- the owner: the only player who can be given admin rods ----
  adminOwner(this: WorldDO): string | null { return this.kvGet<string>('owner', null); },

  adminSetOwner(this: WorldDO, player: string, ip: string): { ok: true; owner: string } {
    this.kvSet('owner', player);
    this.adminAudit('owner.set', { player }, ip);
    return { ok: true, owner: player };
  },

  // ---- Christmas: an exact end ----
  // Works on a run that has already ended too, and keeps the same run, so opened doors and claims stay.
  adminXmasEnd(this: WorldDO, endTime: unknown, ip: string): Res<{ ok: true; xmas: XmasOverview }> {
    const x = this.xmasKv();
    if (!x) return fail('not_running');
    if (!Number.isInteger(endTime) || (endTime as number) <= this.now() || (endTime as number) > x.startTime + 60 * 86400000) return fail('bad_time');
    this.xmasSave({ ...x, endTime: endTime as number, active: true });
    this.adminAudit('xmas.end', { runId: x.runId, endTime }, ip);
    return { ok: true, xmas: this.xmasOverview() };
  },
};
