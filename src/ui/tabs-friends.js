import { cosmeticById } from '../data/cosmetics.js';
import { h, fmt, fmtKg } from './dom.js';
import { icon } from './svg.js';
import { icons } from '../art/icons.js';
import { fishById } from '../data/fish.js';
import { balance } from '../data/balance.js';
import { displayName } from '../systems/roll.js';
import { addFriend, removeFriend } from '../systems/actions.js';
import { store } from '../systems/store.js';
import { bus } from '../systems/bus.js';
import { formatCode, parseCode } from '../../shared/names.js';
import { registerWorldView } from './tabs-world.js';
import { toast, sizeTag, mutationTags } from './overlays.js';
import { friendCode, hasName } from '../online/identity.js';
import * as tournament from '../online/tournament.js';

// World tab > Friends, and the window that shows another player's public profile and trophy shelf.
const root = () => document.getElementById('ui');

function catchCard(c, label) {
  const f = fishById[c.fishId];
  if (!f) return null;
  return h('div', { class: `shelf-slot tier-${f.tier}` },
    label ? h('span', { class: 'muted small' }, label) : null,
    h('img', { src: icons[f.id], alt: '', width: 100, height: 64 }),
    h('strong', {}, displayName(f, c.mutations ?? [])),
    h('span', { class: 'muted small' }, `${fmtKg(c.kg)}${c.price ? ` · ${fmt(c.price)} D` : ''}`),
    h('span', { class: 'tags' }, sizeTag(c.size), mutationTags(c.mutations ?? [])));
}

// The profile window. `code` can be anyone's friend code, including your own.
export async function showProfile(code) {
  const body = h('div', { class: 'visit-body' }, h('p', { class: 'muted' }, 'Looking them up…'));
  const veil = h('div', { class: 'veil' });
  const close = () => { card.classList.add('out'); veil.classList.add('out'); setTimeout(() => { card.remove(); veil.remove(); }, 170); };
  veil.addEventListener('click', close);
  const card = h('div', { class: 'modal visit', role: 'dialog', 'aria-label': 'Player profile' },
    h('div', { class: 'row between' }, h('h2', {}, 'Player profile'), h('button', { class: 'btn ghost small round', 'aria-label': 'Close', onclick: close }, icon('close', 16))),
    body);
  root().append(veil, card);

  const res = await tournament.lookup(code);
  if (res.error) { body.replaceChildren(h('p', { class: 'muted' }, res.error === 'not_found' ? 'Nobody has that code.' : res.error === 'bad_code' ? 'That does not look like a friend code.' : 'Could not reach the server right now.')); return; }
  const p = res.player;
  const prof = p.profile;
  const mine = p.code === friendCode();
  const isFriend = store.get().friends.some((f) => f.id === p.id);
  body.replaceChildren(
    h('div', { class: 'profile-head' },
      h('div', { class: 'profile-name', style: prof?.frame ? { borderLeft: `4px solid ${cosmeticById[prof.frame]?.css}`, paddingLeft: '8px' } : null }, h('strong', { style: prof?.nameColor ? { color: cosmeticById[prof.nameColor]?.css } : null }, prof?.title ? `${p.name}, ${prof.title}` : p.name), h('span', { class: 'muted' }, prof ? `Level ${prof.level} of ${balance.xp.maxLevel}` : 'Has not shared a profile yet'), h('span', { class: 'muted small' }, p.code)),
      !mine && !isFriend ? h('button', { class: 'btn small', onclick: (e) => { if (addFriend({ id: p.id, name: p.name })) { toast(`${p.name} added`); bus.emit('friends', {}); e.target.remove(); } } }, 'Add friend') : null),
    prof ? h('div', {},
      prof.titles.length ? h('div', { class: 'chips' }, prof.titles.map((t) => h('span', { class: 'badge' }, t))) : null,
      prof.rarest ? h('div', {}, h('h3', { class: 'section' }, 'Rarest catch'), h('div', { class: 'shelf' }, catchCard(prof.rarest))) : null,
      h('h3', { class: 'section' }, 'Trophy shelf'),
      prof.shelf.length ? h('div', { class: 'shelf' }, prof.shelf.map((c) => catchCard(c))) : h('p', { class: 'muted' }, 'Nothing on the shelf yet.')) : null);
}

function copyCode(code) {
  const done = () => toast('Friend code copied');
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(code).then(done, () => toast('Select the code and copy it'));
  else toast('Select the code and copy it');
}

// The box for adding a friend is built once and used again on every redraw, so the text and the results stay.
let addBox = null;
function buildAddBox() {
  const code = friendCode();
  const input = h('input', { type: 'text', class: 'text-input', placeholder: 'Nickname or friend code', 'aria-label': 'Nickname or friend code', maxlength: 24 });
  const msg = h('span', { class: 'muted small' }, 'Type a friend\'s nickname or paste their code. Adding someone only saves their name here; there is no trading.');
  const results = h('div', { class: 'list' });
  async function searchNames(q) {
    results.replaceChildren();
    if (q.length < 2) { msg.textContent = 'Type at least 2 letters of a nickname, or a friend code.'; return; }
    add.disabled = true;
    const r = await tournament.search(q);
    add.disabled = false;
    if (r.error) { msg.textContent = r.error === 'slow' ? 'Searching too fast. Wait a moment.' : r.error === 'bad_query' ? 'Nicknames use letters, numbers, spaces, dashes and underscores.' : 'Could not reach the server right now.'; return; }
    const found = r.players.filter((p) => p.code !== code);
    msg.textContent = found.length ? 'Pick a player to add.' : 'Nobody with that nickname.';
    results.replaceChildren(...found.map((p) => h('div', { class: 'feed-row' }, h('div', { class: 'board-name' }, h('strong', {}, p.name), h('span', { class: 'muted small' }, p.code)),
      h('div', { class: 'row gap' }, h('button', { class: 'btn small ghost', onclick: () => showProfile(p.code) }, 'View'),
        h('button', { class: 'btn small', onclick: () => { const id = parseCode(p.code); if (addFriend({ id, name: p.name })) { toast(`${p.name} added`); bus.emit('friends', {}); } else toast('Already in your list'); } }, 'Add')))));
  }
  const add = h('button', { class: 'btn', onclick: async () => {
    const clean = parseCode(input.value);
    if (!clean) { await searchNames(input.value.trim()); return; }
    if (formatCode(clean) === code) { msg.textContent = 'That is your own code.'; return; }
    add.disabled = true;
    const r = await tournament.lookup(clean);
    add.disabled = false;
    if (r.error) { msg.textContent = r.error === 'not_found' ? 'Nobody has that code.' : 'Could not reach the server right now.'; return; }
    if (!addFriend({ id: r.player.id, name: r.player.name })) { msg.textContent = 'Already in your list (or the list is full).'; return; }
    input.value = ''; msg.textContent = `${r.player.name} added.`; toast(`${r.player.name} added`);
    bus.emit('friends', {});
  } }, 'Add friend');

  return h('div', { class: 'titan-card' }, h('strong', { class: 'titan-title' }, 'Add a friend'), h('div', { class: 'row gap' }, input, add), msg, results);
}

function friendsView(state) {
  const code = friendCode();
  if (!addBox || addBox.code !== code) addBox = { code, el: buildAddBox() };
  const list = state.friends.length
    ? state.friends.map((f) => h('div', { class: 'feed-row' },
      h('div', { class: 'board-name' }, h('strong', {}, f.name), h('span', { class: 'muted small' }, formatCode(f.id))),
      h('div', { class: 'row gap' },
        h('button', { class: 'btn small', onclick: () => showProfile(f.id) }, 'Visit shelf'),
        h('button', { class: 'btn ghost small round', 'aria-label': `Remove ${f.name}`, onclick: () => { removeFriend(f.id); bus.emit('friends', {}); } }, icon('close', 16)))))
    : [h('div', { class: 'empty' }, h('p', { class: 'muted' }, 'No friends yet. Share your code or add theirs.'))];

  return h('div', { class: 'titan-view' },
    h('div', { class: 'titan-card' },
      h('strong', { class: 'titan-title' }, 'Your nickname and friend code'),
      hasName() && code
        ? h('div', { class: 'row gap' }, h('code', { class: 'friend-code' }, code), h('button', { class: 'btn small', onclick: () => copyCode(code) }, 'Copy'), h('button', { class: 'btn small ghost', onclick: () => showProfile(code) }, 'See my profile'))
        : h('p', { class: 'muted' }, 'Choose a display name first. Then you get a code to share.'),
      h('p', { class: 'muted' }, 'Your profile shows your name, level, titles, rarest catch and trophy shelf. It never shows your secret key.')),
    addBox.el,
    h('h3', { class: 'section' }, `Friends (${state.friends.length})`),
    h('div', { class: 'list' }, list));
}

registerWorldView('friends', 'Friends', friendsView);
