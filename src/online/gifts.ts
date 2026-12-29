import { bus } from '../systems/bus.ts';
import { store } from '../systems/store.ts';
import { applyGift } from '../systems/actions.ts';
import * as net from './net.ts';
import * as friendship from './friendship.ts';

// Gifts from the admin panel. A heartbeat tells the server the player is here (so "all online players" works) and brings back any gifts
// waiting. It runs about every two minutes, and straight away when the server says a new gift exists.
const PING_MS = 2 * 60 * 1000;
let lastPing = 0;
let lastGiftRev: number | null = null;
let busy = false;

async function claim(gift: { id: number; kind: string; note: string }) {
  const r = await net.authed('POST', '/api/gifts/claim', { body: { id: gift.id } });
  if (!r.ok) return;
  const shown = applyGift(r.data.gift); // the one place a gift enters the save
  bus.emit('gift', { ...shown, note: gift.note, from: r.data.gift.from ?? null }); // a friend's name for a Friendship Rod copy, nothing for Itz's gifts
}

net.onAfterPoll(async () => {
  if (busy || !net.canAct() || (typeof document !== 'undefined' && document.hidden)) return;
  const rev = net.getWorld()?.admin?.giftRev ?? null;
  const due = Date.now() - lastPing >= PING_MS || (rev != null && rev !== lastGiftRev);
  if (!due) return;
  busy = true;
  try {
    lastPing = Date.now();
    lastGiftRev = rev;
    const r = await net.authed('POST', '/api/ping', { body: { level: store.get().level, loc: store.get().location } });
    if (!r.ok) return;
    if (r.data.social) bus.emit('social', r.data.social);
    for (const gift of r.data.gifts ?? []) await claim(gift);
    if (r.data.invite?.counted) friendship.refresh(true); // an invite just started to count: the rod and the quest may have opened
  } finally { busy = false; }
});
