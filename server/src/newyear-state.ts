import { NEWYEAR, giftOpen, wishOpen, checkWish } from '../../shared/newyear.ts';

// The New Year gift and wish on the server, mixed into WorldDO. One row per player and kind, for ever.
// Asking again (a lost answer, a wiped save) returns what was stored, so nobody can get a second gift or change a wish.
const fail = (error) => ({ error });

export const newyearMethods = {
  initNewyear() {
    this.sql.exec('CREATE TABLE IF NOT EXISTS newyear (player TEXT NOT NULL, kind TEXT NOT NULL, ts INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (player, kind))');
  },

  nyRow(player, kind) {
    const row = this.sql.exec('SELECT data FROM newyear WHERE player = ? AND kind = ?', player, kind).toArray()[0];
    return row ? JSON.parse(row.data) : null;
  },

  nyStore(player, kind, data) {
    this.sql.exec('INSERT INTO newyear (player, kind, ts, data) VALUES (?, ?, ?, ?)', player, kind, this.now(), JSON.stringify(data));
    return data;
  },

  nyGift(player) {
    const had = this.nyRow(player, 'gift');
    if (had) return { ok: true, gift: had, again: true };
    if (!giftOpen(this.now())) return fail('closed');
    return { ok: true, gift: this.nyStore(player, 'gift', NEWYEAR.gift) };
  },

  // The game pays the price; the server only remembers what was wished for. An answer for an earlier wish is marked `again`.
  nyWish(player, wish) {
    const had = this.nyRow(player, 'wish');
    if (had) return { ok: true, wish: had, again: true };
    if (!wishOpen(this.now())) return fail('closed');
    const check = checkWish(wish);
    if (check.error) return check;
    return { ok: true, wish: this.nyStore(player, 'wish', { rodId: wish.rodId, enchants: [...wish.enchants] }) };
  },

  // ---- the owner: the only player who can be given admin rods ----
  adminOwner() { return this.kvGet('owner', null); },

  adminSetOwner(player, ip) {
    this.kvSet('owner', player);
    this.adminAudit('owner.set', { player }, ip);
    return { ok: true, owner: player };
  },

  // ---- Christmas: an exact end ----
  // Works on a run that has already ended too, and keeps the same run, so opened doors and claims stay.
  adminXmasEnd(endTime, ip) {
    const x = this.xmasKv();
    if (!x) return fail('not_running');
    if (!Number.isInteger(endTime) || endTime <= this.now() || endTime > x.startTime + 60 * 86400000) return fail('bad_time');
    this.xmasSave({ ...x, endTime, active: true });
    this.adminAudit('xmas.end', { runId: x.runId, endTime }, ip);
    return { ok: true, xmas: this.xmasOverview() };
  },
};
