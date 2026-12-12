// Connecting another device to this account with a one-minute link. No screens here (see ui/link.js).
// Both devices keep the game; online/cloud.js keeps them in step afterwards.
import { request } from './api.js';
import { ensureIdentity, importIdentity } from './identity.js';
import { isLinked, syncedRev, rememberSync, snapshot, markOfSave, sync } from './cloud.js';
import { store, incomingProblem } from '../systems/store.js';
import { storageKey } from '../systems/storageKey.js';

const NOTE = storageKey('shakyfish.link.note'); // what to tell the player after the page reloads

export const leaveNote = (note) => localStorage.setItem(NOTE, note);
export const takeNote = () => { const n = localStorage.getItem(NOTE); localStorage.removeItem(NOTE); return n; };

export async function createLink() {
  await ensureIdentity();
  if (isLinked()) { // the other device must get this device's latest game
    const { status } = await sync();
    if (status === 'pulled') { location.reload(); return { ok: false, reason: 'network' }; }
    if (status === 'conflict') return { ok: false, reason: 'conflict' };
  }
  const { body, mark } = snapshot();
  const res = await request('POST', '/api/link/create', { body: { ...body, baseRev: syncedRev() } });
  if (!res.ok) return { ok: false, reason: res.data?.error ?? 'network' };
  if (!isLinked()) rememberSync(res.data.rev, mark);
  return { ok: true, code: res.data.code, expiresInMs: res.data.expiresInMs };
}

// 'waiting' | 'claimed' | 'done' | 'gone', or null when the server cannot be reached.
async function ask(path, code) {
  await ensureIdentity();
  const res = await request('POST', path, { body: { code } });
  return res.ok ? res.data.state : null;
}
export const linkState = (code) => ask('/api/link/status', code);
export const cancelLink = (code) => ask('/api/link/cancel', code);

// Joins the account behind a code: its key and its game are stored here. What was here is kept aside.
export async function joinAccount(code) {
  const res = await request('POST', '/api/link/claim', { body: { code }, auth: false });
  if (!res.ok) return { ok: false, reason: res.status === 404 ? 'expired' : res.data?.error ?? 'network' };
  const { bundle } = res.data;
  const problem = incomingProblem(bundle);
  if (problem) return { ok: false, reason: problem };
  const undo = [];
  try {
    const mark = markOfSave(bundle.save);
    undo.push(store.importSave(bundle, { keep: true }));
    undo.push(importIdentity(bundle));
    rememberSync(bundle.rev, mark);
  } catch (err) {
    console.warn('Could not store the account', err);
    undo.forEach((fn) => fn());
    return { ok: false, reason: 'storage' };
  }
  await request('POST', '/api/link/done', { body: { code }, auth: false }); // only tells the other screen
  leaveNote('joined');
  return { ok: true };
}
