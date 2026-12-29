import { h, fmt, raw } from './dom.ts';
import { bannerCanvas } from '../art/banner.ts';
import { framePic } from '../art/sheets.ts';
import { characterImg } from './characters.ts';
import { characterById } from '../data/characters.ts';
import { cosmeticById } from '../data/cosmetics.ts';
import { frameById } from '../data/frames.ts';
import { fish } from '../data/fish.ts';
import { rods, rodById } from '../data/rods.ts';
import { titleName } from '../../shared/title-names.ts';

// The top of a profile, the same for me and for everybody else: a wide banner with the picture sitting on its lower edge.
export function avatar({ character, frame }) {
  const old = cosmeticById[frame]?.css;
  return h('div', { class: 'pf-avatar', style: old ? { boxShadow: `0 0 0 6px ${old}, 0 0 0 9px var(--out)` } : null },
    h('div', { class: 'pf-face' }, characterImg(characterById[character] ? character : 'base')), frameById[frame] ? framePic(frame, 2) : null);
}

export function profileCard(p, { action = null, onBanner = null } = {}) {
  const pic = bannerCanvas(p.banner ?? {}, p.photo ?? null);
  const fact = (n, label) => h('div', { class: 'pf-fact' }, h('strong', {}, n), h('span', {}, label));
  return h('section', { class: 'pf' },
    h('div', { class: 'pf-banner' }, pic, onBanner),
    h('div', { class: 'pf-row' }, avatar(p),
      h('div', { class: 'pf-name' }, h('strong', { style: p.nameColor ? { color: cosmeticById[p.nameColor]?.css } : null }, raw(p.name)), h('span', { class: 'pf-title' }, p.title ? titleName(p.title) : 'No title yet')),
      action),
    h('div', { class: 'pf-facts' }, fact(fmt(p.level), 'Level'), p.types == null ? null : fact(`${p.types}/${fish.length}`, 'Fish found'), p.friends == null ? null : fact(fmt(p.friends), p.friends === 1 ? 'Friend' : 'Friends'),
      rods.some((r) => r.id === p.rod) ? fact(rodById(p.rod).name, 'Favourite rod') : null));
}
