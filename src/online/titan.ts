import { visibleInterval } from '../systems/lifecycle.ts';
import { bus } from '../systems/bus.ts';
import { store } from '../systems/store.ts';
import { applyReward } from '../systems/actions.ts';
import { request } from './api.ts';
import * as net from './net.ts';
import type { Reward } from '../../shared/types.ts';
import type { BossState } from './net.ts';

export type BossReward = Reward & { cycle: number; scales?: number };
export interface TitanMe { myDamage: number; myStrikes: number; cycle: number; reward: BossReward | null }
export type StrikeAnswer =
  | { ok: true; error?: undefined; hp: number; maxHp: number; myDamage: number; status: BossState['status'] }
  | { ok?: undefined; error: string; hp?: undefined; maxHp?: undefined; myDamage?: undefined; status?: undefined };

// The shared side of stage 3b: the wake meter (every catch feeds it) and the Sea Titan fight.
// Nothing here is needed to play; with no server the meter simply never moves.
const WAKE_FLUSH_MS = 20000;
const ME_POLL_MS = 30000;
const MAX_PENDING = 400;

let me: TitanMe | null = null; // { myDamage, myStrikes, cycle, reward }
let lastMeAt = 0;
let announcedReward: number | null = null;

// ---- the wake meter ----
// Catches are counted locally and sent in small batches, so the server sees one request every ~20 s.
bus.on('caught', () => { net.pending.wake = Math.min(MAX_PENDING, net.pending.wake + 1); });

export async function flushWake() {
  if (!net.canAct() || net.pending.wake < 1) return;
  const n = Math.min(net.pending.wake, 40);
  const r = await net.authed('POST', '/api/wake', { body: { n } });
  if (r.ok) {
    net.pending.wake -= n;
    net.refreshSoon();
  } else if (r.status === 400 || r.status === 401) {
    net.pending.wake = 0; // the server will never accept these; do not retry forever
  } // too_fast, 429 and network errors keep the count for the next try
}
visibleInterval(() => { flushWake(); }, WAKE_FLUSH_MS);

// ---- what the server knows about me ----
export const getMe = () => me;

export async function loadMe(force = false) {
  if (!net.canAct()) return me;
  if (!force && Date.now() - lastMeAt < ME_POLL_MS) return me;
  lastMeAt = Date.now();
  const r = await net.authed('GET', '/api/me');
  if (r.ok && r.data?.boss) {
    me = r.data.boss;
    bus.emit('titan', { me });
    const cycle = me!.reward?.cycle;
    if (cycle && announcedReward !== cycle && !store.get().online.claimedBoss.includes(cycle)) {
      announcedReward = cycle;
      bus.emit('titan-reward', me!.reward);
    }
  }
  return me;
}
net.onAfterPoll(() => loadMe());

// ---- the fight ----
export const bossNow = () => net.getWorld()?.boss ?? null;

export async function fetchBoss() {
  const r = await request('GET', '/api/boss', { auth: false });
  return r.ok ? r.data : null;
}

// One landed strike. The server decides the damage; this only says "I did n strikes".
// Strikes go one after another; one that comes sooner than the server allows waits its turn instead of being lost.
let line: Promise<unknown> = Promise.resolve();
export function strike(n = 1): Promise<StrikeAnswer> {
  const turn = line.then(async (): Promise<StrikeAnswer> => {
    for (let tries = 0; ; tries++) {
      const r = await net.authed('POST', '/api/boss/hit', { body: { n } });
      if (r.ok) return r.data;
      if (r.data?.error !== 'too_fast' || !(r.data.retryMs > 0) || tries >= 2) return { error: r.data?.error ?? 'offline' };
      await new Promise((done) => setTimeout(done, r.data.retryMs + 100));
    }
  });
  line = turn.catch(() => {});
  return turn;
}

export function recordFight() {
  const s = store.get();
  store.set({ online: { ...s.online, titanFights: (s.online.titanFights ?? 0) + 1 } });
}

// Collects the reward once. The server marks it claimed first, so it can never be paid twice.
export async function claim(cycle: number): Promise<{ ok: true; error?: undefined; reward: BossReward } | { ok?: undefined; error: string; reward?: undefined }> {
  const r = await net.authed('POST', '/api/boss/claim', { body: { cycle } });
  if (!r.ok) return { error: r.data?.error ?? 'offline' };
  const rw = r.data.reward;
  applyReward({ money: rw.money, titles: rw.titles, materials: { titanScale: rw.scales } });
  const s = store.get();
  store.set({ online: { ...s.online, claimedBoss: [...s.online.claimedBoss, cycle].slice(-50) } });
  await loadMe(true);
  return { ok: true, reward: rw };
}

export function fightOpen() {
  const b = bossNow();
  return !!b && b.status === 'active';
}
