import { h, fmt } from './dom.js';
import { baits } from '../data/bait.js';
import { baitIcon, effect } from './baits.js';
import { buyBait } from '../systems/actions.js';
import { toast } from './overlays.js';
import { icon } from './svg.js';
import { rods } from '../data/rods.js';
import { store } from '../systems/store.js';
import { bus } from '../systems/bus.js';
import { isActive } from '../systems/christmas.js';
import { npcPortrait } from './portraits.js';
import { rodCard } from './menus.js';

// Santa's limited rods and baits. Open only while the Christmas Event runs; what you buy stays yours.
let close = null;

function baitCard(b, state) {
  const enough = state.money >= b.price;
  return h('div', { class: 'bait-card' },
    baitIcon(b.id, 34),
    h('strong', {}, b.name),
    h('span', { class: 'muted small' }, effect(b)),
    h('span', { class: 'muted small' }, `You have ${state.bait[b.id] ?? 0}`),
    h('button', { class: `btn small ${enough ? '' : 'busy'}`, onclick: () => { const r = buyBait(b.id); toast(r.ok ? `${r.pack} ${b.name} bought` : r.reason); } }, `${b.pack} for ${fmt(b.price)} D`));
}

export function openFrostShop() {
  if (close || !isActive()) return;
  const list = h('div', { class: 'list' });
  const paint = () => {
    const state = store.get();
    list.replaceChildren(
      h('h3', { class: 'section' }, 'Limited baits'),
      h('div', { class: 'shop-baits' }, baits.filter((b) => b.shop === 'christmas').map((b) => baitCard(b, state))),
      h('h3', { class: 'section' }, 'Limited rods'),
      ...rods.filter((r) => r.shop === 'christmas').map((r) => rodCard(r, state)));
  };
  const shut = () => {
    if (!close) return;
    close = null;
    offStore(); offEvent();
    card.classList.add('out'); veil.classList.add('out');
    setTimeout(() => { card.remove(); veil.remove(); bus.emit('menu', false); }, 170);
  };
  const card = h('div', { class: 'modal menu', role: 'dialog', 'aria-label': 'Santa' },
    h('div', { class: 'menu-head' },
      h('div', { class: 'shop-head' }, npcPortrait({ id: 'frosttrader' }, 56), h('div', {}, h('h2', {}, 'Santa'), h('p', { class: 'muted small' }, 'Baits and rods for this winter only. What you buy is yours, everywhere.'))),
      h('button', { class: 'btn ghost small round', 'aria-label': 'Close', onclick: shut }, icon('close', 18))),
    h('div', { class: 'menu-body' }, list));
  const veil = h('div', { class: 'veil', onclick: shut });
  close = shut;
  const offStore = store.subscribe(paint);
  const offEvent = bus.on('xmas', ({ active }) => { if (!active) shut(); });
  paint();
  bus.emit('menu', true);
  document.getElementById('ui').append(veil, card);
}
