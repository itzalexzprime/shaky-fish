import { store } from '../systems/store.js';
import { bus } from '../systems/bus.js';
import { itemPrice } from '../systems/roll.js';
import { fishById } from '../data/fish.js';
import * as nullbiome from '../systems/nullbiome.js';
import { packFish, tradeProblem } from '../../shared/trades.js';
import * as net from './net.js';

// Trades between friends. Nothing here may lose or double a fish, whatever happens to the connection:
//   save.trades.out  key -> { path, body, items }: fish that left the bag for a request whose answer has not arrived. It is sent again with the
//                    same key until the server answers; if the server says no, the fish go back into the bag.
//   save.trades.got  numbers of the deliveries already put in the bag, so a delivery that is offered twice counts once.
let state = { level: 1, trades: [] };
let waiting = 0; // from the heartbeat: trades and deliveries on the server
let last = 0;
let chain = Promise.resolve();
const inTurn = (fn) => { const run = chain.then(fn, fn); chain = run.catch(() => {}); return run; }; // one at a time

export const getTrades = () => state;
export const myTurn = (t) => (t.mine ? t.status === 'countered' : t.status === 'open');
export const tradeDot = () => state.trades.some(myTurn);
const saved = () => store.get().trades;

const newKey = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');

// Fish that arrive get a new number here. They are recorded as given, because this player's rods may not be able to roll them.
function putInBag(list, trades) {
  const s = store.get();
  let uid = s.nextUid;
  const items = list.filter((i) => fishById[i.fishId]).map((i) => ({ uid: uid++, ...packFish(i), price: itemPrice(fishById[i.fishId], i) }));
  store.set({ bag: [...s.bag, ...items], nextUid: uid, legit: { ...s.legit, uids: [...s.legit.uids, ...items.map((i) => i.uid)] }, trades });
  if (!nullbiome.isOpen()) nullbiome.settleNullFish(); // NULL fish that come home after the NULL closed are paid out at once
}

const without = (o, k) => Object.fromEntries(Object.entries(o).filter(([key]) => key !== k));
const REFUSED = new Set([400, 403, 404, 409]); // the server read the request and said no; anything else may still arrive

async function send(key) {
  const p = saved().out[key];
  if (!p) return { ok: true };
  const r = await net.authed('POST', p.path, { body: { ...p.body, key, give: p.items.map(packFish) } });
  if (r.ok) store.set({ trades: { ...saved(), out: without(saved().out, key) } });
  else if (REFUSED.has(r.status) && saved().out[key]) {
    store.set({ bag: [...store.get().bag, ...p.items], trades: { ...saved(), out: without(saved().out, key) } });
    if (!nullbiome.isOpen()) nullbiome.settleNullFish();
  }
  return r;
}

const WHY = {
  not_friends: 'You two are not friends yet. They have to add you back', flagged: 'Trades are off for this player', too_many_open: 'You have too many open offers', too_many_today: 'That is enough offers for today',
  closed: 'This trade is already over', no_such_trade: 'This trade is already over', bad_fish: 'One of these fish cannot be traded', admin_fish: 'Fish caught with an admin rod cannot be traded', unfair: 'The cheaper side is worth too little',
  other_tab: 'The game is open in another tab', locked: 'Online features are off for this save',
};
const result = (r) => (r.ok ? { ok: true, status: r.data?.status } : { ok: false, reason: WHY[r.data?.error] ?? 'Could not reach the server. Your fish are safe and it will try again by itself', needed: r.data?.needed });

function park(uids, path, body) {
  if (!net.canAct() || store.isFrozen()) return { reason: 'Could not reach the server. Try again in a moment' };
  const s = store.get(), items = s.bag.filter((i) => uids.includes(i.uid));
  if (!items.length || items.length !== uids.length || items.some(tradeProblem)) return { reason: 'One of these fish cannot be traded' };
  const key = newKey();
  store.set({ bag: s.bag.filter((i) => !uids.includes(i.uid)), trades: { ...s.trades, out: { ...s.trades.out, [key]: { path, body, items } } } });
  return { key };
}
const sendFish = (uids, path, body) => inTurn(async () => {
  const p = park(uids, path, body);
  if (!p.key) return { ok: false, reason: p.reason };
  const r = await send(p.key);
  await load();
  return result(r);
});

export const offer = (friendId, uids, want) => sendFish(uids, '/api/trades/offer', { code: friendId, want });
export const answer = (id, uids) => sendFish(uids, '/api/trades/answer', { id });
const act = (path, id) => inTurn(async () => { const r = await net.authed('POST', path, { body: { id } }); await load(); return result(r); });
export const accept = (id) => act('/api/trades/accept', id);
export const end = (id) => act('/api/trades/end', id);

async function load() {
  last = Date.now();
  const r = await net.authed('GET', '/api/trades');
  if (!r.ok) return;
  state = { level: r.data.level, trades: r.data.trades };
  const all = r.data.deliveries;
  for (const d of all) {
    if (saved().got.includes(d.id)) continue;
    putInBag(d.items, { ...saved(), got: [...saved().got, d.id].slice(-200) });
    bus.emit('trade-arrived', d);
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
bus.on('social', ({ trades }) => { if (trades !== waiting || trades) { waiting = trades; refresh(true); } });
