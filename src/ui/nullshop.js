import { h, fmt, setText } from './dom.js';
import { baits } from '../data/bait.js';
import { relics } from '../data/relics.js';
import { baitIcon, effect } from './baits.js';
import { buyBait, buyRelic } from '../systems/actions.js';
import { toast } from './overlays.js';
import { icon } from './svg.js';
import { rods } from '../data/rods.js';
import { store } from '../systems/store.js';
import { bus } from '../systems/bus.js';
import { inBiome } from '../systems/nullbiome.js';
import { npcPortrait } from './portraits.js';
import { rodCard } from './menus.js';

// The NULL Trader. Open only while the NULL biome is open and you are standing in it; everything is priced in N$,
// at any level. What you buy stays yours, everywhere.
let close = null;

function baitCard(b, state) {
  const enough = state.nullCash >= b.nullPrice;
  return h('div', { class: 'bait-card' },
    baitIcon(b.id, 34),
    h('strong', {}, b.name),
    h('span', { class: 'muted small' }, effect(b)),
    h('span', { class: 'muted small' }, `You have ${state.bait[b.id] ?? 0}`),
    h('button', { class: `btn small null-btn ${enough ? '' : 'busy'}`, onclick: () => { const r = buyBait(b.id); toast(r.ok ? `${r.pack} ${b.name} bought` : r.reason); } }, `${b.pack} for ${fmt(b.nullPrice)} N$`));
}

function relicCard(r, state) {
  const have = (state.relics?.[r.id] ?? 0) >= 1;
  const enough = state.nullCash >= r.nullPrice;
  return h('div', { class: 'rod-card null-relic' },
    h('div', { class: 'rod-head' }, h('strong', {}, r.name), h('span', { class: 'muted' }, have ? 'You have it' : `${fmt(r.nullPrice)} N$`)),
    h('p', { class: 'passive' }, r.text),
    h('div', { class: 'rod-foot' }, h('span', { class: 'muted' }, 'One per player'),
      have ? h('span', { class: 'badge new' }, 'Owned')
        : h('button', { class: `btn small null-btn ${enough ? '' : 'busy'}`, onclick: () => { const res = buyRelic(r.id); toast(res.ok ? `${r.name} bought` : res.reason); } }, `Buy for ${fmt(r.nullPrice)} N$`)));
}

export function openNullShop() {
  if (close || !inBiome()) return;
  const list = h('div', { class: 'list' });
  const balance = h('strong', { class: 'null-balance' });
  const paint = () => {
    const state = store.get();
    setText(balance, `${fmt(state.nullCash)} N$`);
    list.replaceChildren(
      h('h3', { class: 'section' }, 'Rods'),
      ...rods.filter((r) => r.shop === 'null').map((r) => rodCard(r, state)),
      h('h3', { class: 'section' }, 'Baits'),
      h('div', { class: 'shop-baits' }, baits.filter((b) => b.shop === 'null').map((b) => baitCard(b, state))),
      h('h3', { class: 'section' }, 'Relic'),
      ...relics.filter((r) => r.shop === 'null').map((r) => relicCard(r, state)));
  };
  const shut = () => {
    if (!close) return;
    close = null;
    offStore(); offBiome();
    card.classList.add('out'); veil.classList.add('out');
    setTimeout(() => { card.remove(); veil.remove(); bus.emit('menu', false); }, 170);
  };
  const card = h('div', { class: 'modal menu null-shop', role: 'dialog', 'aria-label': 'The Trader' },
    h('div', { class: 'menu-head' },
      h('div', { class: 'shop-head' }, npcPortrait({ id: 'nulltrader' }, 56), h('div', {}, h('h2', {}, 'The Trader'), h('p', { class: 'muted small' }, 'Rods, baits and a relic, for any level. You pay in N$.'), balance)),
      h('button', { class: 'btn ghost small round', 'aria-label': 'Close', onclick: shut }, icon('close', 18))),
    h('div', { class: 'menu-body' }, list));
  const veil = h('div', { class: 'veil', onclick: shut });
  close = shut;
  const offStore = store.subscribe(() => { if (!inBiome()) shut(); else paint(); });
  const offBiome = bus.on('nullb', () => { if (!inBiome()) shut(); });
  paint();
  bus.emit('menu', true);
  document.getElementById('ui').append(veil, card);
}
