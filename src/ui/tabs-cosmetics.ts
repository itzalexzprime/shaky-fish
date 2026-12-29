import { titleName } from '../../shared/title-names.ts';
import { h } from './dom.ts';
import { cosmetics, cosmeticKinds } from '../data/cosmetics.ts';
import { skins } from '../data/achievements.ts';
import { REWARDS } from '../../shared/advent.ts';
import { setTitle, setSkin, wearCosmetic } from '../systems/actions.ts';
import type { Dict, Save } from '../../shared/types.ts';
import type { Child } from './dom.ts';

// Bag > Cosmetics: titles, rod skins, bobber trails, profile frames, name colors and cast effects. One of each at a time.
const sourceOf = (id: string) => {
  const door = Object.entries(REWARDS).find(([, r]) => r.cosmetics?.includes(id))?.[0];
  return door ? `Advent calendar, door ${door}` : '';
};

const chip = (label: Child | Child[], on: boolean, onclick: () => void, extra: Dict<unknown> = {}) => h('button', { class: `chip-btn ${on ? 'on' : ''}`, 'aria-pressed': on, onclick, ...extra }, label);
const section = (title: string, chips: HTMLElement[], empty: string) => h('div', {}, h('h3', { class: 'section' }, title), chips.length ? h('div', { class: 'chips' }, chips) : h('p', { class: 'muted small' }, empty));

export function cosmeticsView(state: Save) {
  const worn = state.cosmetics;
  return h('div', {},
    section('Titles', state.titles.map((t) => chip(titleName(t), state.title === t, () => setTitle(state.title === t ? null : t))), 'Titles come from achievements, quests and the calendar.'),
    section('Rod skins', skins.filter((s) => state.skins.includes(s.id)).map((s) => chip(s.name, state.skin === s.id, () => setSkin(state.skin === s.id ? null : s.id))), 'No rod skins yet.'),
    ...cosmeticKinds.filter((k) => k.id !== 'frame').map((k) => h('div', {},
      h('h3', { class: 'section' }, k.name),
      h('div', { class: 'chips' }, cosmetics.filter((c) => c.kind === k.id).map((c) => {
        const owned = worn.owned.includes(c.id);
        return chip([c.css ? h('i', { class: 'color-dot', style: { background: c.css } }) : null, owned ? c.name : `${c.name} (locked)`], worn[k.id] === c.id,
          () => wearCosmetic(c.id), { title: owned ? c.name : sourceOf(c.id), disabled: !owned });
      })))));
}
