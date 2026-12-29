import { store } from '../systems/store.ts';
import { bus } from '../systems/bus.ts';
import { rememberLinkCode } from './referral.ts';
import * as net from './net.ts';
import type { ApiResult } from './api.ts';
import type { Friend } from '../../shared/types.ts';

// My friend list. The server keeps it; the save holds the last answer ([{ id, name, level, mutual }]) so it can be read offline.
export interface FriendRequest { id: string; name: string; level?: number }
let requests: FriendRequest[] = []; // players who added me and wait for an answer: [{ id, name, level }]
let last = 0;
const REFRESH_MS = 60000;

export const friendRequests = () => requests;
export const mutualFriends = () => store.get().friends.filter((f) => f.mutual);

export async function refresh(force = false) {
  if (!net.canAct() || (!force && Date.now() - last < REFRESH_MS)) return false;
  last = Date.now();
  // before this update the list lived only in the save: hand it over once
  if (!store.get().friendsImported) {
    const ids = store.get().friends.map((f) => f.id);
    if (ids.length && !(await net.authed('POST', '/api/friends/import', { body: { ids: ids.slice(0, 100) } })).ok) return false;
    store.set({ friendsImported: true });
  }
  const r = await net.authed('GET', '/api/friends');
  if (!r.ok) return false;
  rememberLinkCode(r.data.linkCode);
  requests = r.data.requests;
  const friends = r.data.friends.map(({ id, name, level, mutual }: Friend) => ({ id, name, level, mutual }));
  if (JSON.stringify(friends) !== JSON.stringify(store.get().friends)) store.set({ friends });
  bus.emit('friends', {});
  return true;
}

const WHY: Record<string, string> = {
  self: 'That is your own link', no_such_player: 'That player does not exist any more', flagged: 'Friends are off for this player', list_full: 'Your friend list is full',
  their_list_full: 'Their friend list is full', too_many_requests: 'That is enough requests for today', other_tab: 'The game is open in another tab',
};
const reason = (r: ApiResult) => WHY[r.data?.error] ?? 'Could not reach the server. Try again in a moment';

async function act(path: string, body: unknown): Promise<{ ok: boolean; reason?: string; mutual?: boolean; name?: string; id?: string; code?: string }> {
  const r = await net.authed('POST', path, { body });
  if (r.ok) await refresh(true);
  return r.ok ? { ok: true, ...r.data } : { ok: false, reason: reason(r) };
}
// link: the secret code from their link. With it both sides are added at once; without it they get a request.
export const add = (id: string, link: string | null = null) => act('/api/friends/add', { code: id, ...(link ? { link } : {}) });
export const remove = (id: string) => act('/api/friends/remove', { code: id });
export const hide = (id: string) => act('/api/friends/hide', { code: id });

net.onAfterPoll(() => (Date.now() - last > 5 * REFRESH_MS ? refresh(true) : false)); // now and then; the heartbeat reports new requests at once
bus.on('social', ({ requests: n }: { requests: number }) => { if (n !== requests.length) refresh(true); }); // the heartbeat says the number of requests changed
