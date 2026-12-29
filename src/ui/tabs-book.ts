import { h, fmt, fmtKg } from './dom.ts';
import { tierLabel } from '../data/fish.ts';
import { icons } from '../art/icons.ts';
import { fish, describeReq } from '../data/fish.ts';
import { locations, locationById } from '../data/locations.ts';
import { balance } from '../data/balance.ts';
import { junk, treasure } from '../data/junk.ts';
import { lore } from '../data/quests.ts';
import { quests, npcs } from '../data/quests.ts';
import { mutationTags, sizeTag } from './overlays.ts';
import { sizeClassOf } from '../systems/roll.ts';
import type { Dict, Save } from '../../shared/types.ts';
import type { MenuCtx } from './menus-bridge.ts';
import type { TabView } from './menus-bridge.ts';
import type { Quest, Npc } from '../data/quests.ts';
import type { JunkItem, TreasureItem } from '../data/junk.ts';

let view = 'fish'; // fish | junk | lore | records
let fishFilter = 'all';

const chips = (items: [string, string][], current: string, onPick: (id: string) => void) => h('div', { class: 'chips' }, items.map(([id, label]) =>
  h('button', { class: `chip-btn ${current === id ? 'on' : ''}`, onclick: () => onPick(id) }, label)));

function fishView(state: Save, ctx: MenuCtx) {
  const seen = Object.keys(state.book).length;
  const shown = fish.filter((f) => fishFilter === 'all' || f.loc.includes(fishFilter));
  const cards = shown.map((f) => {
    const e = state.book[f.id];
    if (!e) {
      return h('div', { class: `book-card unknown tier-${f.tier}` },
        h('img', { src: icons[f.id], alt: '', width: 150, height: 96 }),
        h('strong', {}, 'Not caught yet'),
        h('span', { class: 'tier-chip' }, tierLabel(f)),
        f.zone === 'global' ? h('span', { class: 'muted' }, 'One of 50 in the whole world. Check the World tab.')
          : f.hidden ? h('span', { class: 'muted' }, 'A hidden fish. Something might reveal it.')
          : h('span', { class: 'muted' }, `Lives in ${f.loc.map((l) => locationById(l).name).join(' or ')}${f.zone === 'far' ? ', far out' : ''}${f.loc.some((l) => locationById(l).eventOnly) ? ', during the Christmas Event' : ''}${f.loc.some((l) => locationById(l).biome) ? ', only while the NULL biome is open' : ''}`));
    }
    return h('div', { class: `book-card tier-${f.tier}` },
      h('img', { src: icons[f.id], alt: f.name, width: 150, height: 96 }),
      h('strong', {}, f.name),
      h('span', { class: 'tier-chip' }, `${tierLabel(f)} · ${f.secret ? "100,000 D per kg" : `${fmt(f.price)} D`}`),
      h('p', { class: 'desc muted' }, f.desc),
      h('span', { class: 'need' }, f.zone === 'global' ? 'Needs: a boat and the right spot' : `Needs: ${describeReq(f)}${f.zone === 'far' ? ' · by boat' : ''}`),
      h('span', { class: 'muted' }, f.zone === 'global' ? 'The open sea (only 50 in the world)' : f.loc.map((l) => locationById(l).name).join(', ')),
      h('span', {}, `Caught ${e.caught} · Best ${fmtKg(e.bestKg)}`),
      e.mutations.length ? h('span', { class: 'tags' }, mutationTags(e.mutations)) : h('span', { class: 'muted' }, 'No mutations yet'));
  });
  return h('div', {},
    h('div', { class: 'head-line' }, h('span', { class: 'muted' }, `${seen} of ${fish.length} fish discovered`), h('span', { class: 'progress' }, h('i', { style: { width: `${(seen / fish.length) * 100}%` } }))),
    chips([['all', 'All'], ...locations.map((l) => [l.id, l.name] as [string, string])], fishFilter, (id) => { fishFilter = id; ctx.rerender(); }),
    h('div', { class: 'grid stagger' }, cards));
}

function junkView(state: Save) {
  const all = [...junk, ...treasure];
  const found = all.filter((j) => state.junkBook[j.id]).length;
  const card = (j: JunkItem | TreasureItem, chest: boolean) => {
    const n = state.junkBook[j.id] ?? 0;
    return n
      ? h('div', { class: `book-card tier-${chest ? 4 : 0}` }, h('strong', {}, j.name), h('span', { class: 'tier-chip' }, chest ? 'Treasure' : `Junk · ${j.price} D`), h('p', { class: 'desc muted' }, j.desc), h('span', {}, `Found ${n} ${n === 1 ? 'time' : 'times'}`))
      : h('div', { class: 'book-card unknown tier-0' }, h('strong', {}, 'Not found yet'), h('span', { class: 'muted' }, chest ? 'A chest, somewhere' : 'Something old and wet'));
  };
  return h('div', {},
    h('div', { class: 'head-line' }, h('span', { class: 'muted' }, `${found} of ${all.length} found. About 1 in 25 bites brings up something that is not a fish.`)),
    h('div', { class: 'grid stagger' }, [...junk.map((j) => card(j, false)), ...treasure.map((t) => card(t, true))]));
}

function loreView(state: Save) {
  const got = lore.filter((l) => state.lore.includes(l.id)).length;
  return h('div', {},
    h('div', { class: 'head-line' }, h('span', { class: 'muted' }, `${got} of ${lore.length} pages found. Finish the fishermen's quests to learn what is under the water.`), h('span', { class: 'progress' }, h('i', { style: { width: `${(got / lore.length) * 100}%` } }))),
    h('div', { class: 'list stagger' }, lore.map((l) => {
      if (state.lore.includes(l.id)) return h('div', { class: 'lore-page' }, h('strong', {}, l.title), h('p', {}, l.text));
      const q = quests.find((x) => x.lore === l.id) as Quest;
      const who = npcs.find((n) => n.id === q.npc) as Npc;
      return h('div', { class: 'lore-page locked' }, h('strong', {}, 'A page you have not found'), h('p', { class: 'muted' }, `Finish "${q.name}" for ${who.name} in ${locationById(who.loc).name}.`));
    })));
}

// The record board: your biggest catch of every fish.
function recordsView(state: Save) {
  const rows = fish.filter((f) => state.book[f.id]).map((f) => ({ f, e: state.book[f.id] })).sort((a, b) => b.e.bestKg - a.e.bestKg);
  if (!rows.length) return h('div', { class: 'empty' }, h('h3', {}, 'No records yet'), h('p', { class: 'muted' }, 'Catch a fish and your biggest of each kind is kept here.'));
  const top = rows[0];
  return h('div', {},
    h('div', { class: 'head-line' }, h('span', { class: 'muted' }, `Biggest catch overall: ${top.f.name}, ${fmtKg(top.e.bestKg)}`)),
    h('div', { class: 'list stagger' }, rows.map(({ f, e }) => {
      const size = sizeClassOf(f, e.bestKg);
      return h('div', { class: `catch-row tier-${f.tier}` },
        h('img', { src: icons[f.id], alt: '', width: 100, height: 64 }),
        h('div', { class: 'catch-info' }, h('strong', {}, f.name), h('span', { class: 'tier-chip' }, `${tierLabel(f)} · range ${fmtKg(f.kg[0])} to ${fmtKg(f.kg[1])}`), h('span', { class: 'tags' }, sizeTag(size), mutationTags(e.mutations))),
        h('div', { class: 'price' }, fmtKg(e.bestKg)));
    })));
}

export function bookTab(state: Save, ctx: MenuCtx) {
  const views = [['fish', 'Fish'], ['junk', 'Junk and treasure'], ['lore', 'Lore'], ['records', 'Records']] as [string, string][];
  const body = ({ fish: fishView, junk: junkView, lore: loreView, records: recordsView } as Dict<TabView>)[view](state, ctx);
  return h('div', {},
    h('div', { class: 'chips sub-tabs' }, views.map(([id, label]) => h('button', { class: `chip-btn strong ${view === id ? 'on' : ''}`, onclick: () => { view = id; ctx.rerender(true); } }, label))),
    body);
}

export const setBookView = (v: string) => { view = v; };
