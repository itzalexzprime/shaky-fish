import { h } from './dom.ts';
import { baits, baitById } from '../data/bait.ts';
import { selectBait } from '../systems/actions.ts';
import { itemPic } from '../art/sheets.ts';
import type { Save } from '../../shared/types.ts';
import type { Bait } from '../data/bait.ts';

// Bait in the Rods tab (and the small bait icon by the rod name). The bait strip in the Bag still works.
export const baitIcon = (id: string, size = 32) => itemPic(id, Math.max(1, Math.round(size / 16)));

export const effect = (b: Bait) => [b.lure ? `+${b.lure} lure` : null, b.luck ? `+${b.luck}% luck` : null].filter(Boolean).join(', ');

// Event baits only take up room once you have some
export const shownBaits = (state: Save) => baits.filter((b) => !b.shop || (state.bait[b.id] ?? 0) > 0);

// "Bait: Golden Bait x3", shown on the rod in your hands
export function equippedBaitLine(state: Save) {
  const b = state.activeBait ? baitById[state.activeBait] : null;
  return h('div', { class: 'rod-bait' }, b ? baitIcon(b.id, 18) : null, h('span', {}, b ? `Bait: ${b.name} x${state.bait[b.id] ?? 0}` : 'Bait: none'));
}

export function baitPanel(state: Save) {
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
