import { DurableObject } from 'cloudflare:workers';
import { readConfig } from '../../shared/config.js';
import { formatCode, nameSkeleton } from '../../shared/names.js';
import { maxPlausibleLevel } from '../../shared/friends.js';
import { rods } from '../../src/data/rods.js';
import { initLinks, createLink, claimLink, finishLink, linkStatus, cancelLink } from './link-store.js';
import { initFriends, friendCount, listFriends, addFriend, removeFriend, hideRequest, importFriends, requestCount } from './friends-store.js';
import { initBanners, myBanner, startUpload, storeUpload, removeBanner, publicBanner, reportBanner, listBanners, decideBanner, allowBanners } from './banner-store.js';
import { initTrades, listTrades, offerTrade, answerTrade, acceptTrade, endTrade, endTradesBetween, ackDeliveries, tradeCount } from './trades-store.js';
import { initCloud, openCloud, pushCloud, pullCloud } from './cloud-store.js';

const FRIEND_ROD = rods.find((r) => r.friendship);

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
      // invites (v4.2)
      add('invited_by', 'TEXT');
      add('invite_at', 'INTEGER');
      add('invite_counted_at', 'INTEGER');
      add('play_ms', 'INTEGER NOT NULL DEFAULT 0');
      add('last_ping', 'INTEGER');
      add('level_seen', 'INTEGER NOT NULL DEFAULT 1');
      add('ip_hash', 'TEXT');
      add('rod_friend', 'TEXT');
      // New Year 2026: friend links, and names that look the same in Latin and Russian letters
      add('link_code', 'TEXT');
      if (!have.has('name_look')) {
        add('name_look', 'TEXT');
        for (const p of this.sql.exec('SELECT id, name FROM players').toArray()) this.sql.exec('UPDATE players SET name_look = ? WHERE id = ?', nameSkeleton(p.name), p.id);
      }
      this.sql.exec('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
      this.sql.exec('CREATE INDEX IF NOT EXISTS players_invited_by ON players (invited_by)');
      initLinks(this.sql);
      initCloud(this.sql);
      initFriends(this.sql);
      initTrades(this.sql);
      initBanners(this.sql);
    });
  }

  // Friends and trades (friends-store.js, trades-store.js). A Durable Object runs one call at a time, and each of these is one transaction.
  tx(fn) { return this.ctx.storage.transactionSync(fn); }
  friendList(id) { return listFriends(this.sql, id); }
  friendAdd(me, other, link) { return this.tx(() => addFriend(this.sql, me, other, link)); }
  friendRemove(me, other) { return this.tx(() => { endTradesBetween(this.sql, me, other); return removeFriend(this.sql, me, other); }); }
  friendHide(me, other) { return hideRequest(this.sql, me, other); }
  friendImport(me, ids) { return this.tx(() => importFriends(this.sql, me, ids)); }
  tradeList(id) { return this.tx(() => listTrades(this.sql, id, this.now())); }
  tradeOffer(id, offer) { return this.tx(() => offerTrade(this.sql, id, offer, this.now())); }
  tradeAnswer(id, answer) { return this.tx(() => answerTrade(this.sql, id, answer, this.now())); }
  tradeAccept(id, trade) { return this.tx(() => acceptTrade(this.sql, id, trade, this.now())); }
  tradeEnd(id, trade) { return this.tx(() => endTrade(this.sql, id, trade, this.now())); }
  tradeAck(id, ids) { return this.tx(() => ackDeliveries(this.sql, id, ids)); }
  // Photo banners (banner-store.js).
  bannerMine(id) { return myBanner(this.sql, id, this.now()); }
  bannerStart(id) { return this.tx(() => startUpload(this.sql, id, this.now())); }
  bannerStore(id, pixels, checked) { return this.tx(() => storeUpload(this.sql, id, pixels, checked, this.now())); }
  bannerRemove(id) { return removeBanner(this.sql, id); }
  bannerReport(id) { return reportBanner(this.sql, id); }
  bannerList() { return listBanners(this.sql); }
  bannerDecide(id, kind, ok) { return this.tx(() => decideBanner(this.sql, id, kind, ok)); }
  bannerAllow(id) { return allowBanners(this.sql, id); }
  now() { return Date.now() + (this.offset ?? 0); }
  devOffset(ms) { this.offset = ms; return { ok: true }; } // test-only

  // A shared account across devices (link-store.js, cloud-store.js).
  cloudOpen(owner, data, baseRev) { return openCloud(this.sql, owner, data, baseRev); }
  cloudPush(owner, data) { return pushCloud(this.sql, owner, data); }
  cloudPull(owner, haveRev) { return pullCloud(this.sql, owner, haveRev); }
  linkCreate(owner, data) { return createLink(this.sql, owner, data); }
  linkClaim(code) { return claimLink(this.sql, code); }
  linkFinish(code) { return finishLink(this.sql, code); }
  linkStatus(code, owner) { return linkStatus(this.sql, code, owner); }
  linkCancel(code, owner) { return cancelLink(this.sql, code, owner); }

  // Network addresses are only ever stored as a salted hash, used to spot alt accounts and to cap invites per address.
  async hashIp(ip) {
    let salt = this.sql.exec("SELECT v FROM meta WHERE k = 'ip_salt'").toArray()[0]?.v;
    if (!salt) { salt = crypto.randomUUID(); this.sql.exec("INSERT INTO meta (k, v) VALUES ('ip_salt', ?)", salt); }
    const buf = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}|${ip}`)));
    return [...buf.slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  // ref: the inviter's id (or null). Only a brand-new player can be invited, once, and only if every check passes.
  async register(id, name, { ip = 'local', ref = null, now = Date.now() } = {}) {
    const lc = name.toLowerCase();
    const me = this.sql.exec('SELECT * FROM players WHERE id = ?', id).toArray()[0];
    const look = nameSkeleton(name);
    const clash = this.sql.exec('SELECT id FROM players WHERE (name_lc = ? OR name_look = ?) AND id != ?', lc, look, id).toArray()[0];
    if (clash) return { error: 'name_taken' };
    if (!me) {
      const ipHash = await this.hashIp(ip);
      this.sql.exec('INSERT INTO players (id, name, name_lc, name_look, created, name_changed, ip_hash) VALUES (?, ?, ?, ?, ?, ?, ?)', id, name, lc, look, now, now, ipHash);
      return { ok: true, name, created: true, invite: ref ? this.recordInvite(id, ref, ipHash, now) : 'none' };
    }
    if (me.name === name) return { ok: true, name, created: false };
    const wait = this.cfg.nameChangeCooldownMs - (now - me.name_changed);
    if (wait > 0) return { error: 'name_cooldown', retryMs: wait };
    this.sql.exec('UPDATE players SET name = ?, name_lc = ?, name_look = ?, name_changed = ? WHERE id = ?', name, lc, look, now, id);
    return { ok: true, name, created: false };
  }

  // Records who invited a new player, or says why not. One inviter per player, never yourself, never a flagged player,
  // never the same address as the inviter, and limited per inviter and per address per day.
  recordInvite(id, ref, ipHash, now) {
    if (ref === id) return 'self';
    const inviter = this.sql.exec('SELECT id, flagged, ip_hash FROM players WHERE id = ?', ref).toArray()[0];
    if (!inviter) return 'unknown_inviter';
    if (inviter.flagged) return 'inviter_flagged';
    if (this.cfg.rejectSameIpInvites && inviter.ip_hash && inviter.ip_hash === ipHash) return 'same_address';
    const since = now - 86400000;
    if (this.sql.exec('SELECT COUNT(*) AS n FROM players WHERE invited_by = ? AND invite_at > ?', ref, since).one().n >= this.cfg.invitesPerPlayerPerDay) return 'inviter_limit';
    if (this.sql.exec('SELECT COUNT(*) AS n FROM players WHERE invited_by IS NOT NULL AND ip_hash = ? AND invite_at > ?', ipHash, since).one().n >= this.cfg.invitesPerIpPerDay) return 'address_limit';
    this.sql.exec('UPDATE players SET invited_by = ?, invite_at = ? WHERE id = ?', ref, now, id);
    return 'recorded';
  }

  // A heartbeat from the game: credits real playtime, remembers the level and address, and counts the invite once it qualifies.
  async touch(id, level, ip = 'local', now = Date.now()) {
    const me = this.sql.exec('SELECT * FROM players WHERE id = ?', id).toArray()[0];
    if (!me) return { error: 'not_registered' };
    const credit = me.last_ping ? Math.max(0, Math.min(now - me.last_ping, this.cfg.playCreditMaxMs)) : 0;
    const playMs = me.play_ms + credit;
    const lvl = Number.isInteger(level) && level >= 1 && level <= 1000 ? level : me.level_seen;
    this.sql.exec('UPDATE players SET play_ms = ?, last_ping = ?, level_seen = ?, ip_hash = ? WHERE id = ?', playMs, now, lvl, await this.hashIp(ip), id);
    let counted = false;
    if (me.invited_by && !me.invite_counted_at && lvl >= this.cfg.inviteMinLevel && playMs >= this.cfg.inviteMinPlayMinutes * 60000 && lvl <= maxPlausibleLevel(playMs / 60000)) {
      this.sql.exec('UPDATE players SET invite_counted_at = ? WHERE id = ?', now, id);
      counted = true;
    }
    return { ok: true, counted, playMinutes: Math.floor(playMs / 60000), social: { requests: requestCount(this.sql, id), trades: tradeCount(this.sql, id, this.now()) } };
  }

  // My invites and links, for the World tab and the rod menu. Only COUNTED links can receive gifts.
  friendship(id) {
    const me = this.sql.exec('SELECT * FROM players WHERE id = ?', id).toArray()[0];
    if (!me) return { error: 'not_registered' };
    const person = (r) => ({ code: formatCode(r.id), name: r.name });
    const invitees = this.sql.exec('SELECT id, name, invite_counted_at, level_seen, play_ms FROM players WHERE invited_by = ? AND flagged = 0 ORDER BY invite_at DESC LIMIT 50', id).toArray()
      .map((r) => ({ ...person(r), counted: !!r.invite_counted_at, level: r.level_seen, minutes: Math.floor(r.play_ms / 60000) }));
    const inviter = me.invited_by ? this.sql.exec('SELECT id, name FROM players WHERE id = ? AND flagged = 0', me.invited_by).toArray()[0] : null;
    const linked = [
      ...(inviter && me.invite_counted_at ? [{ ...person(inviter), role: 'inviter' }] : []),
      ...invitees.filter((i) => i.counted).map((i) => ({ code: i.code, name: i.name, role: 'invitee' })),
    ];
    const chosen = me.rod_friend ? linked.find((l) => l.code === formatCode(me.rod_friend)) ?? null : null;
    return {
      invitedBy: inviter ? { ...person(inviter), counted: !!me.invite_counted_at, level: me.level_seen, minutes: Math.floor(me.play_ms / 60000) } : null,
      invitees, counted: invitees.filter((i) => i.counted).length, linked, friend: chosen,
      rules: { minLevel: this.cfg.inviteMinLevel, minMinutes: this.cfg.inviteMinPlayMinutes, perDay: this.cfg.invitesPerPlayerPerDay, giftsPerFriendPerDay: this.cfg.friendGiftsPerFriendPerDay, mythicPerDay: this.cfg.friendMythicPerDay },
    };
  }

  chooseFriend(id, code) {
    const f = this.friendship(id);
    if (f.error) return f;
    if (code == null) { this.sql.exec('UPDATE players SET rod_friend = NULL WHERE id = ?', id); return { ok: true, friend: null }; }
    const target = f.linked.find((l) => l.code === code);
    if (!target) return { error: 'not_linked' };
    this.sql.exec('UPDATE players SET rod_friend = ? WHERE id = ?', target.code.replace(/-/g, ''), id);
    return { ok: true, friend: target };
  }

  // Who would get a gift from this player, if the sender is allowed to send one at all (a counted link, the right level for their side, not flagged).
  friendTarget(id) {
    const me = this.sql.exec('SELECT * FROM players WHERE id = ?', id).toArray()[0];
    if (!me || me.flagged) return { error: 'not_allowed' };
    if (!me.rod_friend) return { error: 'no_friend' };
    const friend = this.sql.exec('SELECT * FROM players WHERE id = ? AND flagged = 0', me.rod_friend).toArray()[0];
    if (!friend) return { error: 'not_linked' };
    const iAmInviter = friend.invited_by === id && !!friend.invite_counted_at;
    const iAmInvited = me.invited_by === friend.id && !!me.invite_counted_at;
    if (!iAmInviter && !iAmInvited) return { error: 'not_linked' };
    const needed = iAmInviter ? FRIEND_ROD.friendship.inviterLevel : FRIEND_ROD.friendship.invitedLevel;
    if (me.level_seen < needed) return { error: 'level_low', needed };
    return { ok: true, sender: { id, name: me.name }, receiver: { id: friend.id, name: friend.name } };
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

  // Title and name color of these players, for the leaderboard. { id: { title, nameColor } }
  styles(ids) {
    const out = {};
    for (const id of ids.slice(0, 40)) {
      const row = this.sql.exec('SELECT profile FROM players WHERE id = ? AND flagged = 0', id).toArray()[0];
      if (!row?.profile) continue;
      const p = JSON.parse(row.profile);
      out[id] = { title: p.title ?? null, nameColor: p.nameColor ?? null };
    }
    return out;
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
    const profile = row.profile ? JSON.parse(row.profile) : null;
    return { id: row.id, name: row.name, profile, updatedAt: row.profile_ts, friends: friendCount(this.sql, id), photo: profile?.banner?.photo ? publicBanner(this.sql, id) : null };
  }

  // test-only (ALLOW_TEST_HOOKS): add playtime so a test does not have to wait an hour
  devPlay(id, ms) {
    this.sql.exec('UPDATE players SET play_ms = play_ms + ? WHERE id = ?', ms, id);
    return { ok: true };
  }

  devReset() {
    this.sql.exec('DELETE FROM players');
    this.sql.exec('DELETE FROM links');
    this.sql.exec('DELETE FROM cloud');
    for (const t of ['friends', 'trades', 'deliveries', 'banners']) this.sql.exec(`DELETE FROM ${t}`);
    this.offset = 0;
    return { ok: true };
  }
}
