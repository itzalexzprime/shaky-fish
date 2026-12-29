import { store } from '../systems/store.ts';
import { bus } from '../systems/bus.ts';
import { DEFAULTS } from '../../shared/config.ts';
import { isGiftable } from '../../shared/friends.ts';
import * as net from './net.ts';
import type { BagFish, Fish, Rod } from '../../shared/types.ts';

// What the server has recorded about my invites and my linked friend, cached in the save (save.friendship) so the rod shop and the invite quest
// can read it offline. The server decides everything; this file only asks and shows.
const REFRESH_MS = 5 * 60 * 1000;
let lastFetch = 0;

export async function refresh(force = false) {
  if (!net.canAct()) return store.get().friendship;
  if (!force && Date.now() - lastFetch < REFRESH_MS) return store.get().friendship;
  lastFetch = Date.now();
  const r = await net.authed('GET', '/api/friendship');
  if (r.ok && JSON.stringify(r.data) !== JSON.stringify(store.get().friendship)) {
    store.set({ friendship: r.data });
    bus.emit('friends', {}); // redraws the World tab if it is open
  }
  return store.get().friendship;
}

export async function chooseFriend(code: string | null) {
  const r = await net.authed('POST', '/api/friendship/choose', { body: { code } });
  if (r.ok) await refresh(true);
  return r;
}

// Power of Friendship: sometimes a COPY of the catch goes to the linked friend (the player keeps theirs). The chance is rolled here, but the
// server checks the fish, the link, the levels and every daily limit, so a changed game cannot send more than the rules allow.
export async function maybeSendCopy(item: BagFish, fish: Fish, rod: Rod) {
  if (!rod.effects?.friendship || !store.get().friendship?.friend) return;
  if (!isGiftable(fish) || Math.random() >= DEFAULTS.friendGiftChance || !net.canAct()) return;
  const r = await net.authed('POST', '/api/friend-gift', { body: { catch: { fishId: item.fishId, kg: item.kg, size: item.size ?? null, mutations: [...item.mutations], rod: rod.id } } });
  bus.emit('friend-gift', r.ok ? { ok: true, to: r.data.to } : { ok: false, error: r.data?.error, needed: r.data?.needed });
  if (!r.ok && (r.data?.error === 'not_linked' || r.data?.error === 'no_friend')) refresh(true);
}

net.onAfterPoll(() => refresh(false));
