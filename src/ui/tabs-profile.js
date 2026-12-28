import { h, fmt, fmtKg } from './dom.js';
import { icon } from './svg.js';
import { icons } from '../art/icons.js';
import { fishById } from '../data/fish.js';
import { achievements, skins } from '../data/achievements.js';
import { setTitle, setSkin, shelfRemove, typesCaught, SHELF_SIZE } from '../systems/actions.js';
import { displayName } from '../systems/roll.js';
import { fish } from '../data/fish.js';
import { mutationTags, sizeTag, toast } from './overlays.js';
import { characterOf } from './characters.js';
import { profileCard } from './profile-card.js';
import { pickPhoto } from './bannerphoto.js';
import { bannerCanvas } from '../art/banner.js';
import { framePic } from '../art/sheets.js';
import { cosmetics } from '../data/cosmetics.js';
import { frames } from '../data/frames.js';
import { rods } from '../data/rods.js';
import { BANNER, BANNER_SCENES } from '../../shared/banner.js';
import { titleName } from '../../shared/title-names.js';
import { store } from '../systems/store.js';
import { favouriteRod } from '../online/tournament.js';
import * as banner from '../online/banner.js';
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

let openLook = null; // which part is being changed: banner | frame | null
const wear = (patch) => { const s = store.get(); store.set({ cosmetics: { ...s.cosmetics, ...patch } }); };

function bannerPicker(state, mine) {
  const now = { scene: 'pier', fish: [], photo: false, ...state.cosmetics.banner }, set = (patch) => wear({ banner: { ...now, ...patch } });
  const caught = fish.filter((f) => state.book[f.id] && !f.secret).sort((a, b) => b.tier - a.tier || a.name.localeCompare(b.name));
  const photo = mine?.wait ?? mine?.live;
  return h('div', {},
    h('h3', { class: 'section' }, 'Banner'),
    h('div', { class: 'looks' },
      photo ? h('button', { class: `look ${now.photo ? 'on' : ''}`, 'aria-pressed': now.photo ? 'true' : 'false', onclick: () => set({ photo: true }) }, bannerCanvas({}, photo), h('span', {}, 'My photo'), h('span', { class: 'muted' }, mine.wait ? 'Only you see it until it is checked' : mine.hidden ? 'Hidden after a report' : 'Everybody sees it')) : null,
      BANNER_SCENES.map((s) => h('button', { class: `look ${!now.photo && now.scene === s.id ? 'on' : ''}`, 'aria-pressed': !now.photo && now.scene === s.id ? 'true' : 'false', onclick: () => set({ scene: s.id, photo: false }) }, bannerCanvas({ scene: s.id }), h('span', {}, s.name)))),
    h('div', { class: 'row gap wrap' },
      mine?.off ? h('span', { class: 'muted' }, 'Photo banners are turned off for you, because two pictures were refused')
        : h('button', { class: 'btn', disabled: !!mine?.wait || mine?.left <= 0, onclick: pickPhoto }, 'Use my own photo'),
      photo ? h('button', { class: 'btn ghost', onclick: async () => { if (await banner.remove()) { set({ photo: false }); toast('Your photo is gone'); } else toast('Could not reach the server. Try again in a moment'); } }, 'Delete my photo') : null),
    now.photo ? null : h('div', {}, h('h4', {}, `Fish on your banner (${now.fish.length} of ${BANNER.fish})`), h('div', { class: 'chips' },
      now.fish.map((id, n) => h('button', { class: 'chip-btn', 'aria-label': `Remove ${fishById[id]?.name ?? id}`, onclick: () => set({ fish: now.fish.filter((_, k) => k !== n) }) }, fishById[id]?.name ?? id, ' ', icon('close', 16))),
      now.fish.length < BANNER.fish ? h('select', { 'aria-label': 'Add a fish to your banner', onchange: (e) => { const id = e.target.value; e.target.blur(); if (id) set({ fish: [...now.fish, id] }); } }, h('option', { value: '' }, caught.length ? 'Add a fish' : 'Catch a fish first'), caught.map((f) => h('option', { value: f.id }, f.name))) : null)));
}

function framePicker(state) {
  const worn = state.cosmetics.frame, old = cosmetics.filter((c) => c.kind === 'frame' && state.cosmetics.owned.includes(c.id));
  const pick = (id) => wear({ frame: worn === id ? null : id });
  return h('div', {}, h('h3', { class: 'section' }, 'Frame'), h('div', { class: 'looks' },
    frames.map((f) => { const got = f.test(state); return h('button', { class: `look ${worn === f.id ? 'on' : ''}`, disabled: !got, 'aria-pressed': worn === f.id ? 'true' : 'false', onclick: () => pick(f.id) }, framePic(f.id, 2), h('span', {}, f.name), h('span', { class: 'muted' }, f.text)); }),
    old.map((c) => h('button', { class: `look ${worn === c.id ? 'on' : ''}`, onclick: () => pick(c.id) }, h('i', { class: 'color-dot', style: { background: c.css } }), h('span', {}, c.name)))));
}

export function profileTab(state, ctx) {
  banner.load();
  const mine = banner.getBanner(), look = (id) => () => { openLook = openLook === id ? null : id; ctx.rerender(false); };
  const titleSelect = h('select', { 'aria-label': 'Title', onchange: (e) => { e.target.blur(); setTitle(e.target.value || null); } }, h('option', { value: '' }, 'No title'), state.titles.map((t) => h('option', { value: t, selected: t === state.title }, titleName(t))));
  const favourite = favouriteRod(state);
  const rodSelect = h('select', { 'aria-label': 'Favourite rod', onchange: (e) => { e.target.blur(); wear({ rod: e.target.value }); } }, rods.filter((r) => state.ownedRods.includes(r.id)).map((r) => h('option', { value: r.id, selected: r.id === favourite }, r.name)));
  const card = profileCard({ name: getIdentity()?.name ?? 'Angler', title: state.title, level: state.level, types: typesCaught(state), friends: state.friends.filter((f) => f.mutual).length, rod: favourite,
    character: characterOf(state).id, frame: state.cosmetics.frame, nameColor: state.cosmetics.nameColor, banner: state.cosmetics.banner, photo: state.cosmetics.banner?.photo ? mine?.wait ?? mine?.live : null },
  { onBanner: h('button', { class: 'btn small pf-edit', onclick: look('banner') }, 'Change banner'), action: h('button', { class: 'btn small', onclick: look('frame') }, 'Frame') });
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
    card,
    openLook === 'banner' ? bannerPicker(state, mine) : openLook === 'frame' ? framePicker(state) : null,
    h('div', { class: 'row gap wrap pf-picks' }, h('label', { class: 'title-pick' }, h('span', { class: 'muted small' }, 'Title'), titleSelect), h('label', { class: 'title-pick' }, h('span', { class: 'muted small' }, 'Favourite rod'), rodSelect)),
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
        h('div', {}, h('strong', {}, a.name), h('span', { class: 'muted small' }, got ? `Title: ${titleName(a.title)}${a.skin ? ' · skin unlocked' : ''}` : a.text)));
    })));
}
