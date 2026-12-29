import { DurableObject } from 'cloudflare:workers';
import { readConfig } from '../../shared/config.ts';
import { GLOBAL_SPECIES, speciesById, spotsAt, spotById, announce } from '../../shared/world.ts';
import { fishById } from '../../src/data/fish.ts';
import { resolveFinalCredit, planRewards } from '../../shared/boss.ts';
import { adminMethods } from './admin-state.ts';
import { xmasMethods } from './xmas-state.ts';
import { nullMethods } from './null-state.ts';
import { newyearMethods } from './newyear-state.ts';
import type { Config } from '../../shared/config.ts';
import type { Rng } from '../../shared/types.ts';
import type { Env, Res } from './util.ts';
import type { Presence } from './admin-state.ts';

type SpeciesRow = { id: string; total: number; left: number; depleted_at: number | null };
type HookRow = { token: string; player: string; species: string; spot: string; issued_at: number; expires_at: number; used: number };
type FeedRow = { id: number; ts: number; kind: string; text: string };
type Species = (typeof GLOBAL_SPECIES)[number];
type Wake = { value: number; cooldownUntil: number };
type Winner = { player: string; name: string; total: number };
type Boss = {
  status: 'idle' | 'active' | 'settling' | 'defeated' | 'escaped'; cycle: number; hp: number; maxHp: number; startedAt: number; endsAt: number;
  finalWindowEnd: number; candidates: string[]; recent?: { player: string; at: number }[]; winners: Winner[]; endedAt: number | null;
};
export type BossPublic = {
  status: Boss['status']; cycle: number; hp: number; maxHp: number; startedAt: number; endsAt: number;
  winners: { name: string; damage: number }[]; endedAt: number | null; top: { name: string; damage: number }[]; joined: number;
};
export type WakePublic = { value: number; capacity: number; cooldownUntil: number };
export type SpeciesState = { id: string; name: string; plural: string; total: number; left: number; gone: boolean; spot: string | null; spotName: string | null; nextMoveAt: number };
type Mixins = typeof adminMethods & typeof xmasMethods & typeof nullMethods & typeof newyearMethods;

// The methods in the other files are part of the class (see Object.assign at the end).
export interface WorldDO extends Mixins {}

// The shared world: how many global fish are left, where they are, the announcement feed.
// Everything that must be exact (counters, hooks, feed) lives in SQLite. Pacing counters live in memory
// on purpose: they are only a speed bump, and keeping them out of storage saves free-plan writes.
// A Saturday at 00:00 Moscow time (UTC+3, no daylight saving): 1970-01-03 00:00 MSK = 1970-01-02 21:00 UTC.
const SATURDAY_MSK = (24 + 21) * 3600000;
const WEEK_MS = 7 * 24 * 3600000;

export class WorldDO extends DurableObject<Env> {
  declare env: Env;
  declare cfg: Config;
  declare sql: SqlStorage;
  declare pace: Map<string, number>;
  declare credits: Map<string, { credit: number; at: number }>;
  declare offset: number;
  declare presence: Map<string, Presence>; // set up by initAdmin
  declare usage: { day: number; n: number; dirty: number };
  declare rng?: Rng;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.env = env;
    this.cfg = readConfig(env);
    this.sql = ctx.storage.sql;
    this.pace = new Map();
    this.credits = new Map(); // token buckets for wake reports and boss strikes
    this.offset = 0; // test-only clock shift, see dev methods
    ctx.blockConcurrencyWhile(async () => {
      this.initSchema();
      if (env.ALLOW_TEST_HOOKS === 'true') this.offset = Number(this.kvGet('dev_offset', 0)) || 0;
    });
  }

  now() { return Date.now() + this.offset; }

  initSchema() {
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS species (id TEXT PRIMARY KEY, total INTEGER NOT NULL, left INTEGER NOT NULL, depleted_at INTEGER);
      CREATE TABLE IF NOT EXISTS hooks (token TEXT PRIMARY KEY, player TEXT NOT NULL, species TEXT NOT NULL, spot TEXT NOT NULL,
        issued_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0);
      CREATE INDEX IF NOT EXISTS hooks_player ON hooks(player);
      CREATE TABLE IF NOT EXISTS catches (player TEXT NOT NULL, species TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (player, species));
      CREATE TABLE IF NOT EXISTS feed (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, kind TEXT NOT NULL, text TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS agonoic (player TEXT NOT NULL, day INTEGER NOT NULL, n INTEGER NOT NULL, last_at INTEGER NOT NULL, PRIMARY KEY (player, day));
      CREATE TABLE IF NOT EXISTS boss_damage (cycle INTEGER NOT NULL, player TEXT NOT NULL, name TEXT NOT NULL, damage INTEGER NOT NULL, strikes INTEGER NOT NULL, PRIMARY KEY (cycle, player));
      CREATE TABLE IF NOT EXISTS boss_rewards (cycle INTEGER NOT NULL, player TEXT NOT NULL, reward TEXT NOT NULL, claimed INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (cycle, player));
    `);
    for (const s of GLOBAL_SPECIES) {
      this.sql.exec('INSERT OR IGNORE INTO species (id, total, left) VALUES (?, ?, ?)', s.id, s.total, s.total);
    }
    this.initAdmin();
    this.initXmas();
    this.initNewyear();
    this.resetWakeOnce();
  }

  kvGet<T>(k: string, fallback?: null): T | null;
  kvGet<T>(k: string, fallback: T): T;
  kvGet(k: string, fallback: unknown = null): unknown {
    const row = this.sql.exec<{ v: string }>('SELECT v FROM kv WHERE k = ?', k).toArray()[0];
    return row ? JSON.parse(row.v) : fallback;
  }

  kvSet(k: string, v: unknown) {
    this.sql.exec('INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v', k, JSON.stringify(v));
  }

  // ---- pacing in memory ----
  tooSoon(key: string, minMs: number) {
    const now = this.now();
    const last = this.pace.get(key) ?? 0;
    if (now - last < minMs) return Math.ceil(minMs - (now - last));
    this.pace.set(key, now);
    if (this.pace.size > 4000) for (const [k, t] of this.pace) if (now - t > 600000) this.pace.delete(k);
    return 0;
  }

  addFeed(kind: string, text: string) {
    this.sql.exec('INSERT INTO feed (ts, kind, text) VALUES (?, ?, ?)', this.now(), kind, text);
    const last = this.sql.exec<{ id: number }>('SELECT MAX(id) AS id FROM feed').one().id;
    if (last % 20 === 0) this.sql.exec('DELETE FROM feed WHERE id <= ?', last - this.cfg.feedKeep);
  }

  // ---- reading the world ----
  speciesRows() {
    return Object.fromEntries(this.sql.exec<SpeciesRow>('SELECT * FROM species').toArray().map((r) => [r.id, r]));
  }

  getState(hide: string[] = []) {
    this.tick();
    this.maybeRestock();
    const now = this.now();
    const sched = this.schedAt(now);
    const rows = this.speciesRows();
    const restockAt = this.kvGet<number>('restock_at', null);
    return {
      serverTime: now,
      species: GLOBAL_SPECIES.map((s) => {
        const r = rows[s.id];
        const gone = r.left <= 0;
        const spot = gone ? null : sched.spots[s.id];
        return { id: s.id, name: s.name, plural: s.plural, total: r.total, left: r.left, gone, spot, spotName: spot ? spotById[spot].name : null, nextMoveAt: sched.nextMoveAt };
      }),
      wake: this.wakePublic(),
      boss: this.bossPublic(hide),
      admin: this.adminPublic(),
      zeroBehavior: this.cfg.zeroBehavior,
      restockAt: this.cfg.zeroBehavior === 'restock' ? restockAt : null,
      feed: this.recentFeed(8),
    };
  }

  recentFeed(limit: number, before: number | null = null) {
    const rows = before
      ? this.sql.exec<FeedRow>('SELECT id, ts, kind, text FROM feed WHERE id < ? ORDER BY id DESC LIMIT ?', before, limit).toArray()
      : this.sql.exec<FeedRow>('SELECT id, ts, kind, text FROM feed ORDER BY id DESC LIMIT ?', limit).toArray();
    return rows;
  }

  getFeed(before: number | null, limit: number) {
    return { feed: this.recentFeed(Math.min(Math.max(limit, 1), 50), before) };
  }

  // ---- global fish: the server decides whether a cast hooks one ----
  hookRoll(player: string, spot: string): Res<{ hook: { token: string; speciesId: string; expiresAt: number; minCatchMs: number } | null; reason?: string }, { retryMs?: number }> {
    const wait = this.tooSoon(`cast:${player}`, this.cfg.castMinIntervalMs);
    if (wait) return { error: 'too_fast', retryMs: wait };
    this.maybeRestock();
    const now = this.now();
    const sched = this.schedAt(now);
    const rows = this.speciesRows();
    const here = GLOBAL_SPECIES.filter((s) => rows[s.id].left > 0 && sched.spots[s.id] === spot);
    if (!here.length) return { hook: null, reason: 'nothing_here' };
    if (Math.random() >= this.cfg.hookChance) return { hook: null, reason: 'no_bite' };
    const species = here[Math.floor(Math.random() * here.length)];
    const token = crypto.randomUUID();
    const expiresAt = now + this.cfg.hookExpireMs;
    this.ctx.storage.transactionSync(() => {
      this.sql.exec('DELETE FROM hooks WHERE player = ? OR expires_at < ?', player, now - 3600000); // one live hook per player
      this.sql.exec('INSERT INTO hooks (token, player, species, spot, issued_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)', token, player, species.id, spot, now, expiresAt);
    });
    return { hook: { token, speciesId: species.id, expiresAt, minCatchMs: this.cfg.minCatchMs } };
  }

  cancelHook(player: string, token: string) {
    this.sql.exec('DELETE FROM hooks WHERE token = ? AND player = ? AND used = 0', token, player);
    return { ok: true };
  }

  // The catch is only real once the server says so. All checks and the counter change happen in one
  // synchronous transaction, so two players landing the last fish at once cannot both get it.
  async claimCatch(player: string, name: string, token: string): Promise<Res<{ ok: true; speciesId: string; left: number; total: number }, { retryMs?: number }>> {
    const now = this.now();
    const out = this.ctx.storage.transactionSync((): Res<{ ok: true; speciesId: string; left: number; total: number }, { retryMs?: number }> => {
      const h = this.sql.exec<HookRow>('SELECT * FROM hooks WHERE token = ?', token).toArray()[0];
      if (!h || h.player !== player) return { error: 'bad_token' };
      if (h.used) return { error: 'used' };
      if (now > h.expires_at) { this.sql.exec('DELETE FROM hooks WHERE token = ?', token); return { error: 'expired' }; }
      if (now - h.issued_at < this.cfg.minCatchMs) return { error: 'too_fast', retryMs: this.cfg.minCatchMs - (now - h.issued_at) };
      const sp = this.sql.exec<SpeciesRow>('SELECT * FROM species WHERE id = ?', h.species).one();
      if (sp.left <= 0) { this.sql.exec('UPDATE hooks SET used = 1 WHERE token = ?', token); return { error: 'gone' }; }
      const mine = this.sql.exec<{ n: number }>('SELECT n FROM catches WHERE player = ? AND species = ?', player, h.species).toArray()[0]?.n ?? 0;
      if (mine >= this.cfg.maxPerPlayerPerSpecies) { this.sql.exec('UPDATE hooks SET used = 1 WHERE token = ?', token); return { error: 'limit' }; }
      const left = sp.left - 1;
      this.sql.exec('UPDATE species SET left = ?, depleted_at = ? WHERE id = ?', left, left === 0 ? now : null, h.species);
      this.sql.exec('INSERT INTO catches (player, species, n) VALUES (?, ?, 1) ON CONFLICT(player, species) DO UPDATE SET n = n + 1', player, h.species);
      this.sql.exec('UPDATE hooks SET used = 1 WHERE token = ?', token);
      const species = speciesById[h.species];
      this.addFeed('global', left === 0 ? announce.lastOne(name, species) : announce.globalCatch(name, species, left));
      return { ok: true, speciesId: h.species, left, total: sp.total };
    });
    if (out.ok && out.left === 0) await this.onDepleted(out.speciesId!);
    return out;
  }

  // ---- weekly reset ----
  // Every Saturday at 00:00 Moscow time (21:00 UTC on Friday) every global species is refilled to its full count.
  // A species that runs out stays gone until then. Checked whenever the state is read, so it needs no timer.
  async onDepleted(_speciesId?: string) {}

  maybeRestock() {
    if (this.cfg.zeroBehavior !== 'restock') return;
    const week = Math.floor((this.now() - SATURDAY_MSK) / WEEK_MS);
    const done = this.kvGet<number>('reset_week', null);
    if (done === week) return;
    this.kvSet('reset_week', week);
    if (done == null) return; // first run on a fresh server: nothing to reset yet
    this.sql.exec('DELETE FROM catches'); // the limit per player starts again with the sea
    let n = 0;
    for (const sp of GLOBAL_SPECIES) {
      const row = this.sql.exec<SpeciesRow>('SELECT * FROM species WHERE id = ?', sp.id).one();
      if (row.left < row.total) { this.sql.exec('UPDATE species SET left = total, depleted_at = NULL WHERE id = ?', sp.id); n++; }
    }
    if (n) this.addFeed('restock', 'The weekly reset: Orcas, Megalodons and Narwhals are back at full numbers.');
  }

  restockOne(species: Species, amount: number) {
    const row = this.sql.exec<SpeciesRow>('SELECT * FROM species WHERE id = ?', species.id).one();
    if (row.left > 0) return;
    const n = Math.max(1, Math.min(row.total, amount));
    this.sql.exec('UPDATE species SET left = ?, depleted_at = NULL WHERE id = ?', n, species.id);
    this.addFeed('restock', announce.restock(species, n));
  }

  // Manual restock (an admin route). Only brings back species that are gone.
  restock(speciesId: string | null, amount: number | null) {
    const list = speciesId ? [speciesById[speciesId]].filter(Boolean) : GLOBAL_SPECIES;
    if (!list.length) return { error: 'bad_species' };
    for (const s of list) this.restockOne(s, amount ?? s.total);
    return { ok: true, species: this.getState().species };
  }

  // ---- rare catches reported by the game ----
  // The server cannot see how a catch was rolled, so it only announces after basic checks.
  reportRare(player: string, name: string, report: { kind: string; fishId: string }) {
    if (report.kind !== 'agonoic' && report.kind !== 'secret') return { error: 'bad_kind' };
    const f = fishById[report.fishId];
    if (!f) return { error: 'bad_fish' };
    if (report.kind === 'secret' && !f.secret) return { error: 'bad_fish' };
    const now = this.now();
    const day = Math.floor(now / 86400000);
    const row = this.sql.exec<{ n: number; last_at: number }>('SELECT n, last_at FROM agonoic WHERE player = ? AND day = ?', player, day).toArray()[0];
    if (row && row.n >= this.cfg.agonoicPerDay) return { error: 'limit' };
    if (row && now - row.last_at < this.cfg.agonoicMinIntervalMs) return { error: 'too_fast' };
    this.sql.exec('INSERT INTO agonoic (player, day, n, last_at) VALUES (?, ?, 1, ?) ON CONFLICT(player, day) DO UPDATE SET n = n + 1, last_at = excluded.last_at', player, day, now);
    this.addFeed('rare', report.kind === 'secret' ? announce.secret(name, f.name) : announce.agonoic(name, f.name));
    return { ok: true };
  }

  // ================= the wake meter and the Sea Titan =================
  // Every catch by every player fills the wake meter. When it is full the Titan wakes and everyone can fight it.
  getWake(): Wake { return this.kvGet<Wake>('wake', { value: 0, cooldownUntil: 0 }); }

  getBoss(): Boss { return this.kvGet<Boss>('boss', { status: 'idle', cycle: 0, hp: 0, maxHp: this.cfg.bossHp, startedAt: 0, endsAt: 0, finalWindowEnd: 0, candidates: [], winners: [], endedAt: null }); }

  // A token bucket in memory: n units cost n * intervalMs of waiting, with a burst up to max.
  takeCredit(key: string, n: number, intervalMs: number, max: number, initial = 1): Res<{ ok: true }, { ok?: false; retryMs?: number }> | { ok: false; retryMs: number; error?: undefined } {
    const now = this.now();
    const b = this.credits.get(key) ?? { credit: initial, at: now };
    b.credit = Math.min(max, b.credit + Math.max(0, now - b.at) / intervalMs);
    b.at = now;
    this.credits.set(key, b);
    if (b.credit < n) return { ok: false, retryMs: Math.ceil((n - b.credit) * intervalMs) };
    b.credit -= n;
    if (this.credits.size > 4000) for (const [k, v] of this.credits) if (now - v.at > 600000) this.credits.delete(k);
    return { ok: true };
  }

  // The meter was past its new, lower limit when that limit arrived. It starts from zero once, so players wake the Titan themselves.
  resetWakeOnce() {
    if (this.kvGet('wake_reset', null) === 'ny2026') return;
    this.kvSet('wake', { ...this.getWake(), value: 0 });
    this.kvSet('wake_reset', 'ny2026');
  }

  // The Titan is as strong as the group that woke it: this much health for everyone active in the last minutes.
  bossHealth() {
    const cut = Date.now() - this.cfg.bossActiveMinutes * 60000; // presence is kept in real time
    const n = [...this.presence.values()].filter((p) => p.at >= cut).length;
    return Math.max(this.cfg.bossHpPerPlayer, Math.min(this.cfg.bossHp, n * this.cfg.bossHpPerPlayer));
  }

  wakePublic(): WakePublic {
    const wake = this.getWake();
    return { value: wake.value, capacity: this.cfg.wakeCapacity, cooldownUntil: wake.cooldownUntil };
  }

  bossPublic(hide: string[] = []): BossPublic {
    this.settleBoss();
    const boss = this.getBoss();
    const hidden = new Set(hide);
    const top = this.sql.exec<{ player: string; name: string; damage: number }>('SELECT player, name, damage FROM boss_damage WHERE cycle = ? ORDER BY damage DESC, name LIMIT ?', boss.cycle, 5 + hidden.size).toArray()
      .filter((r) => !hidden.has(r.player)).slice(0, 5).map((r) => ({ name: r.name, damage: r.damage })); // flagged players never show on the board
    const joined = this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM boss_damage WHERE cycle = ?', boss.cycle).one().n;
    return {
      status: boss.status, cycle: boss.cycle, hp: Math.max(0, boss.hp), maxHp: boss.maxHp, startedAt: boss.startedAt, endsAt: boss.endsAt,
      winners: boss.winners.map((x) => ({ name: x.name, damage: x.total })), endedAt: boss.endedAt, top, joined,
    };
  }

  getBossPublic(hide: string[] = []) { return this.bossPublic(hide); }

  async addWake(player: string, n: number): Promise<Res<{ ok: true; ignored?: boolean; value: number; capacity: number }, { retryMs?: number }>> {
    const credit = this.takeCredit(`wake:${player}`, n, this.cfg.wakeMinCatchMs, this.cfg.wakeMaxBatch, 5);
    if (!credit.ok) return { error: 'too_fast', retryMs: credit.retryMs };
    this.settleBoss();
    const boss = this.getBoss();
    const wake = this.getWake();
    const now = this.now();
    const capacity = this.cfg.wakeCapacity;
    if (boss.status === 'active' || boss.status === 'settling' || now < wake.cooldownUntil) return { ok: true, ignored: true, value: wake.value, capacity };
    wake.value = Math.min(capacity, wake.value + n);
    this.kvSet('wake', wake);
    if (wake.value >= capacity) await this.startBoss();
    return { ok: true, value: wake.value, capacity };
  }

  async startBoss() {
    const boss = this.getBoss();
    const now = this.now();
    const endsAt = now + this.cfg.bossDurationMinutes * 60000;
    const hp = this.bossHealth();
    this.kvSet('boss', { status: 'active', cycle: boss.cycle + 1, hp, maxHp: hp, startedAt: now, endsAt, finalWindowEnd: 0, candidates: [], recent: [], winners: [], endedAt: null });
    this.addFeed('boss', announce.bossAwake());
    await this.armAlarm(endsAt);
  }

  // A strike is only believed if enough time has passed since the player's last one.
  async bossHit(player: string, name: string, n: number): Promise<Res<{ ok: true; hp: number; maxHp: number; myDamage: number; status: Boss['status'] }, { retryMs?: number; status?: Boss['status'] }>> {
    this.settleBoss();
    const now = this.now();
    let boss = this.getBoss();
    if (boss.status !== 'active' && !(boss.status === 'settling' && now <= boss.finalWindowEnd)) return { error: 'not_active', status: boss.status };
    const credit = this.takeCredit(`strike:${player}:${boss.cycle}`, n, this.cfg.bossMinStrikeMs, this.cfg.bossMaxStrikesPerHit, 1);
    if (!credit.ok) return { error: 'too_fast', retryMs: credit.retryMs };
    const damage = n * this.cfg.bossDamagePerStrike;
    const settling = this.ctx.storage.transactionSync(() => {
      this.sql.exec('INSERT INTO boss_damage (cycle, player, name, damage, strikes) VALUES (?, ?, ?, ?, ?) ON CONFLICT(cycle, player) DO UPDATE SET damage = damage + excluded.damage, strikes = strikes + excluded.strikes, name = excluded.name', boss.cycle, player, name, damage, n);
      boss = this.getBoss();
      boss.hp -= damage;
      // Strikes within the final window of each other count as "at the same time", so remember recent ones.
      const windowMs = this.cfg.bossFinalWindowMs;
      boss.recent = [...(boss.recent ?? []).filter((r) => now - r.at <= windowMs), { player, at: now }];
      let lethal = false;
      if (boss.status === 'active' && boss.hp <= 0) {
        // The last blow. Anyone who struck within the window before it, or strikes within the window after it, is a candidate.
        boss.status = 'settling';
        boss.finalWindowEnd = now + windowMs;
        boss.candidates = [...new Set([...boss.recent.map((r) => r.player)])];
        lethal = true;
      } else if (boss.status === 'settling' && !boss.candidates.includes(player)) {
        boss.candidates.push(player);
      }
      this.kvSet('boss', boss); // same transaction as the damage row, so the two can never disagree
      return lethal;
    });
    if (settling) await this.armAlarm(boss.finalWindowEnd + 50);
    const mine = this.sql.exec<{ damage: number }>('SELECT damage FROM boss_damage WHERE cycle = ? AND player = ?', boss.cycle, player).one().damage;
    return { ok: true, hp: Math.max(0, boss.hp), maxHp: boss.maxHp, myDamage: mine, status: boss.status };
  }

  // Closes a fight whose time has come: the final-blow window ended, or the Titan ran out the clock.
  settleBoss() {
    const boss = this.getBoss();
    const now = this.now();
    if (boss.status === 'settling' && now >= boss.finalWindowEnd) this.finishBoss(boss, false);
    else if (boss.status === 'active' && now >= boss.endsAt) this.finishBoss(boss, true);
  }

  finishBoss(boss: Boss, escaped: boolean) {
    const now = this.now();
    const participants = this.sql.exec<{ player: string; name: string; damage: number }>('SELECT player, name, damage FROM boss_damage WHERE cycle = ? AND damage > 0', boss.cycle).toArray();
    const byPlayer = Object.fromEntries(participants.map((p) => [p.player, p]));
    // Who lands the final blow: among the strikes inside the window, the most total damage wins; an exact tie names everyone tied.
    const winners = escaped ? [] : resolveFinalCredit(boss.candidates.filter((id) => byPlayer[id]).map((id) => ({ player: id, name: byPlayer[id].name, total: byPlayer[id].damage })));
    const rewards = planRewards(participants, winners, this.cfg, { escaped });
    this.ctx.storage.transactionSync(() => {
      for (const [player, reward] of Object.entries(rewards)) {
        this.sql.exec('INSERT OR REPLACE INTO boss_rewards (cycle, player, reward, claimed) VALUES (?, ?, ?, 0)', boss.cycle, player, JSON.stringify(reward));
      }
      this.kvSet('boss', { ...boss, status: escaped ? 'escaped' : 'defeated', winners, endedAt: now, candidates: [], recent: [] });
      this.kvSet('wake', { value: 0, cooldownUntil: now + this.cfg.bossCooldownMinutes * 60000 });
      this.addFeed('boss', escaped ? announce.bossEscaped() : announce.bossDefeated(winners.map((x) => x.name)));
    });
  }

  bossMe(player: string) {
    this.settleBoss();
    const boss = this.getBoss();
    const mine = this.sql.exec<{ damage: number; strikes: number }>('SELECT damage, strikes FROM boss_damage WHERE cycle = ? AND player = ?', boss.cycle, player).toArray()[0];
    const r = this.sql.exec<{ cycle: number; reward: string; claimed: number }>('SELECT cycle, reward, claimed FROM boss_rewards WHERE player = ? AND claimed = 0 ORDER BY cycle DESC LIMIT 1', player).toArray()[0];
    return {
      myDamage: mine?.damage ?? 0, myStrikes: mine?.strikes ?? 0, cycle: boss.cycle,
      reward: r ? { cycle: r.cycle, ...JSON.parse(r.reward) } : null,
    };
  }

  bossClaim(player: string, cycle: number) {
    const r = this.sql.exec<{ reward: string; claimed: number }>('SELECT reward, claimed FROM boss_rewards WHERE cycle = ? AND player = ?', cycle, player).toArray()[0];
    if (!r) return { error: 'no_reward' };
    if (r.claimed) return { error: 'claimed' };
    this.sql.exec('UPDATE boss_rewards SET claimed = 1 WHERE cycle = ? AND player = ?', cycle, player);
    return { ok: true, cycle, reward: JSON.parse(r.reward) };
  }

  // ---- alarm: one per object, shared by everything that needs a timer ----
  async armAlarm(at: number) {
    const cur = await this.ctx.storage.getAlarm();
    if (cur === null || at < cur) await this.ctx.storage.setAlarm(at);
  }

  async alarm() {
    this.maybeRestock();
    this.settleBoss();
    // set the next alarm if a boss fight or a restock is still waiting on a clock
    const boss = this.getBoss();
    const next = [boss.status === 'active' ? boss.endsAt : null, boss.status === 'settling' ? boss.finalWindowEnd + 50 : null, this.cfg.zeroBehavior === 'restock' ? this.kvGet<number>('restock_at', null) : null].filter((t) => t != null);
    if (next.length) await this.armAlarm(Math.min(...next as number[]));
  }

  // ---- test-only helpers (only reachable when ALLOW_TEST_HOOKS is "true") ----
  devSetSpecies(id: string, left: number) {
    this.sql.exec('UPDATE species SET left = ?, depleted_at = ? WHERE id = ?', left, left === 0 ? this.now() : null, id);
    return { ok: true };
  }

  devOffset(ms: number) {
    this.offset = ms;
    this.kvSet('dev_offset', ms);
    return { ok: true, offset: ms };
  }

  // test: set the Titan's remaining health, or fill the wake meter
  devBossHp(hp: number) {
    const boss = this.getBoss();
    boss.hp = hp;
    this.kvSet('boss', boss);
    return { ok: true, boss: this.bossPublic() };
  }

  async devWake(value: number) {
    this.kvSet('wake', { value, cooldownUntil: 0 });
    if (value >= this.cfg.wakeCapacity) await this.startBoss();
    return { ok: true, wake: this.wakePublic() };
  }

  devReset() {
    this.sql.exec('DELETE FROM hooks; DELETE FROM catches; DELETE FROM feed; DELETE FROM agonoic; DELETE FROM kv; DELETE FROM boss_damage; DELETE FROM boss_rewards; DELETE FROM gifts; DELETE FROM gift_claims; DELETE FROM audit; DELETE FROM friend_gifts; DELETE FROM advent_claims; DELETE FROM newyear;');
    this.presence.clear();
    this.credits.clear();
    for (const s of GLOBAL_SPECIES) this.sql.exec('UPDATE species SET left = total, depleted_at = NULL WHERE id = ?', s.id);
    this.pace.clear();
    this.offset = 0;
    return { ok: true };
  }
}

Object.assign(WorldDO.prototype, adminMethods, xmasMethods, nullMethods, newyearMethods);
