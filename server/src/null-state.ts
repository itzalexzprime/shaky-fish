import { NULLB, rollNullStart, rollNullMinutes, cleanNullMinutes } from '../../shared/null.ts';
import type { WorldDO } from './world-do.ts';
import type { Res } from './util.ts';

export type NullRecord = { runId: string; startTime: number; endTime: number; active: boolean };
export type NullOverview = { run: NullRecord | null; onlineInNull: number };
type Done = Res<{ ok: true; nullb: NullOverview }>;

// The NULL biome on the server, mixed into WorldDO. One record holds the current (or last) run:
//   { runId, startTime, endTime, active }
// Nothing runs on a timer. Whenever the public state is built, nullTick() rolls the dice for the minutes that have
// passed since the last time it looked (1 in 10,000 per minute) and closes a run whose time is up. The clock is the
// server's, so changing a device's time changes nothing.
const MIN = 60000;
const fail = (error: string) => ({ error });
const newRunId = (now: number) => `n${now.toString(36)}${crypto.randomUUID().slice(0, 4)}`;

export const nullMethods = {
  nullKv(this: WorldDO): NullRecord | null { return this.kvGet<NullRecord>('nullb', null); },

  // Saving also bumps the admin revision, so games notice the change on their next normal poll.
  nullSave(this: WorldDO, x: NullRecord): void {
    this.kvSet('nullb', x);
    this.adminSave(this.adminKv());
  },

  nullRunning(this: WorldDO, x: NullRecord | null = this.nullKv()): boolean { return !!x && x.active && this.now() < x.endTime; },

  // What the game may know. A finished run stays visible for a few minutes so every game sees it close.
  nullPublic(this: WorldDO): NullRecord | null {
    const x = this.nullKv();
    if (!x || this.now() >= x.endTime + NULLB.graceMs) return null;
    return { runId: x.runId, startTime: x.startTime, endTime: x.endTime, active: this.nullRunning(x) };
  },

  // The dice. Called whenever the public state is read; it writes at most once a minute.
  nullTick(this: WorldDO): void {
    const now = this.now();
    let x = this.nullKv();
    if (x?.active && now >= x.endTime) { // its time is up: close it and say so
      x = { ...x, active: false };
      this.nullSave(x);
      this.addFeed('admin', NULLB.closeText);
    }
    if (this.nullRunning(x)) return;
    const last = this.kvGet<number>('null_roll', null);
    if (last == null) { this.kvSet('null_roll', now); return; } // a fresh server starts counting now
    if (Math.floor(now / MIN) === Math.floor(last / MIN)) return; // no whole minute has passed
    this.kvSet('null_roll', now);
    const chance = this.env.ALLOW_TEST_HOOKS === 'true' ? this.kvGet<number>('dev_null_chance', null) ?? NULLB.chancePerMinute : NULLB.chancePerMinute;
    const start = rollNullStart({ from: Math.max(last, x?.endTime ?? 0), to: now, rng: this.rng ?? Math.random, chance });
    if (start == null) return;
    const endTime = start + rollNullMinutes(this.rng ?? Math.random) * MIN;
    const live = endTime > now; // a run that came and went while nobody was looking is only recorded
    this.nullSave({ runId: newRunId(start), startTime: start, endTime, active: live });
    if (live) this.addFeed('admin', NULLB.startText);
  },

  adminNullStart(this: WorldDO, minutes: number | null | undefined, ip: string): Done {
    if (this.nullRunning()) return fail('already_running');
    const n = minutes == null ? rollNullMinutes() : cleanNullMinutes(minutes);
    if (!n) return fail('bad_minutes');
    const now = this.now();
    this.nullSave({ runId: newRunId(now), startTime: now, endTime: now + n * MIN, active: true });
    this.kvSet('null_roll', now);
    this.addFeed('admin', NULLB.startText);
    this.adminAudit('null.start', { minutes: n }, ip);
    return { ok: true, nullb: this.nullOverview() };
  },

  adminNullStop(this: WorldDO, ip: string): Done {
    const x = this.nullKv();
    if (!this.nullRunning(x)) return fail('not_running');
    this.nullSave({ ...x!, active: false, endTime: this.now() });
    this.addFeed('admin', NULLB.closeText);
    this.adminAudit('null.stop', { runId: x!.runId }, ip);
    return { ok: true, nullb: this.nullOverview() };
  },

  devNullChance(this: WorldDO, p: number): { ok: true; chance: number } {
    this.kvSet('dev_null_chance', Number(p));
    return { ok: true, chance: Number(p) };
  },

  // For the panel card.
  nullOverview(this: WorldDO): NullOverview {
    const x = this.nullKv();
    return {
      run: x ? { runId: x.runId, startTime: x.startTime, endTime: x.endTime, active: this.nullRunning(x) } : null,
      onlineInNull: this.onlinePlayers().filter((p) => p.loc === NULLB.location).length,
    };
  },
};
