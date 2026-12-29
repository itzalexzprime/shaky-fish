import { store } from '../systems/store.ts';
import { bus } from '../systems/bus.ts';
import { itemPrice } from '../systems/roll.ts';
import { fishById } from '../data/fish.ts';
import * as nullbiome from '../systems/nullbiome.ts';
import { packFish, tradeProblem } from '../../shared/trades.ts';
import * as net from './net.ts';
import type { ApiResult } from './api.ts';
import type { BagFish, Dict, PendingTrade, Save, SentFish } from '../../shared/types.ts';
import type { TradeFish } from '../../shared/trades.ts';

export interface Trade {
  id: number; mine: boolean; status: 'open' | 'countered' | 'done' | 'declined' | 'cancelled' | 'expired'; with: { id: string; name: string; level: number }; endsAt: number;
  give: TradeFish[]; want: string[]; back: TradeFish[];
}
export interface Delivery { id: number; why: string; from: string | null; items: TradeFish[] }
export interface TradeResult { ok: boolean; status?: string; reason?: string; needed?: number }

// Trades between friends. Nothing here may lose or double a fish, whatever happens to the connection:
//   save.trades.out  key -> { path, body, items }: fish that left the bag for a request whose answer has not arrived. It is sent again with the
//                    same key until the server answers; if the server says no, the fish go back into the bag.
//   save.trades.sent fish that went to a trade, so a linked device that still has them in its bag does not keep a copy (mergeTrades)
//   save.trades.got  numbers of the deliveries already put in the bag, so a delivery that is offered twice counts once.
let state: { level: number; trades: Trade[] } = { level: 1, trades: [] };
let waiting = 0; // from the heartbeat: trades and deliveries on the server
let last = 0;
let chain: Promise<unknown> = Promise.resolve();
const inTurn = <T>(fn: () => Promise<T>): Promise<T> => { const run = chain.then(fn, fn); chain = run.catch(() => {}); return run; }; // one at a time

export const getTrades = () => state;
export const myTurn = (t: Trade) => (t.mine ? t.status === 'countered' : t.status === 'open');
export const tradeDot = () => state.trades.some(myTurn);
const saved = () => store.get().trades;

const newKey = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');

// Fish that arrive get a new number here. They are recorded as given, because this player's rods may not be able to roll them.
function putInBag(list: TradeFish[], delivery: number, trades: Save['trades']) {
  const s = store.get();
  let uid = s.nextUid;
  const items: BagFish[] = list.filter((i) => fishById[i.fishId]).map((i) => ({ uid: uid++, ...packFish(i), price: itemPrice(fishById[i.fishId], i), delivery }));
  store.set({ bag: [...s.bag, ...items], nextUid: uid, legit: { ...s.legit, uids: [...s.legit.uids, ...items.map((i) => i.uid)] }, trades });
  if (!nullbiome.isOpen()) nullbiome.settleNullFish(); // NULL fish that come home after the NULL closed are paid out at once
}

// A linked device may have received this delivery and already traded some of it on. Those fish are gone: one is left out for each one sent.
export function notYetSent(d: Pick<Delivery, 'id' | 'items'>, sent: SentFish[]): TradeFish[] {
  const gone = sent.filter((x) => x.delivery === d.id);
  return d.items.filter((i) => {
    const at = gone.findIndex((x) => x.fishId === i.fishId && x.kg === i.kg);
    if (at >= 0) gone.splice(at, 1);
    return at < 0;
  });
}
// Fish of a refused request come home. After two devices were joined their number may be taken by now, then they get a new one.
function comeHome(items: BagFish[], key: string) {
  const s = store.get(), taken = new Set(s.bag.map((i) => i.uid)), back = new Set(items.map((i) => i.uid));
  let nextUid = s.nextUid;
  const legit = [...s.legit.uids];
  const home = items.map((i) => {
    if (!taken.has(i.uid)) return i;
    const uid = nextUid++;
    legit.push(uid);
    return { ...i, uid };
  });
  store.set({ bag: [...s.bag, ...home], nextUid, legit: { ...s.legit, uids: legit }, trades: { ...s.trades, out: without(s.trades.out, key), sent: s.trades.sent.filter((x) => !back.has(x.uid)) } });
}

const without = <V>(o: Dict<V>, k: string): Dict<V> => Object.fromEntries(Object.entries(o).filter(([key]) => key !== k));
const REFUSED = new Set([400, 403, 404, 409]); // the server read the request and said no; anything else may still arrive

async function send(key: string): Promise<ApiResult | { ok: true; status?: undefined; data?: undefined }> {
  const p = saved().out[key];
  if (!p) return { ok: true };
  const r = await net.authed('POST', p.path, { body: { ...p.body, key, give: p.items.map(packFish) } });
  if (r.ok) store.set({ trades: { ...saved(), out: without(saved().out, key) } });
  else if (REFUSED.has(r.status) && saved().out[key]) {
    comeHome(p.items, key);
    if (!nullbiome.isOpen()) nullbiome.settleNullFish();
  }
  return r;
}

const WHY: Record<string, string> = {
  not_friends: 'You two are not friends yet. They have to add you back', flagged: 'Trades are off for this player', too_many_open: 'You have too many open offers', too_many_today: 'That is enough offers for today',
  closed: 'This trade is already over', no_such_trade: 'This trade is already over', bad_fish: 'One of these fish cannot be traded', admin_fish: 'Fish caught with an admin rod cannot be traded', unfair: 'The cheaper side is worth too little',
  other_tab: 'The game is open in another tab', locked: 'Online features are off for this save',
};
const result = (r: ApiResult | { ok: true; data?: undefined }): TradeResult => (r.ok ? { ok: true, status: r.data?.status } : { ok: false, reason: WHY[r.data?.error] ?? 'Could not reach the server. Your fish are safe and it will try again by itself', needed: r.data?.needed });

function park(uids: number[], path: string, body: Dict<unknown>): { key?: string; reason?: string } {
  if (!net.canAct() || store.isFrozen()) return { reason: 'Could not reach the server. Try again in a moment' };
  const s = store.get(), items = s.bag.filter((i) => uids.includes(i.uid)) as BagFish[]; // junk is turned away on the next line
  if (!items.length || items.length !== uids.length || items.some(tradeProblem)) return { reason: 'One of these fish cannot be traded' };
  const key = newKey();
  store.set({ bag: s.bag.filter((i) => !uids.includes(i.uid)), trades: { ...s.trades, out: { ...s.trades.out, [key]: { path, body, items } }, sent: [...s.trades.sent, ...items.map(({ uid, fishId, kg, delivery }) => ({ uid, fishId, kg, ...(delivery ? { delivery } : {}) }))].slice(-1000) } });
  return { key };
}
const sendFish = (uids: number[], path: string, body: Dict<unknown>) => inTurn(async () => {
  const p = park(uids, path, body);
  if (!p.key) return { ok: false, reason: p.reason };
  const r = await send(p.key);
  await load();
  return result(r);
});

export const offer = (friendId: string, uids: number[], want: string[]) => sendFish(uids, '/api/trades/offer', { code: friendId, want });
export const answer = (id: number, uids: number[]) => sendFish(uids, '/api/trades/answer', { id });
const act = (path: string, id: number) => inTurn(async () => { const r = await net.authed('POST', path, { body: { id } }); await load(); return result(r); });
export const accept = (id: number) => act('/api/trades/accept', id);
export const end = (id: number) => act('/api/trades/end', id);

async function load() {
  last = Date.now();
  const r = await net.authed('GET', '/api/trades');
  if (!r.ok) return;
  state = { level: r.data.level, trades: r.data.trades };
  const all: Delivery[] = r.data.deliveries;
  for (const d of [...all, ...((r.data.recent ?? []) as Delivery[])]) {
    if (saved().got.includes(d.id)) continue;
    const items = notYetSent(d, saved().sent);
    putInBag(items, d.id, { ...saved(), got: [...saved().got, d.id].slice(-1000) }); // far more than the server ever offers again
    if (items.length) bus.emit('trade-arrived', { ...d, items });
  }
  store.flush(); // written down before the server is told it may forget them
  if (all.length && !store.isFrozen()) await net.authed('POST', '/api/trades/ack', { body: { ids: all.map((d) => d.id) } });
  waiting = state.trades.filter(myTurn).length;
  bus.emit('friends', {});
}

export const refresh = (force = false) => inTurn(async () => {
  if (!net.canAct() || store.isFrozen()) return;
  for (const key of Object.keys(saved().out)) await send(key);
  if (force || Date.now() - last > 5 * 60000) await load();
});

net.onAfterPoll(() => { if (Object.keys(saved().out).length || !last) refresh(!last); });
bus.on('social', ({ trades }: { trades: number }) => { if (trades !== waiting || trades) { waiting = trades; refresh(true); } });
