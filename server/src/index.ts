import { readConfig } from '../../shared/config.ts';
import { validateName, formatCode, parseCode, SEARCH_RE } from '../../shared/names.ts';
import { LINK_CODE_RE, FRIENDS } from '../../shared/friends.ts';
import { BANNER, isPixels } from '../../shared/banner.ts';
import { checkBanner, setFakeVerdict } from './banner-check.ts';
import { TRADE_KEY_RE } from '../../shared/trades.ts';
import { CLOUD, parseLink } from '../../shared/link.ts';
import { validateCatch, validateProfile, HARD_REASONS } from '../../shared/validate.ts';
import { isGiftable } from '../../shared/friends.ts';
import { spotById } from '../../shared/world.ts';
import { XMAS } from '../../shared/christmas.ts';
import { NULLB } from '../../shared/null.ts';
import { HttpError, json, corsFor, withHeaders, readBody, keyFromRequest, Buckets, isId, isToken, isInt, safeEqual } from './util.ts';
import type { Env } from './util.ts';
import type { BossPublic } from './world-do.ts';
import type { BannerKind } from './banner-store.ts';

export { WorldDO } from './world-do.ts';
export { TournamentDO } from './tournament-do.ts';
export { PlayersDO } from './players-do.ts';

// One Worker in front of three Durable Objects. It checks who is calling, validates every request,
// slows down careless clients and forwards the work. Every route is listed in ROUTES below.

type Body = Record<string, unknown>;
type Key = Awaited<ReturnType<typeof keyFromRequest>>;
type Player = { id: string; name: string };
type Failed = { error?: string } | null | undefined;
type Args = { env: Env; ctx: ExecutionContext; request: Request; url: URL; body: Body; key: Key | null; player: Player | null; ip: string | null };
// `auth` says which of key, player and ip handle() fills in before a route runs.
type Run<Extra> = (args: Args & Extra) => Promise<Response>;
type Route = { method: 'GET' | 'POST'; path: string; maxBody?: number } & (
  | { auth: 'none' | 'dev'; run: Run<object> }
  | { auth: 'key'; run: Run<{ key: Key }> }
  | { auth: 'player'; run: Run<{ player: Player }> }
  | { auth: 'admin'; run: Run<{ ip: string }> }
);

const buckets = new Buckets();
const nameCache = new Map(); // publicId -> { name, until }, so most requests skip a Durable Object call

const world = (env: Env) => env.WORLD.getByName('main');
const cfg = (env: Env) => readConfig(env);
const players = (env: Env) => env.PLAYERS.getByName('main');
const tournament = (env: Env) => env.TOURNAMENT.getByName('main');

async function playerFrom(request: Request, env: Env): Promise<Player> {
  const { id } = await keyFromRequest(request);
  const hit = nameCache.get(id);
  if (hit && hit.until > Date.now()) return { id, name: hit.name };
  const row = await players(env).getPlayer(id);
  if (!row) throw new HttpError(401, 'not_registered');
  nameCache.set(id, { name: row.name, until: Date.now() + 60000 });
  return { id, name: row.name };
}

// Flagged players (they failed fair-play checks). Cached in the Worker for a short while so most requests never ask the Durable Object.
let flaggedCache: { until: number; ids: string[] } = { until: 0, ids: [] };
const flaggedIds = async (env: Env) => {
  if (flaggedCache.until > Date.now()) return flaggedCache.ids;
  flaggedCache = { until: Date.now() + 30000, ids: await players(env).flaggedIds() };
  return flaggedCache.ids;
};
const isFlagged = async (env: Env, id: string) => (await flaggedIds(env)).includes(id);
async function setFlag(env: Env, id: string, reason: string) {
  const res = await players(env).flag(id, reason);
  if (!res.error) { await tournament(env).setHidden(id, true); flaggedCache.until = 0; }
  return res;
}

// ---- admin access: the ADMIN_KEY secret (npx wrangler secret put ADMIN_KEY), compared in constant time ----
// The key must be at least 8 characters (longer is safer). Failed tries are slowed down: 5 wrong keys from one address lock it out for 15 minutes, and every failure draws on a shared allowance.
const adminFails = new Map<string, { n: number; until: number }>(); // ip -> { n, until }
async function adminAuth(request: Request, env: Env) {
  const ip = request.headers.get('cf-connecting-ip') ?? 'local';
  const known = adminFails.get(ip);
  if (known && known.until > Date.now()) throw new HttpError(429, 'locked_out', { retryAfter: Math.ceil((known.until - Date.now()) / 1000) });
  const given = request.headers.get('x-admin-key') ?? '';
  const match = !!env.ADMIN_KEY && (await safeEqual(given, env.ADMIN_KEY)); // always runs, whatever the length
  if (match && given.length >= 8) { adminFails.delete(ip); return ip; }
  const n = (known?.n ?? 0) + 1;
  adminFails.set(ip, { n, until: n >= 5 ? Date.now() + 15 * 60000 : 0 });
  if (adminFails.size > 500) for (const [k, v] of adminFails) if (v.until < Date.now() && v.n < 5) adminFails.delete(k);
  if (n === 5) await world(env).adminAudit('auth.lockout', { reason: 'five wrong keys' }, ip);
  const wait = buckets.take('adminfail:all', 20, 1 / 30);
  if (wait) throw new HttpError(429, 'slow_down', { retryAfter: wait });
  throw new HttpError(403, 'forbidden');
}
const done = (res: unknown, status = 400) => {
  if ((res as Failed)?.error) { const { error, ...extra } = res as Failed & { error: string }; throw new HttpError(status, error, extra); }
  return json(res);
};
const codeOf = (body: Body) => { const id = parseCode(String(body.code ?? '')); if (!id) throw new HttpError(400, 'bad_code'); return id; };
const tradeId = (body: Body) => { if (!isInt(body.id, 1, 1e12)) throw new HttpError(400, 'bad_trade'); return body.id; };

function limit(name: string, burst: number, perSecond: number) {
  const wait = buckets.take(name, burst, perSecond);
  if (wait) throw new HttpError(429, 'slow_down', { retryAfter: wait });
}

// Public world state is the same for everyone, so it can be cached for a few seconds at the edge.
// That keeps most polling away from the Durable Object (free-plan limits count its requests).
async function cachedPublic(request: Request, env: Env, ctx: ExecutionContext, produce: () => Promise<unknown>) {
  const seconds = Number(env.STATE_CACHE_SECONDS ?? 3);
  if (!(seconds > 0) || typeof caches === 'undefined') return json(await produce());
  const cache = (caches as unknown as { default: Cache }).default;
  const u = new URL(request.url);
  const key = new Request(u.origin + u.pathname); // no query string: these routes take none, and ?x=1, ?x=2 would each skip the cache
  const hit = await cache.match(key);
  if (hit) return hit;
  const res = json(await produce(), 200, { 'cache-control': `public, max-age=${seconds}` });
  ctx.waitUntil(cache.put(key, res.clone()));
  return res;
}

// The leaderboard shows each player's title and name color, taken from their public profile.
async function styledBoard(env: Env) {
  const board = await tournament(env).board();
  const rows = [...board.top, ...(board.lastWeek?.top ?? [])];
  const styles = rows.length ? await players(env).styles([...new Set(rows.map((r) => r.player))]) : {} as Record<string, object>;
  const dress = <R extends { player: string }>({ player, ...row }: R) => ({ ...row, ...styles[player] });
  return { ...board, top: board.top.map(dress), lastWeek: board.lastWeek ? { ...board.lastWeek, top: board.lastWeek.top.map(dress) } : null };
}

// The signed save a connected device uploads.
function savedGame({ save, sig, version }: Body) {
  if (typeof save !== 'string' || typeof sig !== 'string' || !save || save.length > CLOUD.maxSaveChars || sig.length > 128 || !Number.isInteger(version)) throw new HttpError(400, 'bad_save');
  return { save, sig, version: version as number };
}

const ROUTES: Route[] = [
  { method: 'GET', path: '/api/health', auth: 'none', run: async () => json({ ok: true, time: Date.now() }) },

  // A shared account: a one-minute, one-time code connects another device. It hands over the account key, and the
  // save stored for the account (cloud-store.ts) keeps the devices in step.
  { method: 'POST', path: '/api/link/create', auth: 'key', maxBody: CLOUD.maxSaveChars * 2, run: async ({ env, key, body, request }) => {
    const data = savedGame(body);
    limit(`link:${key.id}`, 8, 1 / 30);
    limit(`linkip:${request.headers.get('cf-connecting-ip') ?? 'local'}`, 20, 1 / 60); // caps how much new data one address can store
    const { rev } = await players(env).cloudOpen(key.id, data, Number.isInteger(body.baseRev) ? body.baseRev as number : null);
    const name = (await players(env).getPlayer(key.id))?.name ?? null;
    return done({ ...await players(env).linkCreate(key.id, JSON.stringify({ key: key.key, name, owner: key.id })), rev }, 409);
  } },
  // Whoever holds the code may connect once, so these two need no player key.
  { method: 'POST', path: '/api/link/claim', auth: 'none', run: async ({ env, body, request }) => {
    limit(`claim:${request.headers.get('cf-connecting-ip') ?? 'local'}`, 8, 1 / 10);
    const res = await players(env).linkClaim(parseLink(body.code) ?? '');
    if (res.error) throw new HttpError(404, res.error);
    const { key, name, owner } = JSON.parse(res.data!);
    const { save, sig, rev } = await players(env).cloudPull(owner, 0);
    return json({ bundle: { key, name, save, sig, rev } });
  } },
  { method: 'POST', path: '/api/link/done', auth: 'none', run: async ({ env, body }) => done(await players(env).linkFinish(parseLink(body.code) ?? ''), 404) },
  { method: 'POST', path: '/api/link/status', auth: 'key', run: async ({ env, key, body }) => json({ state: await players(env).linkStatus(parseLink(body.code) ?? '', key.id) }) },
  { method: 'POST', path: '/api/link/cancel', auth: 'key', run: async ({ env, key, body }) => json({ state: await players(env).linkCancel(parseLink(body.code) ?? '', key.id) }) },

  { method: 'POST', path: '/api/cloud/push', auth: 'key', maxBody: CLOUD.maxSaveChars * 2, run: async ({ env, key, body }) => {
    const data = savedGame(body);
    limit(`cloud:${key.id}`, 20, 1 / 3);
    const res = await players(env).cloudPush(key.id, { ...data, baseRev: body.baseRev });
    if (res.error) throw new HttpError(res.error === 'slow_down' ? 429 : 409, res.error, { rev: res.rev, retryMs: res.retryMs });
    return json(res);
  } },
  { method: 'POST', path: '/api/cloud/pull', auth: 'key', run: async ({ env, key, body }) => {
    limit(`cloud:${key.id}`, 20, 1 / 3);
    return done(await players(env).cloudPull(key.id, Number.isInteger(body.haveRev) ? body.haveRev as number : 0), 404);
  } },

  { method: 'POST', path: '/api/register', auth: 'key', run: async ({ env, key, body, request }) => {
    const v = validateName(body.name);
    if (!v.ok) throw new HttpError(400, 'bad_name', { reason: v.reason });
    limit(`reg:${key.id}`, 3, 1 / 60);
    // ?ref= in the invite link: the inviter's id. It is only used when this registration makes a brand-new player.
    const ref = body.ref == null ? null : parseCode(String(body.ref));
    const res = await players(env).register(key.id, v.name, { ip: request.headers.get('cf-connecting-ip') ?? 'local', ref });
    if (res.error) throw new HttpError(res.error === 'name_taken' ? 409 : 429, res.error, { retryMs: res.retryMs });
    nameCache.set(key.id, { name: v.name, until: Date.now() + 60000 });
    return json({ ok: true, publicId: key.id, code: formatCode(key.id), name: v.name, invite: res.invite ?? 'none' });
  } },

  { method: 'GET', path: '/api/state', auth: 'none', run: async ({ env, ctx, request }) => cachedPublic(request, env, ctx, async () => world(env).getState(await flaggedIds(env))) },

  { method: 'GET', path: '/api/feed', auth: 'none', run: async ({ env, url }) => {
    const before = url.searchParams.get('before');
    const limitN = Number(url.searchParams.get('limit') ?? 30);
    if (before !== null && !/^\d{1,12}$/.test(before)) throw new HttpError(400, 'bad_query');
    if (!Number.isInteger(limitN) || limitN < 1 || limitN > 50) throw new HttpError(400, 'bad_query');
    return json(await world(env).getFeed(before ? Number(before) : null, limitN));
  } },

  { method: 'POST', path: '/api/hook', auth: 'player', run: async ({ env, player, body }) => {
    if (!isId(body.spot) || !spotById[body.spot]) throw new HttpError(400, 'bad_spot');
    if (await isFlagged(env, player.id)) return json({ hook: null }); // flagged players never hook the global fish
    const res = await world(env).hookRoll(player.id, body.spot);
    if (res.error) throw new HttpError(429, res.error, { retryMs: res.retryMs });
    return json(res);
  } },

  { method: 'POST', path: '/api/hook/cancel', auth: 'player', run: async ({ env, player, body }) => {
    if (!isToken(body.token)) throw new HttpError(400, 'bad_token');
    return json(await world(env).cancelHook(player.id, body.token));
  } },

  { method: 'POST', path: '/api/catch', auth: 'player', run: async ({ env, player, body }) => {
    if (!isToken(body.token)) throw new HttpError(400, 'bad_token');
    const res = await world(env).claimCatch(player.id, player.name, body.token);
    if (res.error) throw new HttpError(res.error === 'too_fast' ? 429 : 409, res.error, { retryMs: res.retryMs });
    return json(res);
  } },

  { method: 'POST', path: '/api/report', auth: 'player', run: async ({ env, player, body }) => {
    if (body.kind !== 'agonoic' || !isId(body.fishId)) throw new HttpError(400, 'bad_report');
    const res = await world(env).reportRare(player.id, player.name, { kind: body.kind, fishId: body.fishId });
    if (res.error) throw new HttpError(res.error === 'bad_fish' || res.error === 'bad_kind' ? 400 : 429, res.error);
    return json(res);
  } },

  // ---- the wake meter and the Sea Titan ----
  { method: 'POST', path: '/api/wake', auth: 'player', run: async ({ env, player, body }) => {
    if (!isInt(body.n, 1, cfg(env).wakeMaxBatch)) throw new HttpError(400, 'bad_count');
    const res = await world(env).addWake(player.id, body.n);
    if (res.error) throw new HttpError(429, res.error, { retryMs: res.retryMs });
    return json(res);
  } },

  { method: 'GET', path: '/api/boss', auth: 'none', run: async ({ env }) => json(await world(env).getBossPublic(await flaggedIds(env)) as BossPublic) },

  { method: 'POST', path: '/api/boss/hit', auth: 'player', run: async ({ env, player, body }) => {
    if (!isInt(body.n, 1, cfg(env).bossMaxStrikesPerHit)) throw new HttpError(400, 'bad_count');
    const res = await world(env).bossHit(player.id, player.name, body.n);
    if (res.error) throw new HttpError(res.error === 'too_fast' ? 429 : 409, res.error, { retryMs: res.retryMs, status: res.status });
    return json(res);
  } },

  { method: 'POST', path: '/api/boss/claim', auth: 'player', run: async ({ env, player, body }) => {
    if (!isInt(body.cycle, 1, 1000000)) throw new HttpError(400, 'bad_cycle');
    const res = await world(env).bossClaim(player.id, body.cycle);
    if (res.error) throw new HttpError(409, res.error);
    return json(res);
  } },

  // ---- the weekly tournament ----
  { method: 'GET', path: '/api/tournament', auth: 'none', run: async ({ env, ctx, request }) => cachedPublic(request, env, ctx, () => styledBoard(env)) },

  { method: 'POST', path: '/api/tournament/submit', auth: 'player', run: async ({ env, player, body }) => {
    const v = validateCatch(body.catch);
    if (!v.ok) {
      // An honest game never sends these. Three in a day flag the player; the entry is refused either way.
      if (HARD_REASONS.has(v.reason)) {
        const strike = await players(env).strike(player.id, `impossible tournament entry: ${v.reason}`);
        if (strike.flagged) await setFlag(env, player.id, `impossible tournament entry: ${v.reason}`);
      }
      throw new HttpError(400, 'bad_catch', { reason: v.reason });
    }
    const res = await tournament(env).submit(player.id, player.name, v.claim, v.price);
    if (res.error) throw new HttpError(429, res.error, { retryMs: res.retryMs });
    return json(res);
  } },

  { method: 'GET', path: '/api/tournament/me', auth: 'player', run: async ({ env, player }) => json(await tournament(env).me(player.id)) },

  { method: 'POST', path: '/api/tournament/claim', auth: 'player', run: async ({ env, player, body }) => {
    if (!isInt(body.week, 0, 100000)) throw new HttpError(400, 'bad_week');
    const res = await tournament(env).claim(player.id, body.week);
    if (res.error) throw new HttpError(res.error === 'claimed' ? 409 : 404, res.error);
    return json(res);
  } },

  // ---- public profiles: what a player chooses to show other players ----
  { method: 'POST', path: '/api/profile', auth: 'player', run: async ({ env, player, body }) => {
    const v = validateProfile(body.profile);
    if (!v.ok) throw new HttpError(400, 'bad_profile', { reason: v.reason });
    limit(`prof:${player.id}`, 3, 1000 / Math.max(1000, cfg(env).profilePutMinMs));
    const res = await players(env).putProfile(player.id, v.profile);
    if (res.error) throw new HttpError(401, res.error);
    return json({ ok: true });
  } },

  { method: 'GET', path: '/api/players/search', auth: 'none', run: async ({ env, url, request }) => {
    const q = (url.searchParams.get('q') ?? '').trim();
    if (!SEARCH_RE.test(q)) throw new HttpError(400, 'bad_query');
    limit(`search:${request.headers.get('cf-connecting-ip') ?? 'local'}`, 10, 0.5);
    const rows = await players(env).search(q, 10);
    return json({ players: rows.map((r) => ({ code: formatCode(r.id), name: r.name })) });
  } },

  { method: 'GET', path: '/api/profile', auth: 'none', run: async ({ env, url }) => {
    const id = parseCode(url.searchParams.get('code') ?? '');
    if (!id) throw new HttpError(400, 'bad_code');
    const row = await players(env).getProfile(id);
    if (!row) throw new HttpError(404, 'no_such_player');
    return json({ id: row.id, code: formatCode(row.id), name: row.name, profile: row.profile, updatedAt: row.updatedAt, friends: row.friends, photo: row.photo });
  } },

  // everything about me that changes slowly: pending rewards and my part in the current fight
  { method: 'GET', path: '/api/me', auth: 'player', run: async ({ env, player }) => json({ player: { id: player.id, name: player.name, code: formatCode(player.id) }, boss: await world(env).bossMe(player.id) }) },

  // ---- players: a heartbeat (who is online, and any gifts waiting) and gift claims ----
  { method: 'POST', path: '/api/ping', auth: 'player', run: async ({ env, player, body, request }) => {
    limit(`ping:${player.id}`, 3, 1 / 20);
    const level = isInt(body.level, 1, 1000) ? body.level : null;
    // the heartbeat also credits real playtime and may make an invite count (see PlayersDO.touch)
    const seen = await players(env).touch(player.id, level, request.headers.get('cf-connecting-ip') ?? 'local');
    const loc = isId(body.loc) ? body.loc : null; // only used to count who is in Frozen Spikes
    return json({ ...(await world(env).ping(player.id, player.name, level, loc)), invite: { counted: !!seen.counted }, social: seen.social ?? { requests: 0, trades: 0 } });
  } },

  // ---- the Advent calendar. A display name is not needed, only the player's key ----
  { method: 'POST', path: '/api/advent/claim', auth: 'key', run: async ({ env, key, body }) => {
    if (!isId(body.runId) || !isInt(body.door, 1, XMAS.doorCount)) throw new HttpError(400, 'bad_claim');
    limit(`advent:${key.id}`, 20, 0.5);
    if (await isFlagged(env, key.id)) throw new HttpError(403, 'flagged');
    return done(await world(env).adventClaim(key.id, body.runId, body.door), 409);
  } },

  // ---- New Year 2026: one gift and one wish per player (see newyear-state.ts). A display name is not needed ----
  { method: 'POST', path: '/api/newyear/gift', auth: 'key', run: async ({ env, key }) => {
    limit(`ny:${key.id}`, 6, 0.2);
    if (await isFlagged(env, key.id)) throw new HttpError(403, 'flagged');
    return done(await world(env).nyGift(key.id), 409);
  } },
  { method: 'POST', path: '/api/newyear/wish', auth: 'key', run: async ({ env, key, body }) => {
    limit(`ny:${key.id}`, 6, 0.2);
    if (await isFlagged(env, key.id)) throw new HttpError(403, 'flagged');
    return done(await world(env).nyWish(key.id, { rodId: body.rodId, enchants: body.enchants }), 409);
  } },

  // ---- photo banners (see banner-store.ts): checked here, shown to nobody else until the owner says yes ----
  { method: 'GET', path: '/api/banner', auth: 'player', run: async ({ env, player }) => json(await players(env).bannerMine(player.id)) },
  { method: 'POST', path: '/api/banner', auth: 'player', maxBody: BANNER.w * BANNER.h + 200, run: async ({ env, player, body }) => {
    if (!isPixels(body.pixels)) throw new HttpError(400, 'bad_picture');
    const start = await players(env).bannerStart(player.id);
    if (start.error) return done(start, 409);
    const verdict = await checkBanner(env, body.pixels);
    if (verdict === 'unsafe') throw new HttpError(409, 'refused'); // nothing is kept
    return done(await players(env).bannerStore(player.id, body.pixels, verdict === 'safe'), 409);
  } },
  { method: 'POST', path: '/api/banner/remove', auth: 'player', run: async ({ env, player }) => json(await players(env).bannerRemove(player.id)) },
  { method: 'POST', path: '/api/banner/report', auth: 'player', run: async ({ env, player, body }) => {
    limit(`br:${player.id}`, 5, 1 / 600);
    return done(await players(env).bannerReport(codeOf(body)));
  } },
  { method: 'GET', path: '/api/admin/banners', auth: 'admin', run: async ({ env }) => json(await players(env).bannerList()) },
  { method: 'POST', path: '/api/admin/banners', auth: 'admin', run: async ({ env, body, ip }) => {
    const id = codeOf(body), kind: BannerKind = body.kind === 'reported' ? 'reported' : 'new';
    if (body.allow === true) { await world(env).adminAudit('banner.allow', { id }, ip); return done(await players(env).bannerAllow(id)); }
    if (typeof body.ok !== 'boolean') throw new HttpError(400, 'bad_answer');
    const res = await players(env).bannerDecide(id, kind, body.ok, body.ts);
    if (!res.error) await world(env).adminAudit(body.ok ? 'banner.yes' : 'banner.no', { id, kind }, ip);
    return done(res, 409);
  } },

  // ---- friends (see friends-store.ts) ----
  { method: 'GET', path: '/api/friends', auth: 'player', run: async ({ env, player }) => done(await players(env).friendList(player.id), 404) },
  { method: 'POST', path: '/api/friends/add', auth: 'player', run: async ({ env, player, body }) => {
    limit(`fa:${player.id}`, 10, 0.2);
    const link = typeof body.link === 'string' && LINK_CODE_RE.test(body.link) ? body.link : null;
    return done(await players(env).friendAdd(player.id, codeOf(body), link), 409);
  } },
  { method: 'POST', path: '/api/friends/remove', auth: 'player', run: async ({ env, player, body }) => done(await players(env).friendRemove(player.id, codeOf(body))) },
  { method: 'POST', path: '/api/friends/hide', auth: 'player', run: async ({ env, player, body }) => done(await players(env).friendHide(player.id, codeOf(body))) },
  { method: 'POST', path: '/api/friends/import', auth: 'player', run: async ({ env, player, body }) => {
    limit(`fi:${player.id}`, 3, 1 / 60);
    if (!Array.isArray(body.ids) || body.ids.length > FRIENDS.max) throw new HttpError(400, 'bad_list');
    return done(await players(env).friendImport(player.id, body.ids.map((x) => parseCode(String(x))).filter(Boolean) as string[]), 404);
  } },

  // ---- trades between friends (see trades-store.ts) ----
  { method: 'GET', path: '/api/trades', auth: 'player', run: async ({ env, player }) => json(await players(env).tradeList(player.id)) },
  { method: 'POST', path: '/api/trades/offer', auth: 'player', run: async ({ env, player, body }) => {
    if (!TRADE_KEY_RE.test((body.key ?? '') as string)) throw new HttpError(400, 'bad_key');
    return done(await players(env).tradeOffer(player.id, { key: body.key as string, to: codeOf(body), give: body.give, want: body.want }), 409);
  } },
  { method: 'POST', path: '/api/trades/answer', auth: 'player', run: async ({ env, player, body }) => {
    if (!TRADE_KEY_RE.test((body.key ?? '') as string)) throw new HttpError(400, 'bad_key');
    return done(await players(env).tradeAnswer(player.id, { id: tradeId(body), key: body.key as string, give: body.give }), 409);
  } },
  { method: 'POST', path: '/api/trades/accept', auth: 'player', run: async ({ env, player, body }) => done(await players(env).tradeAccept(player.id, tradeId(body)), 409) },
  { method: 'POST', path: '/api/trades/end', auth: 'player', run: async ({ env, player, body }) => done(await players(env).tradeEnd(player.id, tradeId(body)), 409) },
  { method: 'POST', path: '/api/trades/ack', auth: 'player', run: async ({ env, player, body }) => {
    if (!Array.isArray(body.ids) || body.ids.length > 50 || !body.ids.every((n) => isInt(n, 1, 1e12))) throw new HttpError(400, 'bad_list');
    return json(await players(env).tradeAck(player.id, body.ids as number[]));
  } },

  // ---- invites and the Friendship Rod: everything is decided here, the game only asks ----
  { method: 'GET', path: '/api/friendship', auth: 'player', run: async ({ env, player }) => done(await players(env).friendship(player.id), 404) },

  { method: 'POST', path: '/api/friendship/choose', auth: 'player', run: async ({ env, player, body }) => {
    const code = body.code == null ? null : formatCode(parseCode(String(body.code)) ?? '');
    if (body.code != null && !parseCode(String(body.code))) throw new HttpError(400, 'bad_code');
    return done(await players(env).chooseFriend(player.id, code), 409);
  } },

  { method: 'POST', path: '/api/friend-gift', auth: 'player', run: async ({ env, player, body }) => {
    limit(`fg:${player.id}`, 6, 1000 / Math.max(1, cfg(env).friendGiftMinIntervalMs)); // a short burst, then no faster than the configured interval
    const claim = body.catch as { rod?: unknown } | null | undefined;
    if (!claim || claim.rod !== 'friendshiprod') throw new HttpError(400, 'bad_rod'); // only a catch made with the Friendship Rod can be shared
    const v = validateCatch(claim);
    if (!v.ok) {
      if (HARD_REASONS.has(v.reason)) { const strike = await players(env).strike(player.id, `impossible friend gift: ${v.reason}`); if (strike.flagged) await setFlag(env, player.id, `impossible friend gift: ${v.reason}`); }
      throw new HttpError(400, 'bad_catch', { reason: v.reason });
    }
    if (!isGiftable(v.fish)) throw new HttpError(400, 'not_giftable'); // Exotic, Secret and global fish never travel
    const target = await players(env).friendTarget(player.id);
    if (target.error) throw new HttpError(409, target.error, { needed: target.needed });
    const res = await world(env).friendGift(player.id, player.name, target.receiver!.id, v.claim, v.fish.tier);
    if (res.error) throw new HttpError(res.error === 'too_fast' ? 429 : 409, res.error, { retryMs: res.retryMs });
    return json({ ok: true, to: target.receiver!.name, sentToday: res.sentToday });
  } },

  { method: 'POST', path: '/api/gifts/claim', auth: 'player', run: async ({ env, player, body }) => {
    if (!isInt(body.id, 1, 1e9)) throw new HttpError(400, 'bad_gift');
    return done(await world(env).claimGift(player.id, body.id), 409);
  } },

  // ---- admin panel routes: every one needs the ADMIN_KEY and is written to the audit log ----
  { method: 'GET', path: '/api/admin/overview', auth: 'admin', run: async ({ env }) => json(await world(env).adminOverview(await players(env).listFlagged())) },
  { method: 'GET', path: '/api/admin/audit', auth: 'admin', run: async ({ env, url }) => json({ audit: await world(env).getAudit(Number(url.searchParams.get('limit') ?? 100) || 100) }) },
  { method: 'POST', path: '/api/admin/event/start', auth: 'admin', run: async ({ env, body, ip }) => {
    if (!isId(body.id)) throw new HttpError(400, 'bad_event');
    if (body.minutes != null && !isInt(body.minutes, 1, 1440)) throw new HttpError(400, 'bad_minutes');
    return done(await world(env).adminStartEvent(body.id, body.minutes, ip, await players(env).registeredIds()));
  } },
  { method: 'POST', path: '/api/admin/event/stop', auth: 'admin', run: async ({ env, body, ip }) => {
    if (body.id != null && !isId(body.id)) throw new HttpError(400, 'bad_event');
    return done(await world(env).adminStopEvent((body.id ?? null) as string | null, ip));
  } },
  // the Christmas Event (see xmas-state.ts)
  { method: 'POST', path: '/api/admin/xmas/start', auth: 'admin', run: async ({ env, body, ip }) => done(await world(env).adminXmasStart(body.days, ip)) },
  { method: 'POST', path: '/api/admin/xmas/stop', auth: 'admin', run: async ({ env, ip }) => done(await world(env).adminXmasStop(ip), 409) },
  { method: 'POST', path: '/api/admin/xmas/extend', auth: 'admin', run: async ({ env, body, ip }) => done(await world(env).adminXmasExtend(body.days, ip)) },
  { method: 'POST', path: '/api/admin/xmas/skip', auth: 'admin', run: async ({ env, ip }) => done(await world(env).adminXmasSkip(ip), 409) },
  { method: 'POST', path: '/api/admin/xmas/end', auth: 'admin', run: async ({ env, body, ip }) => done(await world(env).adminXmasEnd(body.endTime, ip), 409) },
  // who the owner is: admin rods can only be given to this player
  { method: 'POST', path: '/api/admin/owner', auth: 'admin', run: async ({ env, body, ip }) => {
    const id = parseCode(String(body.code ?? ''));
    if (!id || !(await players(env).getPlayer(id))) throw new HttpError(404, 'not_found');
    return done(await world(env).adminSetOwner(id, ip));
  } },
  // the NULL biome (see null-state.ts)
  { method: 'POST', path: '/api/admin/null/start', auth: 'admin', run: async ({ env, body, ip }) => {
    if (body.minutes != null && !isInt(body.minutes, 1, NULLB.maxAdminMinutes)) throw new HttpError(400, 'bad_minutes');
    return done(await world(env).adminNullStart((body.minutes ?? null) as number | null, ip), 409);
  } },
  { method: 'POST', path: '/api/admin/null/stop', auth: 'admin', run: async ({ env, ip }) => done(await world(env).adminNullStop(ip), 409) },
  { method: 'POST', path: '/api/admin/world', auth: 'admin', run: async ({ env, body, ip }) => {
    if (body.minutes != null && !isInt(body.minutes, 1, 1440)) throw new HttpError(400, 'bad_minutes');
    return done(await world(env).adminSetWorld({ season: body.season, night: body.night, weather: body.weather, minutes: body.minutes }, ip));
  } },
  { method: 'POST', path: '/api/admin/world/clear', auth: 'admin', run: async ({ env, ip }) => done(await world(env).adminClearWorld(ip)) },
  { method: 'POST', path: '/api/admin/fish/spawn', auth: 'admin', run: async ({ env, body, ip }) => done(await world(env).adminSpawnFish(String(body.species), ip)) },
  { method: 'POST', path: '/api/admin/fish/reset', auth: 'admin', run: async ({ env, ip }) => done(await world(env).adminResetCounters(ip)) },
  { method: 'POST', path: '/api/admin/boss/start', auth: 'admin', run: async ({ env, ip }) => done(await world(env).adminStartBoss(ip), 409) },
  { method: 'POST', path: '/api/admin/announce', auth: 'admin', run: async ({ env, body, ip }) => done(await world(env).adminAnnounce(body.text, ip)) },
  { method: 'POST', path: '/api/admin/gift', auth: 'admin', run: async ({ env, body, ip }) => done(await world(env).adminCreateGift({ target: body.target, player: body.player ? parseCode(String(body.player)) : undefined, gift: body.gift, note: body.note, registered: body.target === 'online' ? await players(env).registeredIds() : [] }, ip)) },
  { method: 'POST', path: '/api/admin/player/flag', auth: 'admin', run: async ({ env, body, ip }) => {
    const id = parseCode(String(body.code ?? ''));
    if (!id) throw new HttpError(400, 'bad_code');
    if (body.flag === false) {
      const res = await players(env).unflag(id);
      if (!res.error) { await tournament(env).setHidden(id, false); flaggedCache.until = 0; }
      await world(env).adminAudit('player.unflag', { id }, ip);
      return done(res, 404);
    }
    const res = await setFlag(env, id, String(body.reason ?? 'flagged by admin'));
    await world(env).adminAudit('player.flag', { id, reason: body.reason ?? null }, ip);
    return done(res, 404);
  } },
  { method: 'POST', path: '/api/admin/consolation/freeze', auth: 'admin', run: async ({ env, ip }) => done(await world(env).freezeLegacyConsolation(await players(env).registeredIds(), ip)) },
  { method: 'POST', path: '/api/admin/restock', auth: 'admin', run: async ({ env, body, ip }) => {
    const id = body.species ?? null;
    if (id !== null && !isId(id)) throw new HttpError(400, 'bad_species');
    const amount = body.amount == null ? null : body.amount;
    if (amount !== null && !(Number.isInteger(amount) && (amount as number) >= 1 && (amount as number) <= 50)) throw new HttpError(400, 'bad_amount');
    await world(env).adminAudit('fish.restock', { species: id, amount }, ip);
    return done(await world(env).restock(id as string | null, amount as number | null));
  } },

  // ---- test-only: only exist when ALLOW_TEST_HOOKS is "true" (never set it in production) ----
  { method: 'POST', path: '/api/dev/species', auth: 'dev', run: async ({ env, body }) => json(await world(env).devSetSpecies(String(body.id), Number(body.left))) },
  { method: 'POST', path: '/api/dev/play', auth: 'dev', run: async ({ env, body }) => json(await players(env).devPlay(parseCode(String(body.code ?? '')) as string, Number(body.ms) || 0)) },
  { method: 'POST', path: '/api/dev/time', auth: 'dev', run: async ({ env, body }) => {
    const ms = Number(body.offsetMs) || 0;
    return json({ world: await world(env).devOffset(ms), tournament: await tournament(env).devOffset(ms), players: await players(env).devOffset(ms) });
  } },
  { method: 'POST', path: '/api/dev/null-chance', auth: 'dev', run: async ({ env, body }) => json(await world(env).devNullChance(Number(body.p))) },
  { method: 'POST', path: '/api/dev/boss-hp', auth: 'dev', run: async ({ env, body }) => json(await world(env).devBossHp(Number(body.hp))) },
  { method: 'POST', path: '/api/dev/wake', auth: 'dev', run: async ({ env, body }) => json(await world(env).devWake(Number(body.value))) },
  { method: 'POST', path: '/api/dev/banner-check', auth: 'dev', run: async ({ body }) => { setFakeVerdict((body.verdict ?? null) as Parameters<typeof setFakeVerdict>[0]); return json({ ok: true }); } },
  { method: 'POST', path: '/api/dev/reset', auth: 'dev', run: async ({ env }) => {
    setFakeVerdict(null);
    nameCache.clear();
    buckets.clear();
    adminFails.clear();
    flaggedCache.until = 0;
    return json({ world: await world(env).devReset(), players: await players(env).devReset(), tournament: await tournament(env).devReset() });
  } },
];

const BY_ROUTE = new Map(ROUTES.map((r) => [`${r.method} ${r.path}`, r]));

async function handle(request: Request, env: Env, ctx: ExecutionContext) {
  const url = new URL(request.url);
  const route = BY_ROUTE.get(`${request.method} ${url.pathname.replace(/\/$/, '')}`);
  if (!route) throw new HttpError(404, 'not_found');
  const cfg = readConfig(env);

  limit(`ip:${request.headers.get('cf-connecting-ip') ?? 'local'}`, 120, 4);

  let key: Key | null = null, player: Player | null = null, ip: string | null = null;
  if (route.auth === 'dev') {
    if (env.ALLOW_TEST_HOOKS !== 'true') throw new HttpError(404, 'not_found');
  } else if (route.auth === 'admin') {
    ip = await adminAuth(request, env);
  } else if (route.auth === 'key') {
    key = await keyFromRequest(request);
  } else if (route.auth === 'player') {
    player = await playerFrom(request, env);
    limit(`p:${player.id}`, 40, 2);
  }

  const body = request.method === 'GET' ? {} : await readBody(request, route.maxBody ?? cfg.maxBodyBytes);
  return (route.run as Run<object>)({ env, ctx, request, url, body, key, player, ip });
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext) {
    const origin = request.headers.get('origin');
    const cors = corsFor(origin, env);
    if (cors === null) return json({ error: 'origin_not_allowed' }, 403);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    try {
      return withHeaders(await handle(request, env, ctx), cors);
    } catch (err) {
      if (err instanceof HttpError) {
        const headers: Record<string, string> = { ...cors };
        if (err.extra?.retryAfter) headers['retry-after'] = String(err.extra.retryAfter);
        return json({ error: err.code, ...err.extra }, err.status, headers);
      }
      console.error('unhandled', (err as Error | null)?.message ?? err);
      // Includes Durable Object errors such as running past the free daily limits.
      return json({ error: 'unavailable' }, 503, cors);
    }
  },
};
