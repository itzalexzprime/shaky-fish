import { KEY_RE, publicIdFromKey } from '../../shared/names.ts';
import type { WorldDO } from './world-do.ts';
import type { TournamentDO } from './tournament-do.ts';
import type { PlayersDO } from './players-do.ts';

export interface Env {
  WORLD: DurableObjectNamespace<WorldDO>;
  TOURNAMENT: DurableObjectNamespace<TournamentDO>;
  PLAYERS: DurableObjectNamespace<PlayersDO>;
  AI?: Ai;
  ADMIN_KEY?: string;
  ALLOW_TEST_HOOKS?: string;
  ALLOWED_ORIGINS?: string;
  ALLOW_LOCAL_ORIGINS?: string;
  STATE_CACHE_SECONDS?: string;
}

/** An answer that is either the result or `{ error }`: reading a field of the other one gives undefined. */
export type Res<T, F = {}> = (T & { error?: undefined }) | ({ [K in Exclude<keyof T, 'error' | keyof F>]?: undefined } & F & { error: string });

export class HttpError extends Error {
  declare status: number;
  declare code: string;
  declare extra: Record<string, unknown>;

  constructor(status: number, code: string, extra: Record<string, unknown> = {}) {
    super(code);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

export const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });

// ---- CORS: only the listed origins may use the API from a browser ----
export function corsFor(origin: string | null, env: Env): Record<string, string> | null {
  if (!origin) return {}; // not a browser (curl, tests): nothing to check
  const allowed = String(env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const local = env.ALLOW_LOCAL_ORIGINS === 'true' && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  if (!allowed.includes(origin) && !local) return null;
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'GET, POST, PUT, OPTIONS',
    'access-control-allow-headers': 'content-type, x-player-key, x-admin-key',
    'access-control-max-age': '600',
    vary: 'Origin',
  };
}

export function withHeaders(res: Response, headers: Record<string, string>) {
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(headers)) out.headers.set(k, v);
  return out;
}

// ---- request body: small, JSON, an object ----
export async function readBody(request: Request, maxBytes: number): Promise<Record<string, unknown>> {
  if (Number(request.headers.get('content-length') ?? 0) > maxBytes * 2) throw new HttpError(413, 'too_big'); // refuse before reading a huge body
  const text = await request.text();
  if (text.length > maxBytes) throw new HttpError(413, 'too_big');
  if (!text) return {};
  let data: unknown;
  try { data = JSON.parse(text); } catch { throw new HttpError(400, 'bad_json'); }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new HttpError(400, 'bad_body');
  return data as Record<string, unknown>;
}

// ---- who is calling ----
export async function keyFromRequest(request: Request) {
  const key = request.headers.get('x-player-key') ?? '';
  if (!KEY_RE.test(key)) throw new HttpError(401, 'bad_key');
  return { key, id: await publicIdFromKey(key) };
}

// ---- rate limits kept in the Worker's memory. Best effort: each Cloudflare location has its own memory,
// so this only slows careless clients down. The real limits live inside the Durable Objects. ----
export class Buckets {
  declare map: Map<string, { tokens: number; at: number }>;

  constructor() { this.map = new Map(); }

  clear() { this.map.clear(); } // only used by the test-only reset route

  // burst = bucket size, perSecond = refill speed. Returns 0 if allowed, otherwise seconds to wait.
  take(name: string, burst: number, perSecond: number, now = Date.now()) {
    let b = this.map.get(name);
    if (!b) { b = { tokens: burst, at: now }; this.map.set(name, b); }
    b.tokens = Math.min(burst, b.tokens + ((now - b.at) / 1000) * perSecond);
    b.at = now;
    if (b.tokens >= 1) { b.tokens -= 1; return 0; }
    if (this.map.size > 5000) for (const [k, v] of this.map) if (now - v.at > 120000) this.map.delete(k);
    return Math.ceil((1 - b.tokens) / perSecond);
  }
}

// ---- tiny input checkers ----
export const isId = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9-]{1,40}$/.test(v);
export const isToken = (v: unknown): v is string => typeof v === 'string' && /^[a-f0-9-]{36}$/.test(v);
export const isInt = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

// Compares two secrets without leaking how many characters matched. Both are hashed first so the work
// done does not depend on their length, then every byte is compared.
export async function safeEqual(a: unknown, b: unknown) {
  const enc = new TextEncoder();
  const [ha, hb] = await Promise.all([crypto.subtle.digest('SHA-256', enc.encode(String(a))), crypto.subtle.digest('SHA-256', enc.encode(String(b)))]);
  const x = new Uint8Array(ha), y = new Uint8Array(hb);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}
