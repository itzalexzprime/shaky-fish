import { h, fmt, fmtKg } from './dom.js';
import { icon } from './svg.js';
import { icons } from '../art/icons.js';
import { fishById } from '../data/fish.js';
import { balance } from '../data/balance.js';
import { achievements, skins } from '../data/achievements.js';
import { setTitle, setSkin, shelfRemove, typesCaught, SHELF_SIZE } from '../systems/actions.js';
import { displayName } from '../systems/roll.js';
import { fish } from '../data/fish.js';
import { mutationTags, sizeTag } from './overlays.js';
import { playerPortrait } from './portraits.js';
import { cosmeticById } from '../data/cosmetics.js';
import { getIdentity } from '../online/identity.js';
import { openSend, openReceive } from './link.js';
import { isLinked } from '../online/cloud.js';

const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;

function skinChip(skin, state, ctx) {
  const owned = state.skins.includes(skin.id);
  const on = state.skin === skin.id;
  const ach = achievements.find((a) => a.skin === skin.id);
  return h('button', { class: `skin ${on ? 'on' : ''} ${owned ? '' : 'locked'}`, 'aria-pressed': on, title: owned ? skin.name : `Unlocked by: ${ach?.name ?? skin.prize ?? '?'}`,
    onclick: () => { if (owned) { setSkin(on ? null : skin.id); } } },
  h('span', { class: 'swatch' }, h('i', { style: { background: hex(skin.shaft) } }), h('i', { style: { background: hex(skin.tip) } })),
  h('strong', {}, skin.name),
  h('span', { class: 'muted small' }, owned ? (on ? 'In use' : 'Tap to use') : `Locked: ${ach?.name ?? skin.prize ?? ''}`));
}

export function profileTab(state, ctx) {
  const nextTitle = state.titles.length ? state.titles : [];
  const select = h('select', { 'aria-label': 'Title', onchange: (e) => setTitle(e.target.value || null) },
    h('option', { value: '' }, 'No title'), nextTitle.map((t) => h('option', { value: t, selected: t === state.title }, t)));
  const stat = (k, v) => h('div', { class: 'stat' }, h('span', { class: 'muted' }, k), h('strong', {}, v));
  const s = state.stats;

  const shelfSlots = Array.from({ length: SHELF_SIZE }, (_, i) => {
    const t = state.shelf[i];
    if (!t) return h('div', { class: 'shelf-slot empty' }, h('span', { class: 'muted small' }, i === 0 ? 'Add fish from your Bag' : 'Empty'));
    const f = fishById[t.fishId];
    return h('div', { class: `shelf-slot tier-${f.tier}` },
      h('img', { src: icons[f.id], alt: '', width: 100, height: 64 }),
      h('strong', {}, displayName(f, t.mutations)),
      h('span', { class: 'muted small' }, `${fmtKg(t.kg)} · ${fmt(t.price)} D`),
      h('span', { class: 'tags' }, sizeTag(t.size), mutationTags(t.mutations)),
      h('button', { class: 'btn ghost small round', 'aria-label': 'Remove from shelf', onclick: () => shelfRemove(i) }, icon('close', 16)));
  });

  const earned = achievements.filter((a) => state.achievements[a.id]);
  return h('div', {},
    h('div', { class: 'profile-head' },
      h('div', { class: 'avatar', style: state.cosmetics.frame ? { boxShadow: `0 0 0 4px ${cosmeticById[state.cosmetics.frame].css}`, borderRadius: '50%' } : null }, playerPortrait(72), h('span', { class: 'lvl-badge' }, state.level)),
      h('div', { class: 'profile-name' },
        h('strong', { style: state.cosmetics.nameColor ? { color: cosmeticById[state.cosmetics.nameColor].css } : null }, (() => { const n = getIdentity()?.name; return state.title ? `${n ?? 'Angler'}, ${state.title}` : (n ?? 'Angler'); })()),
        h('span', { class: 'muted' }, `Level ${state.level} of ${balance.xp.maxLevel} · ${fmt(state.money)} D`)),
      h('label', { class: 'title-pick' }, h('span', { class: 'muted small' }, 'Title'), select)),
    h('div', { class: 'stats-grid' },
      stat('Fish caught', fmt(s.caught)), stat('Fish types', `${typesCaught(state)} / ${fish.length}`), stat('Sold for', `${fmt(s.sold)} D`),
      stat('Giants', fmt(s.giants)), stat('Mutated', fmt(s.mutated)), stat('Treasure', fmt(s.treasure)), stat('Titan Scales', fmt(state.materials?.titanScale ?? 0))),
    h('h3', { class: 'section' }, 'Play on another device'),
    h('p', { class: 'muted' }, isLinked()
      ? 'This device is connected. Your game is shared with your other devices.'
      : 'Use the same account on a phone, tablet or computer. Connect it with a link that works for one minute.'),
    h('div', { class: 'row gap link-actions' },
      h('button', { class: 'btn', onclick: () => { ctx.close(); openSend(); } }, 'Connect a device'),
      h('button', { class: 'btn ghost', onclick: () => { ctx.close(); openReceive(); } }, 'I have a link')),
    h('h3', { class: 'section' }, 'Trophy shelf'),
    h('div', { class: 'shelf' }, shelfSlots),
    h('h3', { class: 'section' }, 'Rod skins'),
    h('div', { class: 'skins' }, skins.map((sk) => skinChip(sk, state, ctx))),
    h('h3', { class: 'section' }, `Achievements (${earned.length} of ${achievements.length})`),
    h('div', { class: 'ach-grid stagger' }, achievements.map((a, i) => {
      const got = state.achievements[a.id];
      return h('div', { class: `ach ${got ? 'got' : ''}`, style: { '--i': Math.min(i, 6) } },
        h('div', { class: 'ach-ico' }, icon('trophy', 16)),
        h('div', {}, h('strong', {}, a.name), h('span', { class: 'muted small' }, got ? `Title: ${a.title}${a.skin ? ' · skin unlocked' : ''}` : a.text)));
    })));
}
