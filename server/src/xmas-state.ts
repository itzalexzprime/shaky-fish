import { XMAS, DAY_MS, cleanDays } from '../../shared/christmas.ts';
import { REWARDS, claimable } from '../../shared/advent.ts';
import { fish } from '../../src/data/fish.ts';
import type { Gift } from '../../shared/types.ts';
import type { WorldDO } from './world-do.ts';
import type { Res } from './util.ts';

export type XmasRecord = { eventId: string; runId: string; startTime: number; endTime: number; active: boolean };
export type XmasOverview = { run: Omit<XmasRecord, 'eventId'> | null; onlineInSpikes: number; claims: number[] };
type Done = Res<{ ok: true; xmas: XmasOverview }>;

// The Christmas Event on the server, mixed into WorldDO. One record holds the current (or last) run:
//   { eventId, runId, startTime, endTime, active }
// Every run gets a new runId, so doors, progress and claims of an earlier run never carry over.
// Nothing runs on a timer: "active" also means "endTime has not passed yet".
const fail = (error: string) => ({ error });
const newRunId = (now: number) => `x${now.toString(36)}${crypto.randomUUID().slice(0, 4)}`;

export const xmasMethods = {
  initXmas(this: WorldDO): void {
    this.sql.exec(`CREATE TABLE IF NOT EXISTS advent_claims (run TEXT NOT NULL, player TEXT NOT NULL, door INTEGER NOT NULL, ts INTEGER NOT NULL, reward TEXT NOT NULL, PRIMARY KEY (run, player, door));`);
  },

  xmasKv(this: WorldDO): XmasRecord | null { return this.kvGet<XmasRecord>('xmas', null); },

  // Saving also bumps the admin revision, so games notice the change on their next normal poll.
  xmasSave(this: WorldDO, x: XmasRecord): void {
    this.kvSet('xmas', x);
    this.adminSave(this.adminKv());
  },

  xmasRunning(this: WorldDO, x: XmasRecord | null = this.xmasKv()): boolean { return !!x && x.active && this.now() < x.endTime; },

  // What the game may know: the run stays visible after it ends for as long as late doors can still be claimed.
  xmasPublic(this: WorldDO): XmasRecord | null {
    const x = this.xmasKv();
    if (!x || this.now() >= x.endTime + XMAS.claimGraceMs) return null;
    return { eventId: x.eventId, runId: x.runId, startTime: x.startTime, endTime: x.endTime, active: this.xmasRunning(x) };
  },

  adminXmasStart(this: WorldDO, days: unknown, ip: string): Done {
    if (this.xmasRunning()) return fail('already_running');
    const n = cleanDays(days ?? XMAS.defaultDays);
    if (!n) return fail('bad_days');
    const now = this.now();
    this.xmasSave({ eventId: XMAS.eventId, runId: newRunId(now), startTime: now, endTime: now + n * DAY_MS, active: true });
    this.addFeed('admin', XMAS.startText);
    this.adminAudit('xmas.start', { days: n }, ip);
    return { ok: true, xmas: this.xmasOverview() };
  },

  adminXmasStop(this: WorldDO, ip: string): Done {
    const x = this.xmasKv();
    if (!this.xmasRunning(x)) return fail('not_running');
    this.xmasSave({ ...x!, active: false, endTime: this.now() });
    this.adminAudit('xmas.stop', { runId: x!.runId }, ip);
    return { ok: true, xmas: this.xmasOverview() };
  },

  adminXmasExtend(this: WorldDO, days: unknown, ip: string): Done {
    const x = this.xmasKv();
    if (!this.xmasRunning(x)) return fail('not_running');
    if (!XMAS.extendDays.includes(days as number)) return fail('bad_days');
    const endTime = Math.min(x!.endTime + (days as number) * DAY_MS, x!.startTime + XMAS.maxDays * DAY_MS);
    this.xmasSave({ ...x!, endTime });
    this.adminAudit('xmas.extend', { runId: x!.runId, days }, ip);
    return { ok: true, xmas: this.xmasOverview() };
  },

  // Testing only: the whole run moves a day into the past, so the next door opens and a day less is left.
  adminXmasSkip(this: WorldDO, ip: string): Done {
    const x = this.xmasKv();
    if (!this.xmasRunning(x)) return fail('not_running');
    this.xmasSave({ ...x!, startTime: x!.startTime - XMAS.skipMs, endTime: x!.endTime - XMAS.skipMs });
    this.adminAudit('xmas.skip', { runId: x!.runId }, ip);
    return { ok: true, xmas: this.xmasOverview() };
  },

  // One claim per player, door and run. The reward is stored with the claim, so asking again (a lost answer, a wiped
  // save) returns exactly the same items. Relics, fish and rods are built by the same checks as admin gifts.
  adventClaim(this: WorldDO, player: string, runId: string, door: number): Res<{ ok: true; door: number; reward: Gift[]; again?: boolean }> {
    const x = this.xmasKv();
    if (!x || x.runId !== runId) return fail('old_run');
    const row = this.sql.exec<{ reward: string }>('SELECT reward FROM advent_claims WHERE run = ? AND player = ? AND door = ?', runId, player, door).toArray()[0];
    if (row) return { ok: true, door, reward: JSON.parse(row.reward), again: true };
    if (!claimable(x, door, this.now())) return fail('locked');
    const reward = (REWARDS[door]?.server ?? []).map((item) => {
      if (item.kind !== 'spikesFish') return this.buildGift(item);
      const pool = fish.filter((f) => f.loc.includes('spikes') && f.tier === item.tier);
      return this.buildGift({ kind: 'fish', fishId: pool[Math.floor(Math.random() * pool.length)].id });
    });
    if (reward.some((g) => g.error)) return fail('bad_reward');
    this.sql.exec('INSERT INTO advent_claims (run, player, door, ts, reward) VALUES (?, ?, ?, ?, ?)', runId, player, door, Date.now(), JSON.stringify(reward));
    return { ok: true, door, reward: reward as Gift[] };
  },

  // For the panel card.
  xmasOverview(this: WorldDO): XmasOverview {
    const x = this.xmasKv();
    const claims = Array.from({ length: XMAS.doorCount }, () => 0);
    if (x) for (const r of this.sql.exec<{ door: number; n: number }>('SELECT door, COUNT(*) AS n FROM advent_claims WHERE run = ? GROUP BY door', x.runId).toArray()) claims[r.door - 1] = r.n;
    return {
      run: x ? { runId: x.runId, startTime: x.startTime, endTime: x.endTime, active: this.xmasRunning(x) } : null,
      onlineInSpikes: this.onlinePlayers().filter((p) => p.loc === 'spikes').length,
      claims,
    };
  },
};
