import { XMAS, DAY_MS } from '../../shared/christmas.ts';
import { store } from './store.ts';
import { bus } from './bus.ts';
import { setWeatherBoost } from './world.ts';
import type { EventRun } from '../../shared/types.ts';

/** The run as the server sends it. */
export interface PublicRun { runId: string; startTime: number; endTime: number; active: boolean }

// The Christmas Event as this game last heard it from the server. It lives in the signed save, so it survives being
// offline and cannot be hand-edited into an endless event.
//   save.xmas = { runId, startTime, endTime, active, offset, seen }
//     offset: this computer's clock minus the server clock    seen: the latest server time ever estimated
// Time only comes from the server and never goes backwards, so turning the device clock back cannot extend anything.
const SEEN_STEP_MS = 60000; // how often "seen" is written while the game runs
let anchor: { server: number; perf: number } | null = null; // { server, perf }: the last answer from the server in this session
let lastKey = '';

const perfNow = () => globalThis.performance?.now() ?? 0;

export function serverNow() {
  const x = store.get().xmas;
  if (!x) return Date.now();
  const byWall = Date.now() - x.offset;
  const bySession = anchor ? anchor.server + (perfNow() - anchor.perf) : 0;
  return Math.max(byWall, bySession, x.seen);
}

export const run = () => store.get().xmas;
export const isActive = () => { const x = run(); return !!x && x.active && serverNow() < x.endTime; };
export const msLeft = () => (isActive() ? (run() as EventRun).endTime - serverNow() : 0);
export const xpBoost = () => (isActive() ? XMAS.xpMult : 1);

const keyOf = () => { const x = run(); return x ? `${x.runId}|${x.startTime}|${x.endTime}|${isActive()}` : ''; };
function announce() {
  const key = keyOf();
  if (key === lastKey) return;
  lastKey = key;
  bus.emit('xmas', { active: isActive() });
}

// Called after every successful poll. No "xmas" field means there is no event.
export function sync(pub: PublicRun | null | undefined, serverTime?: number) {
  if (!serverTime) return;
  const prev = run();
  if (!pub) {
    anchor = null;
    if (prev) store.set({ xmas: null });
    return announce();
  }
  anchor = { server: serverTime, perf: perfNow() };
  const offset = Date.now() - serverTime;
  const changed = !prev || prev.runId !== pub.runId || prev.startTime !== pub.startTime || prev.endTime !== pub.endTime || prev.active !== pub.active
    || Math.abs(prev.offset - offset) > 5000 || serverTime - prev.seen >= SEEN_STEP_MS;
  if (changed) store.set({ xmas: { runId: pub.runId, startTime: pub.startTime, endTime: pub.endTime, active: pub.active, offset, seen: serverTime } });
  announce();
}

// Called about once a second by the lake: notes that time has passed and notices the end while offline.
export function tick() {
  const x = run();
  if (x?.active) {
    const now = serverNow();
    if (now - x.seen >= SEEN_STEP_MS) store.set({ xmas: { ...x, seen: now } });
  }
  announce();
}

export const countdown = (ms: number) => {
  const days = Math.floor(ms / DAY_MS);
  const hours = Math.floor((ms % DAY_MS) / 3600000);
  const mins = Math.floor((ms % 3600000) / 60000);
  const secs = Math.floor((ms % 60000) / 1000);
  return days ? `${days}d ${hours}h` : hours ? `${hours}h ${String(mins).padStart(2, '0')}m` : `${mins}:${String(secs).padStart(2, '0')}`;
};

// Snow is more likely in the weather blocks that start during the event (the weather stays seeded, so everyone agrees).
setWeatherBoost(() => (isActive() ? { start: (run() as EventRun).startTime, end: (run() as EventRun).endTime, mult: XMAS.snowWeightMult, maxShare: XMAS.maxSnowShare } : null));
