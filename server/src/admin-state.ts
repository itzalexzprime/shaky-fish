import { eventById, GIFT_LIMITS } from '../../shared/events.ts';
import { GLOBAL_SPECIES, speciesById, SPOTS, spotsAt, spotById } from '../../shared/world.ts';
import { SEASONS, WEATHERS } from '../../src/systems/world-names.ts';
import { validateCatch } from '../../shared/validate.ts';
import { fishById } from '../../src/data/fish.ts';
import { balance } from '../../src/data/balance.ts';
import { rods } from '../../src/data/rods.ts';
import { relics } from '../../src/data/relics.ts';
import { enchants } from '../../src/data/enchants.ts';
import { dayStart, MYTHIC_TIER } from '../../shared/friends.ts';
import type { Claim, Gift } from '../../shared/types.ts';
import type { WorldDO, BossPublic, WakePublic, SpeciesState } from './world-do.ts';
import type { Res } from './util.ts';
import type { XmasRecord, XmasOverview } from './xmas-state.ts';
import type { NullRecord, NullOverview } from './null-state.ts';

export type WorldOverride = { season?: string; night?: boolean; weather?: string; until?: number | null };
type RunningEvent = { id: string; startedAt: number; endsAt: number };
type Spawn = { species: string; spot: string; until: number };
export type AdminRecord = { rev: number; giftRev: number; events: RunningEvent[]; world: WorldOverride | null; spawn: Spawn | null };
export type AdminPublic = { rev: number; giftRev: number; events: { id: string; endsAt: number }[]; world: WorldOverride | null; xmas: XmasRecord | null; nullb: NullRecord | null };
export type Presence = { name: string; level: number | null; loc: string | null; at: number };
export type Show = { giftId: number; startedAt: number; until: number };
export type FlaggedPlayer = { id: string; name: string; reason: string | null; at: number | null };
type OnlinePlayer = { id: string; name: string; level: number | null; loc: string | null; seenSecondsAgo: number };
type GiftRow = { id: number; ts: number; kind: string; ids: string | null; payload: string; note: string };
type GiftInput = { kind?: unknown; amount?: unknown; rodId?: unknown; relicId?: unknown; count?: unknown; enchantId?: unknown; fishId?: unknown; kg?: unknown; size?: unknown; mutations?: unknown };
type NewGift = { target?: unknown; player?: string | null; gift?: unknown; note?: unknown; registered?: string[] };
type Done = Res<{ ok: true }>;
type StateDone = Res<{ ok: true; state: AdminPublic }>;

// Everything the admin panel controls, as methods that are mixed into WorldDO. The current state is small and public
// (it travels with /api/state); gifts are private to the players they are for; every action goes in an audit log.
//   state:  { rev, giftRev, events: [{ id, startedAt, endsAt }], world: { season?, night?, weather?, until } | null, spawn: { species, spot, until } | null }
const DAY = 86400000;
const PRESENCE_MS = 3 * 60000;
const GIFT_TTL_MS = 30 * DAY;
const AUDIT_KEEP = 500;
const FREE_DAILY_REQUESTS = 100000; // the free plan's daily Durable Object request allowance
const rodIds = new Set(rods.map((r) => r.id));
const giftRodIds = new Set(rods.filter((r) => r.gift).map((r) => r.id));
const adminRodIds = new Set(rods.filter((r) => r.admin).map((r) => r.id)); // only for the owner
const relicIds = new Set(relics.map((r) => r.id));
const enchantIds = new Set(enchants.map((e) => e.id));

export const CONSOLATION_NOTE = "You missed Itz's live event, so here is a thank-you";
const GIFT_SHOW_WINDOW_MS = 5 * 60000; // a gift to everyone online, sent with no event running, counts as a show this long
const fail = <E extends object = {}>(error: string, extra = {} as E) => ({ error, ...extra });
const clampMinutes = (m: unknown, fallback: number) => { const n = Number(m ?? fallback); return Number.isFinite(n) ? Math.min(24 * 60, Math.max(1, Math.round(n))) : fallback; };

export type AdminOverview = {
  serverTime: number; online: (OnlinePlayer & { flagged: boolean })[]; flagged: FlaggedPlayer[]; admin: AdminPublic; spawn: Spawn | null;
  species: SpeciesState[]; boss: BossPublic; wake: WakePublic;
  xmas: XmasOverview; owner: string | null; nullb: NullOverview;
  usage: { requestsToday: number; freeDaily: number; share: number; high: boolean; note: string };
};

export const adminMethods = {
  initAdmin(this: WorldDO): void {
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, detail TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS gifts (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, kind TEXT NOT NULL, ids TEXT, payload TEXT NOT NULL, note TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS gift_claims (gift INTEGER NOT NULL, player TEXT NOT NULL, PRIMARY KEY (gift, player));
      CREATE TABLE IF NOT EXISTS friend_gifts (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, sender TEXT NOT NULL, receiver TEXT NOT NULL, tier INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS friend_gifts_sender ON friend_gifts (sender, ts);
    `);
    this.presence = new Map(); // player -> { name, level, at }  (memory only: no storage writes for a heartbeat)
    this.usage = { day: -1, n: 0, dirty: 0 };
  },

  // ---- usage estimate (the free plan has daily limits) ----
  tick(this: WorldDO): void {
    const day = Math.floor(Date.now() / DAY);
    if (this.usage.day !== day) {
      const saved = this.kvGet<{ day: number; n: number }>('usage', null);
      this.usage = saved && saved.day === day ? { ...saved, dirty: 0 } : { day, n: 0, dirty: 0 };
    }
    this.usage.n += 1;
    if (++this.usage.dirty >= 50) { this.usage.dirty = 0; this.kvSet('usage', { day: this.usage.day, n: this.usage.n }); }
  },

  adminKv(this: WorldDO): AdminRecord { return this.kvGet<AdminRecord>('admin', { rev: 0, giftRev: 0, events: [], world: null, spawn: null }); },
  adminSave(this: WorldDO, a: AdminRecord): AdminRecord { a.rev += 1; this.kvSet('admin', a); return a; },

  // What the game may know. Expired things are left out, so nothing has to be cleaned up on a timer.
  adminPublic(this: WorldDO): AdminPublic {
    this.nullTick(); // the NULL biome's dice are rolled whenever someone looks (null-state.js)
    const a = this.adminKv();
    const now = this.now();
    const world = a.world && (a.world.until == null || a.world.until > now) ? a.world : null;
    return { rev: a.rev, giftRev: a.giftRev, events: a.events.filter((e) => e.endsAt > now).map(({ id, endsAt }) => ({ id, endsAt })), world, xmas: this.xmasPublic(), nullb: this.nullPublic() };
  },

  adminAudit(this: WorldDO, action: string, detail: object | null | undefined, ip = ''): void {
    this.sql.exec('INSERT INTO audit (ts, actor, action, detail) VALUES (?, ?, ?, ?)', Date.now(), `admin ${ip}`.trim(), action, JSON.stringify(detail ?? {}).slice(0, 600));
    const last = this.sql.exec<{ id: number }>('SELECT MAX(id) AS id FROM audit').one().id;
    if (last % 50 === 0) this.sql.exec('DELETE FROM audit WHERE id <= ?', last - AUDIT_KEEP);
  },

  getAudit(this: WorldDO, limit = 100): { id: number; ts: number; actor: string; action: string; detail: object }[] {
    return this.sql.exec<{ id: number; ts: number; actor: string; action: string; detail: string }>('SELECT id, ts, actor, action, detail FROM audit ORDER BY id DESC LIMIT ?', Math.min(500, Math.max(1, limit))).toArray().map((r) => ({ ...r, detail: JSON.parse(r.detail) }));
  },

  // ---- events ----
  adminStartEvent(this: WorldDO, id: string, minutes: unknown, ip: string, registered: string[] = []): StateDone {
    const def = eventById[id];
    if (!def) return fail('bad_event');
    const a = this.adminKv();
    const now = this.now();
    const endsAt = now + clampMinutes(minutes, def.minutes) * 60000;
    a.events = [...a.events.filter((e) => e.endsAt > now && e.id !== id), { id, startedAt: now, endsAt }];
    this.adminSave(a);
    this.adminAudit('event.start', { id, minutes: Math.round((endsAt - now) / 60000) }, ip);
    this.maybeConsolation(ip, endsAt, registered); // being there = checking in while an event is actually running
    return { ok: true, state: this.adminPublic() };
  },

  adminStopEvent(this: WorldDO, id: string | null, ip: string): { ok: true; state: AdminPublic } {
    const a = this.adminKv();
    const before = a.events.length;
    a.events = id ? a.events.filter((e) => e.id !== id) : [];
    this.adminSave(a);
    this.closeShow(a.events);
    this.adminAudit('event.stop', { id: id ?? 'all', stopped: before - a.events.length }, ip);
    return { ok: true, state: this.adminPublic() };
  },

  // ---- the world clock ----
  adminSetWorld(this: WorldDO, input: { season?: unknown; night?: unknown; weather?: unknown; minutes?: unknown }, ip: string): StateDone {
    const world: WorldOverride = {};
    if (input.season != null) { if (!SEASONS.includes(input.season as string)) return fail('bad_season'); world.season = input.season as string; }
    if (input.night != null) { if (typeof input.night !== 'boolean') return fail('bad_night'); world.night = input.night; }
    if (input.weather != null) { if (!WEATHERS.includes(input.weather as string)) return fail('bad_weather'); world.weather = input.weather as string; }
    if (!Object.keys(world).length) return fail('nothing_to_set');
    const a = this.adminKv();
    const merged: WorldOverride = { ...(a.world && (a.world.until == null || a.world.until > this.now()) ? a.world : {}), ...world };
    merged.until = input.minutes == null ? null : this.now() + clampMinutes(input.minutes, 60) * 60000; // null: until cleared
    a.world = merged;
    this.adminSave(a);
    this.adminAudit('world.set', merged, ip);
    return { ok: true, state: this.adminPublic() };
  },

  adminClearWorld(this: WorldDO, ip: string): { ok: true; state: AdminPublic } {
    const a = this.adminKv();
    a.world = null;
    this.adminSave(a);
    this.adminAudit('world.clear', {}, ip);
    return { ok: true, state: this.adminPublic() };
  },

  // ---- global fish and the Sea Titan ----
  // The fish are normally placed by the clock. A spawn overrides it for one move period: only this species is out, at one spot.
  schedAt(this: WorldDO, now: number): ReturnType<typeof spotsAt> {
    const base = spotsAt(now, this.cfg.moveMinutes);
    const sp = this.adminKv().spawn;
    if (!sp || sp.until <= now) return base;
    const spots = Object.fromEntries(GLOBAL_SPECIES.map((s) => [s.id, s.id === sp.species ? sp.spot : null]));
    return { ...base, spots, nextMoveAt: sp.until };
  },

  adminSpawnFish(this: WorldDO, speciesId: string, ip: string): Res<{ ok: true; spot: string; spotName: string }> {
    const species = speciesById[speciesId];
    if (!species) return fail('bad_species');
    const row = this.sql.exec<{ left: number }>('SELECT * FROM species WHERE id = ?', species.id).one();
    if (row.left <= 0) this.sql.exec('UPDATE species SET left = total, depleted_at = NULL WHERE id = ?', species.id);
    const spot = SPOTS[Math.floor(Math.random() * SPOTS.length)];
    const a = this.adminKv();
    a.spawn = { species: species.id, spot: spot.id, until: this.now() + this.cfg.moveMinutes * 60000 };
    this.adminSave(a);
    this.addFeed('admin', `${species.name} spotted near ${spot.name}!`);
    this.adminAudit('fish.spawn', { species: species.id, spot: spot.id }, ip);
    return { ok: true, spot: spot.id, spotName: spotById[spot.id].name };
  },

  adminResetCounters(this: WorldDO, ip: string): { ok: true } {
    for (const s of GLOBAL_SPECIES) this.sql.exec('UPDATE species SET left = total, depleted_at = NULL WHERE id = ?', s.id);
    this.addFeed('restock', 'Orcas, Megalodons and Narwhals are back at full numbers.');
    this.adminAudit('fish.reset', {}, ip);
    return { ok: true };
  },

  async adminStartBoss(this: WorldDO, ip: string): Promise<Res<{ ok: true; boss: BossPublic }>> {
    this.settleBoss();
    const boss = this.getBoss();
    if (boss.status === 'active' || boss.status === 'settling') return fail('already_running');
    await this.startBoss();
    this.adminAudit('boss.start', {}, ip);
    return { ok: true, boss: this.bossPublic() };
  },

  adminAnnounce(this: WorldDO, text: unknown, ip: string): Done {
    const clean = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, 140);
    if (clean.length < 2) return fail('bad_text');
    this.addFeed('typed', clean); // the owner's own words: the game shows them as they are
    this.adminAudit('announce', { text: clean }, ip);
    return { ok: true };
  },

  // ---- gifts ----
  // The gift is built and checked here, so the game only ever receives something that can really exist.
  buildGift(this: WorldDO, g: GiftInput | null | undefined): Res<Gift, { reason?: string }> {
    if (!g || typeof g !== 'object') return fail('bad_gift');
    switch (g.kind) {
      case 'money': return Number.isInteger(g.amount) && (g.amount as number) >= 1 && (g.amount as number) <= GIFT_LIMITS.money ? { kind: 'money', amount: g.amount as number } : fail('bad_amount');
      case 'xp': return Number.isInteger(g.amount) && (g.amount as number) >= 1 && (g.amount as number) <= GIFT_LIMITS.xp ? { kind: 'xp', amount: g.amount as number } : fail('bad_amount');
      case 'rod': return rodIds.has(g.rodId as string) ? { kind: 'rod', rodId: g.rodId as string } : fail('bad_rod');
      case 'relic': return relicIds.has(g.relicId as string) && Number.isInteger(g.count) && (g.count as number) >= 1 && (g.count as number) <= GIFT_LIMITS.relicCount ? { kind: 'relic', relicId: g.relicId as string, count: g.count as number } : fail('bad_relic');
      case 'enchant': return enchantIds.has(g.enchantId as string) ? { kind: 'enchant', enchantId: g.enchantId as string } : fail('bad_enchant');
      case 'fish': {
        const f = fishById[g.fishId as string];
        if (!f) return fail('bad_fish');
        const [min, max] = f.kg;
        const size = (g.size ?? null) as Gift['size'] & (string | null);
        // with no weight given, pick one that matches the size (the top 1% is Colossal, the next 9% Giant, the bottom 10% Tiny)
        const u = { tiny: 0.05, giant: 0.95, colossal: 0.995 }[size as string] ?? 0.5;
        const kg = typeof g.kg === 'number' ? g.kg : Math.round((min + (max - min) * Math.pow(u, balance.weight.skew)) * 100) / 100;
        const mutations: string[] = Array.isArray(g.mutations) ? g.mutations : [];
        // a gift may be a rare combination a rod could not roll, but the species, weight and mutations must be real
        const v = validateCatch({ fishId: f.id, kg, size: f.secret ? null : size, mutations: f.secret ? [] : mutations, rod: 'rusty', ...{} });
        if (!v.ok && v.reason !== 'mutations') return fail('bad_fish', { reason: v.reason });
        return { kind: 'fish', fishId: f.id, kg: Math.round(kg * 100) / 100, size: f.secret ? null : size, mutations: f.secret ? [] : mutations.slice(0, 5) };
      }
      default: return fail('bad_kind');
    }
  },

  adminCreateGift(this: WorldDO, { target, player, gift, note, registered = [] }: NewGift, ip: string): Res<{ ok: true; id: number; recipients: number | null }, { reason?: string }> {
    const payload = this.buildGift(gift as GiftInput | null | undefined);
    if (payload.error) return payload;
    let ids: string[] | null = null;
    if (payload.kind === 'rod' && giftRodIds.has(payload.rodId!)) return fail('gift_rod'); // players get it from the New Year gift; an old open game would not know this rod
    if (payload.kind === 'rod' && adminRodIds.has(payload.rodId!) && (target !== 'player' || !player || player !== this.adminOwner())) return fail('owner_only');
    if (target === 'online') {
      ids = this.onlinePlayers().map((p) => p.id);
      if (!ids.length) return fail('nobody_online');
    } else if (target === 'player') {
      if (typeof player !== 'string' || !/^[A-Z2-7]{12}$/.test(player)) return fail('bad_player');
      ids = [player];
    } else if (target !== 'everyone') return fail('bad_target');
    const text = String(note ?? '').replace(/\s+/g, ' ').trim().slice(0, 100);
    this.sql.exec('INSERT INTO gifts (ts, kind, ids, payload, note) VALUES (?, ?, ?, ?, ?)', Date.now(), payload.kind, ids ? JSON.stringify(ids) : null, JSON.stringify(payload), text);
    const id = this.sql.exec<{ id: number }>('SELECT MAX(id) AS id FROM gifts').one().id;
    const a = this.adminKv();
    a.giftRev += 1;
    this.adminSave(a);
    this.adminAudit('gift', { id, target, player: target === 'player' ? player : undefined, recipients: ids ? ids.length : 'everyone', payload }, ip);
    if (target === 'online') this.maybeConsolation(ip, this.now() + GIFT_SHOW_WINDOW_MS, registered);
    return { ok: true, id, recipients: ids ? ids.length : null };
  },

  // The thank-you is ONLY for players who were not online while Itz's panel event ran: when they come back they get a small money gift.
  // Anyone who checks in while the show is on (its "window": from the first event until the last one ends or is stopped) saw it,
  // so they are marked as having already collected it and never see it. One thank-you per show (a new one only after the cooldown).
  // Only panel actions call this, so natural game events (a meteor shower, a Blood Moon) never pay it.
  maybeConsolation(this: WorldDO, ip: string, windowEnd: number, registered: string[] = []): boolean {
    const now = this.now();
    const show = this.kvGet<Show>('show', null); // { giftId, startedAt, until }
    if (show && now - show.startedAt < this.cfg.consolationCooldownHours * 3600000) {
      if (windowEnd > show.until) this.kvSet('show', { ...show, until: windowEnd }); // the same show carries on: its window grows
      return false;
    }
    const payload = { kind: 'money', amount: this.cfg.consolationAmount };
    // only players who already exist and are NOT online right now can ever collect it (new accounts made afterwards cannot farm it)
    const here = new Set(this.onlinePlayers().map((p) => p.id));
    const ids = registered.filter((id) => !here.has(id)).slice(0, 5000);
    this.sql.exec('INSERT INTO gifts (ts, kind, ids, payload, note) VALUES (?, ?, ?, ?, ?)', Date.now(), 'money', JSON.stringify(ids), JSON.stringify(payload), CONSOLATION_NOTE);
    const giftId = this.sql.exec<{ id: number }>('SELECT MAX(id) AS id FROM gifts').one().id;
    this.kvSet('show', { giftId, startedAt: now, until: windowEnd });
    const a = this.adminKv();
    a.giftRev += 1;
    this.adminSave(a);
    this.adminAudit('consolation', { amount: payload.amount, giftId }, ip);
    return true;
  },

  // After Stop, the show lasts only as long as what is still running: arriving later means the whole event was missed.
  closeShow(this: WorldDO, events: { endsAt: number }[]): void {
    const show = this.kvGet<Show>('show', null);
    if (!show) return;
    const until = Math.max(this.now(), ...events.map((e) => e.endsAt));
    if (until < show.until) this.kvSet('show', { ...show, until });
  },

  // One-off repair: a thank-you made by the first version was open to everyone, including accounts made afterwards. This closes it to the
  // players registered right now (the ones who exist and have not collected it yet keep it).
  freezeLegacyConsolation(this: WorldDO, registered: string[], ip: string): { ok: true } {
    const res = this.sql.exec("UPDATE gifts SET ids = ? WHERE ids IS NULL AND kind = 'money' AND note = 'A thank-you for the live event from Itz'", JSON.stringify(registered.slice(0, 5000)));
    this.adminAudit('consolation.freeze', { rows: res.rowsWritten ?? 0, players: registered.length }, ip);
    return { ok: true };
  },

  eligible(this: WorldDO, row: { ts: number; ids: string | null }, player: string): boolean {
    if (Date.now() - row.ts > GIFT_TTL_MS) return false;
    if (row.ids == null) return true;
    return JSON.parse(row.ids).includes(player);
  },

  // Gifts waiting for this player: what they are, not the contents (those come with the claim).
  giftsFor(this: WorldDO, player: string): { id: number; kind: string; note: string }[] {
    const claimed = new Set(this.sql.exec<{ gift: number }>('SELECT gift FROM gift_claims WHERE player = ?', player).toArray().map((r) => r.gift));
    return this.sql.exec<Omit<GiftRow, 'payload'>>('SELECT id, ts, kind, ids, note FROM gifts WHERE ts > ? AND (ids IS NULL OR ids LIKE ?) ORDER BY id DESC LIMIT 100', Date.now() - GIFT_TTL_MS, `%"${player}"%`).toArray()
      .filter((r) => !claimed.has(r.id) && this.eligible(r, player)).map((r) => ({ id: r.id, kind: r.kind, note: r.note }));
  },

  claimGift(this: WorldDO, player: string, id: number): Res<{ ok: true; gift: Gift }> {
    const row = this.sql.exec<Pick<GiftRow, 'id' | 'ts' | 'ids' | 'payload'>>('SELECT id, ts, ids, payload FROM gifts WHERE id = ?', id).toArray()[0];
    if (!row || !this.eligible(row, player)) return fail('no_such_gift');
    const done = this.sql.exec('SELECT 1 FROM gift_claims WHERE gift = ? AND player = ?', id, player).toArray().length;
    if (done) return fail('already_claimed');
    this.sql.exec('INSERT INTO gift_claims (gift, player) VALUES (?, ?)', id, player);
    return { ok: true, gift: JSON.parse(row.payload) };
  },

  // ---- gifts between friends (the Friendship Rod) ----
  // The Worker has already checked the fish and the link. Here the daily limits are enforced and the copy is delivered through the gift system.
  // Limits (UTC days): friendGiftsPerFriendPerDay gifts from one player to one friend in total (Mythic included), friendMythicPerDay Mythic gifts per sender,
  // and no faster than friendGiftMinIntervalMs.
  friendGift(this: WorldDO, sender: string, senderName: string, receiver: string, claim: Claim, tier: number): Res<{ ok: true; sentToday: number }, { retryMs?: number }> {
    const wait = this.tooSoon(`fg:${sender}`, this.cfg.friendGiftMinIntervalMs);
    if (wait) return { error: 'too_fast', retryMs: wait };
    const since = dayStart(this.now());
    const pair = this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM friend_gifts WHERE sender = ? AND receiver = ? AND ts >= ?', sender, receiver, since).one().n;
    if (pair >= this.cfg.friendGiftsPerFriendPerDay) return { error: 'friend_cap' };
    if (tier === MYTHIC_TIER) {
      const mythic = this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM friend_gifts WHERE sender = ? AND tier = ? AND ts >= ?', sender, MYTHIC_TIER, since).one().n;
      if (mythic >= this.cfg.friendMythicPerDay) return { error: 'mythic_cap' };
    }
    this.sql.exec('INSERT INTO friend_gifts (ts, sender, receiver, tier) VALUES (?, ?, ?, ?)', this.now(), sender, receiver, tier);
    const payload = { kind: 'fish', fishId: claim.fishId, kg: claim.kg, size: claim.size ?? null, mutations: claim.mutations ?? [], from: senderName };
    this.sql.exec('INSERT INTO gifts (ts, kind, ids, payload, note) VALUES (?, ?, ?, ?, ?)', Date.now(), 'fish', JSON.stringify([receiver]), JSON.stringify(payload), '');
    const last = this.sql.exec<{ id: number }>('SELECT MAX(id) AS id FROM friend_gifts').one().id;
    if (last % 100 === 0) this.sql.exec('DELETE FROM friend_gifts WHERE ts < ?', since - 3 * 86400000);
    return { ok: true, sentToday: pair + 1 };
  },

  // ---- who is playing ----
  ping(this: WorldDO, player: string, name: string, level: number | null, loc: string | null = null): { ok: true; admin: AdminPublic; gifts: { id: number; kind: string; note: string }[] } {
    this.tick();
    // checking in while a show is on means seeing it: no thank-you for this player (they are marked as having collected it)
    const show = this.kvGet<Show>('show', null);
    if (show && this.now() < show.until) this.sql.exec('INSERT OR IGNORE INTO gift_claims (gift, player) VALUES (?, ?)', show.giftId, player);
    const now = Date.now();
    this.presence.set(player, { name, level: Number.isInteger(level) ? level : null, loc, at: now });
    if (this.presence.size > 2000) for (const [k, v] of this.presence) if (now - v.at > 10 * 60000) this.presence.delete(k);
    return { ok: true, admin: this.adminPublic(), gifts: this.giftsFor(player) };
  },

  onlinePlayers(this: WorldDO): OnlinePlayer[] {
    const cut = Date.now() - PRESENCE_MS;
    return [...this.presence.entries()].filter(([, v]) => v.at >= cut).map(([id, v]) => ({ id, name: v.name, level: v.level, loc: v.loc, seenSecondsAgo: Math.round((Date.now() - v.at) / 1000) }));
  },

  adminOverview(this: WorldDO, flagged: FlaggedPlayer[] = []): AdminOverview {
    const flaggedSet = new Set(flagged.map((f) => f.id));
    const state = this.getState();
    const online = this.onlinePlayers().map((p) => ({ ...p, flagged: flaggedSet.has(p.id) }));
    const used = this.usage.day === Math.floor(Date.now() / DAY) ? this.usage.n : 0;
    return {
      serverTime: this.now(),
      online, flagged,
      admin: this.adminPublic(),
      spawn: (() => { const sp = this.adminKv().spawn; return sp && sp.until > this.now() ? sp : null; })(),
      species: state.species, boss: state.boss, wake: state.wake,
      xmas: this.xmasOverview(),
      owner: this.adminOwner(),
      nullb: this.nullOverview(),
      usage: { requestsToday: used, freeDaily: FREE_DAILY_REQUESTS, share: used / FREE_DAILY_REQUESTS, high: used / FREE_DAILY_REQUESTS >= 0.6, note: 'An estimate from the World object only; the Cloudflare dashboard has the exact numbers.' },
    };
  },
};
