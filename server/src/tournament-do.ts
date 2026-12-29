import { DurableObject } from 'cloudflare:workers';
import { readConfig } from '../../shared/config.ts';
import { weekIdOf, weekStartOf, weekEndOf, rankScores, rewardFor } from '../../shared/tournament.ts';
import type { Config } from '../../shared/config.ts';
import type { Claim } from '../../shared/types.ts';
import type { Env, Res } from './util.ts';

type ScoreRow = { player: string; name: string; score: number; ts: number; fish: string };
type ResultRow = { week: number; player: string; name: string; rank: number; score: number; fish: string; reward: string; claimed: number };
type BoardRow = { rank: number; player: string; name: string; score: number; fish: Claim };
type Board = { week: number; startsAt: number; endsAt: number; serverTime: number; entries: number; top: BoardRow[]; lastWeek: { week: number; top: BoardRow[] } | null };
type Mine = { week: number; score: number; rank: number | null; fish: Claim | null };

// The weekly tournament (Monday 00:00 UTC to the next Monday). A player's score is the sell value of their
// best single catch that week. When a week ends it is closed once: everyone who entered gets a result row
// with their final rank and reward, to be claimed from the game. Closing is lazy (the next request does it)
// and also scheduled with the object's one alarm.
export class TournamentDO extends DurableObject<Env> {
  declare cfg: Config;
  declare sql: SqlStorage;
  declare offset: number;
  declare last: Map<string, number>;
  declare hourly: Map<string, { hour: number; n: number }>;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.cfg = readConfig(env);
    this.sql = ctx.storage.sql;
    this.offset = 0;
    this.last = new Map(); // player -> time of the last entry (pacing, in memory)
    this.hourly = new Map(); // player -> { hour, n } entries sent this hour (in memory)
    ctx.blockConcurrencyWhile(async () => {
      this.sql.exec('CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
      this.sql.exec(`CREATE TABLE IF NOT EXISTS scores (
        week INTEGER NOT NULL, player TEXT NOT NULL, name TEXT NOT NULL, score INTEGER NOT NULL, ts INTEGER NOT NULL, fish TEXT NOT NULL,
        PRIMARY KEY (week, player))`);
      this.sql.exec('CREATE INDEX IF NOT EXISTS scores_by_week ON scores (week, score DESC, ts)');
      this.sql.exec('CREATE TABLE IF NOT EXISTS hidden (player TEXT PRIMARY KEY)'); // flagged players: kept out of boards and rankings
      this.sql.exec(`CREATE TABLE IF NOT EXISTS results (
        week INTEGER NOT NULL, player TEXT NOT NULL, name TEXT NOT NULL, rank INTEGER NOT NULL, score INTEGER NOT NULL, fish TEXT NOT NULL,
        reward TEXT NOT NULL, claimed INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (week, player))`);
      const o = this.sql.exec<{ v: string }>("SELECT v FROM kv WHERE k = 'dev_offset'").toArray()[0];
      if (o) this.offset = Number(JSON.parse(o.v)) || 0;
    });
  }

  now() { return Date.now() + this.offset; }

  kvGet<T>(k: string, fallback: T): T {
    const row = this.sql.exec<{ v: string }>('SELECT v FROM kv WHERE k = ?', k).toArray()[0];
    return row ? JSON.parse(row.v) : fallback;
  }

  kvSet(k: string, v: unknown) { this.sql.exec('INSERT OR REPLACE INTO kv (k, v) VALUES (?, ?)', k, JSON.stringify(v)); }

  // Closes every finished week that still has entries and has not been closed yet.
  settle() {
    const current = weekIdOf(this.now());
    let done = this.kvGet<number | null>('settled', null); // weeks up to and including this one are closed
    if (done === null) {
      const oldest = this.sql.exec<{ w: number | null }>('SELECT MIN(week) AS w FROM scores').one().w;
      done = oldest === null ? current - 1 : oldest - 1;
    }
    if (done >= current - 1) return;
    const weeks = this.sql.exec<{ week: number }>('SELECT DISTINCT week FROM scores WHERE week > ? AND week < ? ORDER BY week', done, current).toArray().map((r) => r.week);
    this.ctx.storage.transactionSync(() => {
      for (const week of weeks) {
        const rows = this.sql.exec<ScoreRow>('SELECT player, name, score, ts, fish FROM scores WHERE week = ? AND player NOT IN (SELECT player FROM hidden)', week).toArray();
        for (const r of rankScores(rows)) {
          this.sql.exec('INSERT OR IGNORE INTO results (week, player, name, rank, score, fish, reward, claimed) VALUES (?, ?, ?, ?, ?, ?, ?, 0)',
            week, r.player, r.name, r.rank, r.score, r.fish, JSON.stringify(rewardFor(r.rank, this.cfg)));
        }
      }
      this.kvSet('settled', current - 1);
    });
  }

  async armAlarm() {
    const at = weekEndOf(weekIdOf(this.now())) - this.offset + 1000; // just after the week ends
    const cur = await this.ctx.storage.getAlarm();
    if (cur === null || cur < Date.now()) await this.ctx.storage.setAlarm(Math.max(at, Date.now() + 1000));
  }

  async alarm() {
    this.settle();
    await this.armAlarm();
  }

  async submit(player: string, name: string, claim: Claim, price: number): Promise<Res<{ ok: true; improved: boolean } & Mine, { retryMs?: number }>> {
    this.settle();
    if (this.sql.exec('SELECT 1 FROM hidden WHERE player = ?', player).toArray().length) return { ok: true, improved: false, ...this.mine(player) }; // flagged: nothing is recorded, nothing is revealed
    const now = this.now();
    const before = this.last.get(player) ?? 0;
    if (Date.now() - before < this.cfg.tournamentMinSubmitMs) return { error: 'too_fast', retryMs: this.cfg.tournamentMinSubmitMs - (Date.now() - before) };
    this.last.set(player, Date.now());
    const hour = Math.floor(Date.now() / 3600000);
    const h = this.hourly.get(player);
    const n = h && h.hour === hour ? h.n + 1 : 1;
    this.hourly.set(player, { hour, n });
    if (n > this.cfg.tournamentMaxPerHour) return { error: 'too_many', retryMs: 3600000 - (Date.now() % 3600000) };
    if (this.last.size > 5000) for (const [k, t] of this.last) if (Date.now() - t > 600000) this.last.delete(k);
    const week = weekIdOf(now);
    const cur = this.sql.exec<{ score: number }>('SELECT score FROM scores WHERE week = ? AND player = ?', week, player).toArray()[0];
    let improved = false;
    if (!cur || price > cur.score) {
      this.sql.exec('INSERT OR REPLACE INTO scores (week, player, name, score, ts, fish) VALUES (?, ?, ?, ?, ?, ?)', week, player, name, price, now, JSON.stringify(claim));
      improved = true;
      await this.armAlarm();
    } else if (cur) {
      this.sql.exec('UPDATE scores SET name = ? WHERE week = ? AND player = ?', name, week, player);
    }
    return { ok: true, improved, ...this.mine(player) };
  }

  rankOf(week: number, player: string) {
    const me = this.sql.exec<{ score: number; ts: number }>('SELECT score, ts FROM scores WHERE week = ? AND player = ?', week, player).toArray()[0];
    if (!me) return null;
    const ahead = this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM scores WHERE week = ? AND (score > ? OR (score = ? AND ts < ?))', week, me.score, me.score, me.ts).one().n;
    return ahead + 1;
  }

  mine(player: string): Mine {
    const week = weekIdOf(this.now());
    const me = this.sql.exec<{ score: number; fish: string }>('SELECT score, fish FROM scores WHERE week = ? AND player = ?', week, player).toArray()[0];
    return { week, score: me?.score ?? 0, rank: me ? this.rankOf(week, player) : null, fish: me ? JSON.parse(me.fish) : null };
  }

  board(): Board {
    this.settle();
    const now = this.now();
    const week = weekIdOf(now);
    const rows = this.sql.exec<Omit<ScoreRow, 'ts'>>('SELECT player, name, score, fish FROM scores WHERE week = ? AND player NOT IN (SELECT player FROM hidden) ORDER BY score DESC, ts LIMIT ?', week, this.cfg.tournamentBoardSize).toArray();
    const entries = this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM scores WHERE week = ? AND player NOT IN (SELECT player FROM hidden)', week).one().n;
    const prev = this.sql.exec<Omit<ResultRow, 'week' | 'reward' | 'claimed'>>('SELECT player, name, score, rank, fish FROM results WHERE week = ? AND rank <= 3 ORDER BY rank', week - 1).toArray();
    return {
      week, startsAt: weekStartOf(week) - this.offset, endsAt: weekEndOf(week) - this.offset, serverTime: Date.now(), entries,
      top: rows.map((r, i) => ({ rank: i + 1, player: r.player, name: r.name, score: r.score, fish: JSON.parse(r.fish) })),
      lastWeek: prev.length ? { week: week - 1, top: prev.map((r) => ({ rank: r.rank, player: r.player, name: r.name, score: r.score, fish: JSON.parse(r.fish) })) } : null,
    };
  }

  // My place this week, plus the newest finished week I have not collected yet.
  me(player: string) {
    this.settle();
    const pending = this.sql.exec<Pick<ResultRow, 'week' | 'rank' | 'score' | 'reward'>>('SELECT week, rank, score, reward FROM results WHERE player = ? AND claimed = 0 ORDER BY week DESC LIMIT 1', player).toArray()[0];
    return { ...this.mine(player), reward: pending ? { week: pending.week, rank: pending.rank, score: pending.score, ...JSON.parse(pending.reward) } : null };
  }

  claim(player: string, week: number) {
    this.settle();
    const r = this.sql.exec<{ reward: string; claimed: number }>('SELECT reward, claimed FROM results WHERE week = ? AND player = ?', week, player).toArray()[0];
    if (!r) return { error: 'no_reward' };
    if (r.claimed) return { error: 'claimed' };
    this.sql.exec('UPDATE results SET claimed = 1 WHERE week = ? AND player = ?', week, player);
    return { ok: true, week, reward: JSON.parse(r.reward) };
  }

  setHidden(player: string, hidden: boolean) {
    if (hidden) this.sql.exec('INSERT OR IGNORE INTO hidden (player) VALUES (?)', player);
    else this.sql.exec('DELETE FROM hidden WHERE player = ?', player);
    return { ok: true };
  }

  // ---- test-only helpers (only reachable when ALLOW_TEST_HOOKS is "true") ----
  devOffset(ms: number) {
    this.offset = ms;
    this.kvSet('dev_offset', ms);
    this.last.clear();
    return { ok: true, offset: ms, week: weekIdOf(this.now()) };
  }

  devReset() {
    this.sql.exec('DELETE FROM kv; DELETE FROM scores; DELETE FROM results; DELETE FROM hidden;');
    this.offset = 0;
    this.last.clear();
    return { ok: true };
  }
}
