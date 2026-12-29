import { getServerUrl } from './config.ts';
import { getIdentity } from './identity.ts';
import { store } from '../systems/store.ts';

// One place that talks to the server. It never throws: every call returns { ok, status, data }.
//   status 0   = could not reach the server (offline, wrong address, blocked)
//   status 429 = slowed down (rate limit)
//   status 5xx = the server or the free plan's daily limits said no
// Callers treat anything that is not ok as "online features unavailable right now".
const TIMEOUT_MS = 7000;
let blockedUntil = 0;

// AbortSignal.timeout is missing in Safari 15.
function timeout(ms: number): AbortSignal {
  const stop = new AbortController();
  setTimeout(() => stop.abort(), ms);
  return stop.signal;
}

export interface RequestOptions { body?: unknown; auth?: boolean; keepalive?: boolean; evenFrozen?: boolean; timeoutMs?: number }
// every route answers with its own shape, so data is left open
export interface ApiResult { ok: boolean; status: number; data: any }

export const isBlocked = () => Date.now() < blockedUntil;

export async function request(method: string, path: string, { body, auth = true, keepalive = false, evenFrozen = false, timeoutMs = TIMEOUT_MS }: RequestOptions = {}): Promise<ApiResult> {
  if (store.isModified()) return { ok: false, status: 0, data: { error: 'locked' } }; // a modified save never reaches the server
  if (store.isFrozen() && !evenFrozen) return { ok: false, status: 0, data: { error: 'other_tab' } }; // an answer could not be saved here, so a gift would be lost
  const base = getServerUrl();
  if (!base) return { ok: false, status: 0, data: { error: 'no_server' } };
  if (isBlocked()) return { ok: false, status: 429, data: { error: 'slow_down' } };
  const headers: Record<string, string> = {};
  if (auth) {
    const id = getIdentity();
    if (!id?.key) return { ok: false, status: 401, data: { error: 'no_identity' } };
    headers['x-player-key'] = id.key;
  }
  let payload: string | undefined;
  if (body !== undefined) { payload = JSON.stringify(body); headers['content-type'] = 'application/json'; }
  try {
    // keepalive lets an upload finish while the page is being left; browsers only allow it for small bodies.
    const res = await fetch(base + path, { method, headers, body: payload, signal: timeout(timeoutMs), keepalive: keepalive && (payload?.length ?? 0) < 60000 });
    let data = null;
    try { data = await res.json(); } catch { data = null; }
    if (res.status === 429) {
      const wait = Number(res.headers.get('retry-after')) || Number(data?.retryMs) / 1000 || 5;
      if (data?.error === 'slow_down') blockedUntil = Date.now() + Math.min(60, wait) * 1000;
    }
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: 'network' } };
  }
}
