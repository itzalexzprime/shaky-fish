import { h, fmt, raw } from './dom.ts';
import { icon } from './svg.ts';
import { icons } from '../art/icons.ts';
import { bus } from '../systems/bus.ts';
import { audio } from '../systems/audio.ts';
import { fish, fishById, tierLabel } from '../data/fish.ts';
import { displayName, itemPrice } from '../systems/roll.ts';
import { formatLeft } from '../systems/world.ts';
import { registerWorldView, toLocal } from './tabs-world.ts';
import { toast, sizeTag, mutationTags } from './overlays.ts';
import { TRADE, fairness, matchesWant, tradeProblem } from '../../shared/trades.ts';
import * as trades from '../online/trades.ts';
import * as friends from '../online/friends.ts';
import type { BagFish, Claim, Save } from '../../shared/types.ts';
import type { MenuCtx } from './menus-bridge.ts';
import type { On } from './dom.ts';
type Trade = ReturnType<typeof trades.getTrades>['trades'][number];
// A fish as a tile shows it: one from my bag, or one the server holds for a trade.
type TradeFish = Claim & { uid?: number; nullFish?: boolean; sweet?: boolean };
interface Table { trade?: Trade; friend: { id: string; name: string; level?: number }; give: Set<number>; want: string[]; shown: number }

// Friends > Trades: open offers, and the table where fish are laid out for a new offer or an answer.
const PAGE = 40;
let table: Table | null = null; // { trade?, friend, give: Set of uids, want: [species], shown }
let busy = false;
let first = true;

const priceNow = (i: TradeFish) => itemPrice(fishById[i.fishId], i);
const total = (list: TradeFish[]) => list.reduce((n, i) => n + priceNow(i), 0);
const redraw = (ctx: MenuCtx) => ctx.rerender(false);

function tile(i: TradeFish, on?: boolean, onclick?: () => void) {
  const f = fishById[i.fishId];
  const body = [h('img', { src: icons[f.id], alt: '', width: 100, height: 64 }), h('strong', {}, displayName(f, i.mutations ?? [])), h('span', { class: 'muted small' }, `${fmt(priceNow(i))} D`), h('span', { class: 'tags' }, i.nullFish ? h('span', { class: 'tag' }, 'NULL') : null, sizeTag(i.size), mutationTags(i.mutations ?? []))];
  return onclick ? h('button', { class: `trade-fish tier-${f.tier} ${on ? 'on' : ''}`, 'aria-pressed': on ? 'true' : 'false', onclick }, body) : h('div', { class: `trade-fish tier-${f.tier}` }, body);
}
const wanted = (ids: string[]) => ids.map((id) => h('div', { class: `trade-fish tier-${fishById[id].tier}` }, h('img', { src: icons[id], alt: '', width: 100, height: 64 }), h('strong', {}, fishById[id].name), h('span', { class: 'muted small' }, tierLabel(fishById[id]))));
const side = (label: string, tiles: HTMLElement[], note?: string) => h('div', { class: 'trade-side' }, h('h4', {}, label), h('div', { class: 'trade-row' }, tiles.length ? tiles : h('p', { class: 'muted' }, note)));

async function run<R extends { ok: boolean; reason?: string }>(ctx: MenuCtx, job: () => Promise<R>, okText: (r: R) => string) {
  if (busy) return;
  busy = true; redraw(ctx);
  const r = await job();
  busy = false;
  if (r.ok) { table = null; audio.play('gift'); toast(okText(r)); } else toast(r.reason);
  redraw(ctx);
}

// ---- one open trade ----
function tradeCard(t: Trade, state: Save, ctx: MenuCtx) {
  const mine = trades.myTurn(t), name = raw(t.with.name);
  const theirFish = t.mine ? t.back : t.give, myFish = t.mine ? t.give : t.back;
  const stop = h('button', { class: 'btn small ghost', disabled: busy, onclick: () => run(ctx, () => trades.end(t.id), () => 'Trade stopped. Everybody gets their fish back') }, t.mine && !mine ? 'Take it back' : 'No, thanks');
  const act = !mine ? h('span', { class: 'badge' }, 'Waiting for an answer')
    : t.mine ? h('button', { class: 'btn small go', disabled: busy, onclick: () => run(ctx, () => trades.accept(t.id), () => 'Traded! The fish are in your bag') }, 'Accept')
      : h('button', { class: 'btn small go', disabled: busy, onclick: () => { table = { trade: t, friend: t.with, give: new Set(), want: t.want, shown: PAGE }; ctx.rerender(true); } }, 'Pick your fish');
  return h('div', { class: `titan-card trade-card ${mine ? 'mine' : ''}` },
    h('div', { class: 'row between' }, h('strong', { class: 'titan-title' }, name), h('span', { class: 'muted small' }, 'Ends in ', h('b', { 'data-until': toLocal(t.endsAt) }, formatLeft(toLocal(t.endsAt) - Date.now())))),
    h('div', { class: 'trade-sides' },
      side('You give', myFish.length ? myFish.map((i) => tile(i)) : wanted(t.mine ? [] : t.want), t.want.length ? '' : 'Anything you like'),
      side('You get', theirFish.length ? theirFish.map((i) => tile(i)) : wanted(t.mine ? t.want : []), 'They decide')),
    h('div', { class: 'row gap end' }, stop, act));
}

// ---- the table: choose up to five fish ----
function tableView(state: Save, ctx: MenuCtx) {
  const T = table as Table, all = (state.bag.filter((i) => !tradeProblem(i)) as BagFish[]).sort((a, b) => (T.want.includes(b.fishId) && T.trade ? 1 : 0) - (T.want.includes(a.fishId) && T.trade ? 1 : 0) || priceNow(b) - priceNow(a));
  const chosen = all.filter((i) => T.give.has(i.uid)), value = total(chosen);
  const toggle = (uid: number) => { if (T.give.has(uid)) T.give.delete(uid); else if (T.give.size >= TRADE.maxFish) return toast(`Up to ${TRADE.maxFish} fish`); else T.give.add(uid); redraw(ctx); };
  let rule = null, note = 'Your friend answers with fish of their own. The cheaper side has to be worth something too, so nobody gets fooled';
  if (T.trade) {
    const theirs = total(T.trade.give);
    rule = fairness({ value: theirs, level: T.trade.with.level }, { value, level: trades.getTrades().level });
    note = !chosen.length ? `Their fish are worth ${fmt(theirs)} D` : !rule.ok ? `Too uneven. The cheaper side has to be worth at least ${fmt(rule.needed)} D` : matchesWant(chosen, T.want) ? 'Exactly what they asked for. The trade closes at once' : `Fair. ${T.trade.with.name} still has to say yes`;
  }
  const seen = fish.filter((f) => state.book[f.id] && !f.secret).sort((a, b) => b.tier - a.tier || a.name.localeCompare(b.name));
  const ask = T.trade ? null : h('div', {}, h('h4', {}, 'Ask for (you can leave this empty)'),
    h('div', { class: 'chips' }, T.want.map((id, n) => h('button', { class: 'chip-btn', 'aria-label': `Remove ${fishById[id].name}`, onclick: () => { T.want = T.want.filter((_, k) => k !== n); redraw(ctx); } }, fishById[id].name, ' ', icon('close', 16))),
      T.want.length < TRADE.maxFish ? h('select', { 'aria-label': 'Ask for a fish', onchange: (e: On<HTMLSelectElement>) => { if (e.target.value) { T.want = [...T.want, e.target.value]; e.target.blur(); redraw(ctx); } } }, h('option', { value: '' }, 'Add a fish'), seen.map((f) => h('option', { value: f.id }, f.name))) : null));
  const ready = chosen.length > 0 && (!rule || rule.ok);
  const send = h('button', { class: 'btn go', disabled: busy || !ready, onclick: () => run(ctx, () => (T.trade ? trades.answer(T.trade.id, [...T.give]) : trades.offer(T.friend.id, [...T.give], T.want)), (r) => (r.status === 'done' ? 'Traded! The fish are in your bag' : 'Sent. The fish wait safely until the trade ends')) }, busy ? 'Sending…' : 'Send');
  return h('div', { class: 'trade-table' },
    h('div', { class: 'row between' }, h('h3', { class: 'section' }, 'Trade with ', raw(T.friend.name)), h('button', { class: 'btn small ghost', onclick: () => { table = null; ctx.rerender(true); } }, 'Back')),
    T.trade ? h('div', { class: 'trade-sides' }, side('You get', T.trade.give.map((i) => tile(i))), T.want.length ? side('They would like', wanted(T.want)) : null) : ask,
    h('div', { class: 'trade-bar' }, h('span', {}, `${chosen.length} of ${TRADE.maxFish} fish, ${fmt(value)} D`), send),
    h('p', { class: `small ${rule && chosen.length && !rule.ok ? 'warn' : 'muted'}` }, note),
    all.length ? h('div', { class: 'trade-grid' }, all.slice(0, T.shown).map((i) => tile(i, T.give.has(i.uid), () => toggle(i.uid)))) : h('div', { class: 'empty' }, h('p', { class: 'muted' }, 'Your bag is empty. Catch something to trade first.')),
    all.length > T.shown ? h('button', { class: 'btn', onclick: () => { T.shown += PAGE; redraw(ctx); } }, 'Show more') : null);
}

export function startTrade(friend: Table['friend']) { table = { friend, give: new Set(), want: [], shown: PAGE }; }

function tradesView(state: Save, ctx: MenuCtx) {
  if (first) { first = false; trades.refresh(true); friends.refresh(); }
  if (table?.trade && !trades.getTrades().trades.some((t) => t.id === table!.trade!.id) && !busy) table = null; // it ended meanwhile
  if (table) return tableView(state, ctx);
  const list = trades.getTrades().trades, pals = friends.mutualFriends(), onWay = Object.values(state.trades.out).reduce((n, p) => n + p.items.length, 0);
  return h('div', { class: 'titan-view' },
    onWay ? h('p', { class: 'muted' }, `${onWay} fish wait for the connection. Nothing is lost: they are sent or come back by themselves`) : null,
    h('div', { class: 'list' }, [...list].sort((a, b) => Number(trades.myTurn(b)) - Number(trades.myTurn(a))).map((t) => tradeCard(t, state, ctx))),
    h('h3', { class: 'section' }, 'Start a trade'),
    pals.length ? h('div', { class: 'chips' }, pals.map((f) => h('button', { class: 'chip-btn strong', onclick: () => { startTrade(f); ctx.rerender(true); } }, raw(f.name))))
      : h('div', { class: 'empty' }, h('p', { class: 'muted' }, 'Trades are for friends who both added each other. Send someone your link from the Friends tab.')));
}
registerWorldView('trades', 'Trades', tradesView, { dot: trades.tradeDot });

bus.on<{ items: unknown[]; why: string; from: string }>('trade-arrived', (d) => {
  const n = d.items.length;
  toast(d.why === 'traded' ? `${n} fish from ${d.from} landed in your bag` : `${n} fish came back from a trade`);
});
