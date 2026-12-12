import { h } from './dom.js';
import { baits, baitById } from '../data/bait.js';
import { selectBait } from '../systems/actions.js';

// Bait in the Rods tab (and the small bait icon by the rod name). The bait strip in the Bag still works.
const NS = 'http://www.w3.org/2000/svg';
const ART = {
  candycanebait: [['path', { d: 'M8 21V9a5 5 0 0 1 10 0v2', fill: 'none', stroke: '#fdfaf4', 'stroke-width': 5, 'stroke-linecap': 'round' }], ['path', { d: 'M8 21V9a5 5 0 0 1 10 0v2', fill: 'none', stroke: '#c8303a', 'stroke-width': 5, 'stroke-dasharray': '3 3' }]],
  gingercrumb: [['circle', { cx: 12, cy: 7, r: 4.5, fill: '#b06a32' }], ['path', { d: 'M4 12h16l-4 3 3 7h-4l-3-4-3 4H5l3-7z', fill: '#b06a32' }], ['circle', { cx: 12, cy: 13, r: 1.3, fill: '#fff0d8' }], ['circle', { cx: 12, cy: 16.5, r: 1.3, fill: '#fff0d8' }]],
  auroraworm: [['circle', { cx: 12, cy: 12, r: 11, fill: '#6fe0a8', opacity: 0.25 }], ['path', { d: 'M4 16c2-6 5 2 8-3s4-6 8-5', fill: 'none', stroke: '#3fbf8a', 'stroke-width': 4.5, 'stroke-linecap': 'round' }], ['circle', { cx: 20, cy: 7.6, r: 1.1, fill: '#1b2b36' }]],
  worm: [['path', { d: 'M4 16c2-6 5 2 8-3s4-6 8-5', fill: 'none', stroke: '#d9746a', 'stroke-width': 4, 'stroke-linecap': 'round' }], ['circle', { cx: 20, cy: 7.6, r: 1, fill: '#1b2b36' }]],
  shiny: [['ellipse', { cx: 11, cy: 11, rx: 5, ry: 8, fill: '#c3d4dc', transform: 'rotate(40 11 11)' }], ['ellipse', { cx: 9.5, cy: 9.5, rx: 1.6, ry: 3.5, fill: '#fff', transform: 'rotate(40 9.5 9.5)' }], ['path', { d: 'M15 15v3a2.5 2.5 0 0 0 5 0', fill: 'none', stroke: '#4f5f6a', 'stroke-width': 1.8, 'stroke-linecap': 'round' }]],
  golden: [['circle', { cx: 12, cy: 12, r: 8, fill: '#f2b84b' }], ['path', { d: 'M12 7l1.5 3.2 3.5.4-2.6 2.4.7 3.5-3.1-1.8-3.1 1.8.7-3.5-2.6-2.4 3.5-.4z', fill: '#fff4cc' }]],
};

export function baitIcon(id, size = 24) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  svg.setAttribute('aria-hidden', 'true');
  for (const [tag, attrs] of ART[id] ?? []) {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    svg.append(el);
  }
  return svg;
}

export const effect = (b) => [b.lure ? `+${b.lure} lure` : null, b.luck ? `+${b.luck}% luck` : null].filter(Boolean).join(', ');

// Event baits only take up room once you have some
export const shownBaits = (state) => baits.filter((b) => !b.shop || (state.bait[b.id] ?? 0) > 0);

// "Bait: Golden Bait x3", shown on the rod in your hands
export function equippedBaitLine(state) {
  const b = state.activeBait ? baitById[state.activeBait] : null;
  return h('div', { class: 'rod-bait' }, b ? baitIcon(b.id, 18) : null, h('span', {}, b ? `Bait: ${b.name} x${state.bait[b.id] ?? 0}` : 'Bait: none'));
}

export function baitPanel(state) {
  return h('aside', { class: 'bait-panel' },
    h('strong', {}, 'Baits'),
    h('p', { class: 'muted small' }, 'One is used per cast.'),
    h('div', { class: 'bait-grid' }, shownBaits(state).map((b) => {
      const n = state.bait[b.id] ?? 0;
      const on = state.activeBait === b.id;
      return h('div', { class: `bait-card ${on ? 'on' : ''} ${n ? '' : 'dim'}` },
        baitIcon(b.id, 34),
        h('strong', {}, b.name),
        h('span', { class: 'muted small' }, `x${n} · ${effect(b)}`),
        h('button', { class: `btn small ${on ? 'ghost' : ''}`, disabled: !n, onclick: () => selectBait(on ? null : b.id) }, on ? 'Unequip' : 'Equip'));
    })));
}
