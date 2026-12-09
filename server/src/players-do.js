import { DurableObject } from 'cloudflare:workers';
import { readConfig } from '../../shared/config.js';

// Who the players are: a display name per public ID, plus the public profile they choose to share.
export class PlayersDO extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.cfg = readConfig(env);
    this.sql = ctx.storage.sql;
    ctx.blockConcurrencyWhile(async () => {
      this.sql.exec(`CREATE TABLE IF NOT EXISTS players (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, name_lc TEXT NOT NULL UNIQUE,
        created INTEGER NOT NULL, name_changed INTEGER NOT NULL, profile TEXT, profile_ts INTEGER)`);
      // fair play (v4.1): older databases get the new columns once
      const have = new Set(this.sql.exec('PRAGMA table_info(players)').toArray().map((c) => c.name));
      const add = (name, def) => { if (!have.has(name)) this.sql.exec(`ALTER TABLE players ADD COLUMN ${name} ${def}`); };
      add('flagged', 'INTEGER NOT NULL DEFAULT 0');
      add('flag_reason', 'TEXT');
      add('flag_ts', 'INTEGER');
      add('strikes', 'INTEGER NOT NULL DEFAULT 0');
      add('strike_ts', 'INTEGER');
    });
  }

  register(id, name, now = Date.now()) {
    const lc = name.toLowerCase();
    const me = this.sql.exec('SELECT * FROM players WHERE id = ?', id).toArray()[0];
    const clash = this.sql.exec('SELECT id FROM players WHERE name_lc = ? AND id != ?', lc, id).toArray()[0];
    if (clash) return { error: 'name_taken' };
    if (!me) {
      this.sql.exec('INSERT INTO players (id, name, name_lc, created, name_changed) VALUES (?, ?, ?, ?, ?)', id, name, lc, now, now);
      return { ok: true, name, created: true };
    }
    if (me.name === name) return { ok: true, name, created: false };
    const wait = this.cfg.nameChangeCooldownMs - (now - me.name_changed);
    if (wait > 0) return { error: 'name_cooldown', retryMs: wait };
    this.sql.exec('UPDATE players SET name = ?, name_lc = ?, name_changed = ? WHERE id = ?', name, lc, now, id);
    return { ok: true, name, created: false };
  }

  getPlayer(id) {
    const row = this.sql.exec('SELECT id, name FROM players WHERE id = ?', id).toArray()[0];
    return row ?? null;
  }

  putProfile(id, profile, now = Date.now()) {
    const me = this.getPlayer(id);
    if (!me) return { error: 'not_registered' };
    this.sql.exec('UPDATE players SET profile = ?, profile_ts = ? WHERE id = ?', JSON.stringify(profile), now, id);
    return { ok: true };
  }

  // ---- fair play ----
  // A strike is one claim an honest game can never send. Several inside the window flag the player; one slip never does.
  strike(id, reason, now = Date.now()) {
    const me = this.sql.exec('SELECT flagged, strikes, strike_ts FROM players WHERE id = ?', id).toArray()[0];
    if (!me) return { error: 'not_registered' };
    if (me.flagged) return { ok: true, flagged: true, strikes: me.strikes };
    const fresh = me.strike_ts && now - me.strike_ts < this.cfg.flagStrikeWindowMs;
    const strikes = (fresh ? me.strikes : 0) + 1;
    if (strikes >= this.cfg.flagStrikes) {
      this.sql.exec('UPDATE players SET flagged = 1, flag_reason = ?, flag_ts = ?, strikes = ?, strike_ts = ? WHERE id = ?', reason, now, strikes, now, id);
      return { ok: true, flagged: true, strikes };
    }
    this.sql.exec('UPDATE players SET strikes = ?, strike_ts = ? WHERE id = ?', strikes, now, id);
    return { ok: true, flagged: false, strikes };
  }

  flag(id, reason, now = Date.now()) {
    if (!this.getPlayer(id)) return { error: 'no_such_player' };
    this.sql.exec('UPDATE players SET flagged = 1, flag_reason = ?, flag_ts = ? WHERE id = ?', String(reason).slice(0, 120), now, id);
    return { ok: true };
  }

  unflag(id) {
    if (!this.getPlayer(id)) return { error: 'no_such_player' };
    this.sql.exec('UPDATE players SET flagged = 0, flag_reason = NULL, flag_ts = NULL, strikes = 0, strike_ts = NULL WHERE id = ?', id);
    return { ok: true };
  }

  // Everyone registered (and not flagged) right now: the thank-you is only for players who already existed when a show started.
  registeredIds() {
    return this.sql.exec('SELECT id FROM players WHERE flagged = 0').toArray().map((r) => r.id);
  }

  flaggedIds() {
    return this.sql.exec('SELECT id FROM players WHERE flagged = 1').toArray().map((r) => r.id);
  }

  listFlagged() {
    return this.sql.exec('SELECT id, name, flag_reason AS reason, flag_ts AS at FROM players WHERE flagged = 1 ORDER BY flag_ts DESC').toArray();
  }

  // Name-prefix search, case-insensitive. The prefix is already limited to name characters; "_" is escaped because LIKE treats it as a wildcard.
  search(prefix, limit = 10) {
    const like = prefix.toLowerCase().replace(/[\\%_]/g, (c) => '\\' + c) + '%';
    return this.sql.exec("SELECT id, name FROM players WHERE name_lc LIKE ? ESCAPE '\\' ORDER BY name_lc LIMIT ?", like, limit).toArray();
  }

  getProfile(id) {
    const row = this.sql.exec('SELECT id, name, profile, profile_ts FROM players WHERE id = ? AND flagged = 0', id).toArray()[0];
    if (!row) return null;
    return { id: row.id, name: row.name, profile: row.profile ? JSON.parse(row.profile) : null, updatedAt: row.profile_ts };
  }

  devReset() {
    this.sql.exec('DELETE FROM players');
    return { ok: true };
  }
}
