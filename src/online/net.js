import { bus } from '../systems/bus.js';
import { store } from '../systems/store.js';
import { applyAdminState } from '../systems/adminState.js';
import { syncClock } from '../systems/nyclock.js';
import * as christmas from '../systems/christmas.js';
import * as nullbiome from '../systems/nullbiome.js';
import { whenHidden } from '../systems/lifecycle.js';
import { pendingRef, clearRef } from './referral.js';
import { getServerUrl } from './config.js';
import { request } from './api.js';
import { ensureIdentity, getIdentity, isRegistered, setLocalName, markUnregistered, validateName } from './identity.js';

// The online connection. Everything here is optional: when the server is missing, slow or over its free
// limits, status becomes 'offline' (or 'off' with no address) and the rest of the game carries on.
//   status: 'off' (no server address) | 'connecting' | 'online' | 'offline' | 'locked' (the save was modified)
const POLL_MS = 30000; // the world state is cached at the edge for a few seconds, so this is enough for events and gifts to land within about half a minute
const BACKOFF_MS = [5, 10, 20, 40, 80, 160, 300].map((s) => s * 1000); // after failures, wait longer each time

let status = 'off';
let world = null; // last public state from the server
let lastFeedId = null;
let failures = 0;
let timer = null;
let started = false;
let polling = false;
const pending = { wake: 0 }; // catches waiting to be reported (used in stage 3b)

function setStatus(next) {
  if (next === status) return;
  status = next;
  bus.emit('net', { status });
}

function schedule(ms) {
  clearTimeout(timer);
  timer = setTimeout(poll, ms);
}

// Announcements the player has not seen yet (never replays old history on first load).
function diffFeed(feed) {
  if (!Array.isArray(feed)) return;
  const newest = feed.length ? feed[0].id : 0; // an empty feed still counts as "seen", so the first real announcement shows
  if (lastFeedId == null) { lastFeedId = newest; return; }
  const fresh = feed.filter((f) => f.id > lastFeedId).reverse();
  lastFeedId = Math.max(lastFeedId, newest);
  if (fresh.length) bus.emit('announce', fresh);
}

export async function poll() {
  if (polling) return;
  polling = true;
  try {
    if (store.isModified()) { world = null; applyAdminState(null); setStatus('locked'); return; }
    if (!getServerUrl()) { setStatus('off'); return; }
    if (typeof document !== 'undefined' && document.hidden) return; // do not spend requests on a hidden tab
    if (status === 'off') setStatus('connecting');
    const r = await request('GET', '/api/state', { auth: false });
    if (r.ok && r.data?.species) {
      failures = 0;
      world = r.data;
      syncClock(r.data.serverTime);
      applyAdminState(r.data.admin, r.data.serverTime); // events and world overrides set from the admin panel
      if (r.data.admin) { christmas.sync(r.data.admin.xmas, r.data.serverTime); nullbiome.sync(r.data.admin.nullb ?? null, r.data.serverTime); }
      setStatus('online');
      diffFeed(r.data.feed);
      bus.emit('world', world);
      await afterPoll();
    } else {
      failures += 1;
      applyAdminState(null); // without the server there are no overrides: the normal clock runs
      setStatus('offline');
    }
  } finally {
    polling = false;
    if (typeof document === 'undefined' || !document.hidden) schedule(store.isModified() ? POLL_MS * 3 : getServerUrl() ? (failures ? BACKOFF_MS[Math.min(failures - 1, BACKOFF_MS.length - 1)] : POLL_MS) : POLL_MS * 3);
  }
}

// Things that piggyback on a successful poll (later stages add to this list).
const afterPollTasks = [];
export const onAfterPoll = (fn) => afterPollTasks.push(fn);
async function afterPoll() {
  if (getIdentity()?.name && !isRegistered()) await ensureRegistered(); // a name chosen offline
  for (const task of afterPollTasks) {
    try { await task(); } catch { /* an optional extra must never break the poll */ }
  }
}

whenHidden(() => clearTimeout(timer)); // no polling while the tab is hidden; coming back polls straight away (see start)

export function start() {
  if (started) return;
  started = true;
  bus.on('integrity', () => { world = null; poll(); bus.emit('world', null); });
  ensureIdentity().then(() => {
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (!document.hidden && getServerUrl()) poll(); });
    poll();
  });
}

// Called after the player changes the server address in Settings.
export function reconnect() {
  failures = 0;
  world = null;
  lastFeedId = null;
  setStatus(getServerUrl() ? 'connecting' : 'off');
  bus.emit('world', null);
  poll();
}

export const refreshSoon = () => { setTimeout(poll, 300); };
export const getStatus = () => status;
export const getWorld = () => world;
export const online = () => status === 'online' && !store.isModified();
export const canAct = () => online() && isRegistered();

export function statusLabel() {
  if (status === 'off') return 'Not set up';
  if (status === 'locked') return 'Online features are off';
  if (status === 'connecting') return 'Connecting…';
  if (status === 'online') return 'Online';
  return 'Offline';
}

// ---- name and registration ----
export async function setName(rawName) {
  await ensureIdentity();
  const v = validateName(rawName);
  if (!v.ok) return { ok: false, reason: v.reason };
  if (!online()) return { ok: false, offline: true, name: v.name, reason: 'The server is offline right now. Try again in a moment.' };
  const ref = pendingRef(); // from an invite link; the server decides whether it counts
  const r = await request('POST', '/api/register', { body: { name: v.name, ...(ref ? { ref } : {}) } });
  if (r.ok) { clearRef(); setLocalName(v.name, true); bus.emit('net', { status }); return { ok: true, name: v.name }; }
  const e = r.data?.error;
  if (e === 'name_taken') return { ok: false, reason: 'That name is taken. Try another.' };
  if (e === 'name_cooldown') return { ok: false, reason: 'You changed your name recently. Try again in a few minutes.' };
  if (e === 'bad_name') return { ok: false, reason: r.data.reason ?? 'Please choose a different name' };
  return { ok: false, offline: true, name: v.name, reason: 'Could not reach the server.' };
}

// Registers again if the server forgot us (for example after a server reset).
export async function ensureRegistered() {
  const id = getIdentity();
  if (!id?.name || id.registered || !online()) return isRegistered();
  const ref = pendingRef();
  const r = await request('POST', '/api/register', { body: { name: id.name, ...(ref ? { ref } : {}) } });
  if (r.ok) { clearRef(); setLocalName(id.name, true); bus.emit('net', { status }); }
  // picked while offline, and somebody else was faster: ask for another one (ui/username.js)
  else if (['name_taken', 'bad_name'].includes(r.data?.error)) { setLocalName(null, false); bus.emit('need-name', { taken: id.name }); }
  return r.ok;
}

// Any signed call can find out the server does not know us (a fresh or reset server). When that happens we
// register again with the same name and retry once, so the player never has to notice.
export async function authed(method, path, opts) {
  let res = await request(method, path, opts);
  if (res.status === 401 && res.data?.error === 'not_registered') {
    markUnregistered();
    if (await ensureRegistered()) res = await request(method, path, opts);
  }
  return res;
}

// ---- global fish ----
// Which global fish is at this spot right now, according to the last state?
export function globalAt(spot) {
  if (!world || !spot) return null;
  return world.species.find((s) => s.spot === spot && !s.gone) ?? null;
}

export async function requestHook(spot) {
  if (!canAct()) return null;
  const r = await authed('POST', '/api/hook', { body: { spot } });
  return r.ok ? r.data.hook ?? null : null;
}

export async function claimCatch(token) {
  if (!online()) return { error: 'offline' };
  let r = await authed('POST', '/api/catch', { body: { token } });
  if (r.data?.error === 'too_fast' && r.data.retryMs > 0 && r.data.retryMs < 9000) { // a strong rod can land it sooner than the server believes: wait, then ask again
    await new Promise((done) => setTimeout(done, r.data.retryMs + 150));
    r = await authed('POST', '/api/catch', { body: { token } });
  }
  if (r.ok) { setTimeout(poll, 300); return r.data; }
  return { error: r.data?.error ?? 'offline' };
}

export async function cancelHook(token) {
  if (!online()) return;
  await authed('POST', '/api/hook/cancel', { body: { token } });
}

export async function reportSecret(fishId) {
  if (!canAct()) return;
  await authed('POST', '/api/report', { body: { kind: 'secret', fishId } });
}

export async function reportAgonoic(fishId) {
  if (!canAct()) return;
  await authed('POST', '/api/report', { body: { kind: 'agonoic', fishId } });
}

export const claimMessages = {
  gone: 'Another angler landed the last one first. It slipped away.',
  limit: 'You have caught the most of this fish allowed. It slipped away.',
  expired: 'Too slow. The fish slipped the hook.',
  too_fast: 'The server did not believe that catch. It slipped away.',
  used: 'That catch was already counted.',
  bad_token: 'The server did not recognise that catch.',
  offline: 'Lost the connection. The fish slipped away.',
};

export { pending };
