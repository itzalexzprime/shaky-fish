import { randomKey, publicIdFromKey, formatCode } from '../../shared/names.js';

export const BASE = process.env.SERVER_URL ?? 'http://127.0.0.1:8787';
export const BASE2 = process.env.SERVER2_URL ?? 'http://127.0.0.1:8788';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function api(base, method, path, { key, body, headers = {}, origin, raw } = {}) {
  const h = { ...headers };
  if (key) h['x-player-key'] = key;
  if (origin) h.origin = origin;
  let payload;
  if (raw !== undefined) payload = raw;
  else if (body !== undefined) { payload = JSON.stringify(body); h['content-type'] = 'application/json'; }
  const res = await fetch(base + path, { method, headers: h, body: payload, signal: AbortSignal.timeout(20000) });
  let data = null;
  const text = await res.text();
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { status: res.status, data, headers: res.headers };
}

// A pretend player with its own secret key, talking to one server.
export class Player {
  constructor(name, base = BASE) { this.name = name; this.base = base; this.key = randomKey(); }
  async publicId() { return publicIdFromKey(this.key); }
  async code() { return formatCode(await this.publicId()); }
  call(method, path, body, extra = {}) { return api(this.base, method, path, { key: this.key, body, ...extra }); }
  register(name = this.name) { return this.call('POST', '/api/register', { name }); }
  state() { return api(this.base, 'GET', '/api/state'); }
}

export async function reset(base = BASE) {
  let r = await api(base, 'POST', '/api/dev/reset');
  for (let i = 0; i < 40 && (r.status === 429 || r.data?.error === 'slow_down'); i++) { await sleep(1000); r = await api(base, 'POST', '/api/dev/reset'); }
  return r;
}

// Test files share one server and one address, so the per-address limiter can still be refilling when the next file starts.
export async function settleLimiter(base = BASE) {
  for (let i = 0; i < 20; i++) {
    const r = await api(base, 'GET', '/api/health');
    if (r.status !== 429 && r.data?.error !== 'slow_down') return;
    await sleep(500);
  }
}
export const setTime = (offsetMs, base = BASE) => api(base, 'POST', '/api/dev/time', { body: { offsetMs } });
export const setSpecies = (id, left, base = BASE) => api(base, 'POST', '/api/dev/species', { body: { id, left } });

export async function registered(name, base = BASE) {
  const p = new Player(name, base);
  let r = await p.register();
  for (let i = 0; i < 20 && r.data?.error === 'slow_down'; i++) { await sleep((r.data.retryAfter ?? 1) * 1000); r = await p.register(); }
  if (r.status !== 200) throw new Error(`could not register ${name}: ${JSON.stringify(r.data)}`);
  return p;
}

// Finds the spot where a species currently is, from the public state.
export async function spotOf(speciesId, base = BASE) {
  const s = await api(base, 'GET', '/api/state');
  return s.data.species.find((x) => x.id === speciesId).spot;
}
