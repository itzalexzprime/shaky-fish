import { NULLB, nullValue, closingSoon as closingSoonAt } from '../../shared/null.ts';
import { store } from './store.ts';
import { bus } from './bus.ts';
import type { EventRun, Save } from '../../shared/types.ts';
import type { PublicRun } from './christmas.ts';

// The NULL biome as this game last heard it from the server. It lives in the signed save, so it survives being offline
// and cannot be hand-edited into an endless biome. Same trust model as the Christmas Event (christmas.ts):
//   save.nullb = { runId, startTime, endTime, active, offset, seen }
//     offset: this computer's clock minus the server clock    seen: the latest server time ever estimated
// Time only comes from the server and never goes backwards, so turning the device clock back cannot extend anything.
const SEEN_STEP_MS = 60000; // how often "seen" is written while the game runs
let anchor: { server: number; perf: number } | null = null; // { server, perf }: the last answer from the server in this session
let lastKey = '';

const perfNow = () => globalThis.performance?.now() ?? 0;

export function serverNow() {
  const x = store.get().nullb;
  if (!x) return Date.now();
  const byWall = Date.now() - x.offset;
  const bySession = anchor ? anchor.server + (perfNow() - anchor.perf) : 0;
  return Math.max(byWall, bySession, x.seen);
}

export const run = () => store.get().nullb;
export const isOpen = () => { const x = run(); return !!x && x.active && serverNow() < x.endTime; };
export const msLeft = () => (isOpen() ? (run() as EventRun).endTime - serverNow() : 0);
export const closingSoon = () => closingSoonAt(run(), serverNow());
export const inBiome = (state: Save = store.get()) => state.location === NULLB.location && isOpen();

const keyOf = () => { const x = run(); return x ? `${x.runId}|${x.startTime}|${x.endTime}|${isOpen()}|${closingSoon()}` : ''; };
function announce() {
  const key = keyOf();
  if (key === lastKey) return;
  lastKey = key;
  bus.emit('nullb', { open: isOpen(), closingSoon: closingSoon() });
}

// NULL fish only pay while the biome is open. When it closes, whatever is left in the bag turns into N$ at the same rate.
export function settleNullFish() {
  const s = store.get();
  const left = s.bag.filter((i) => i.nullFish);
  if (!left.length) return 0;
  const total = left.reduce((n, i) => n + nullValue(i), 0);
  store.set({ bag: s.bag.filter((i) => !i.nullFish), nullCash: s.nullCash + total });
  bus.emit('nullb-settled', { n: left.length, total });
  return total;
}

// Called after every successful poll. No "nullb" field means there is no biome.
export function sync(pub: PublicRun | null | undefined, serverTime?: number) {
  if (!serverTime) return;
  const prev = run();
  if (!pub) {
    anchor = null;
    if (prev) store.set({ nullb: null });
    if (!isOpen()) settleNullFish();
    return announce();
  }
  anchor = { server: serverTime, perf: perfNow() };
  const offset = Date.now() - serverTime;
  const changed = !prev || prev.runId !== pub.runId || prev.startTime !== pub.startTime || prev.endTime !== pub.endTime || prev.active !== pub.active
    || Math.abs(prev.offset - offset) > 5000 || serverTime - prev.seen >= SEEN_STEP_MS;
  if (changed) store.set({ nullb: { runId: pub.runId, startTime: pub.startTime, endTime: pub.endTime, active: pub.active, offset, seen: serverTime } });
  if (!isOpen()) settleNullFish();
  announce();
}

// Called about once a second by the lake: notes that time has passed, notices the end (also while offline) and settles.
export function tick() {
  const x = run();
  if (x?.active) {
    const now = serverNow();
    if (now - x.seen >= SEEN_STEP_MS) store.set({ nullb: { ...x, seen: now } });
  }
  if (!isOpen()) settleNullFish();
  announce();
}

export const countdown = (ms: number) => {
  const hours = Math.floor(ms / 3600000);
  const mins = Math.floor((ms % 3600000) / 60000);
  const secs = Math.floor((ms % 60000) / 1000);
  return hours ? `${hours}h ${String(mins).padStart(2, '0')}m` : `${mins}:${String(secs).padStart(2, '0')}`;
};
