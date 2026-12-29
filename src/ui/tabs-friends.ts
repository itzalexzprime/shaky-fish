import { profileCard } from './profile-card.ts';
import { titleName } from '../../shared/title-names.ts';
import * as banner from '../online/banner.ts';
import { h, fmt, fmtKg, setText, raw } from './dom.ts';
import { icon } from './svg.ts';
import { icons } from '../art/icons.ts';
import { fishById } from '../data/fish.ts';
import { displayName } from '../systems/roll.ts';
import { store } from '../systems/store.ts';
import { parseCode, SEARCH_RE } from '../../shared/names.ts';
import { registerWorldView } from './tabs-world.ts';
import { toast, sizeTag, mutationTags } from './overlays.ts';
import { friendCode, hasName } from '../online/identity.ts';
import { inviteLink } from '../online/referral.ts';
import * as friends from '../online/friends.ts';
import { copyText } from './tabs-invite.ts';
import { startTrade } from './tabs-trades.ts';
import { openMenu } from './menus-bridge.ts';
import * as tournament from '../online/tournament.ts';
import type { Claim, Friend, Save } from '../../shared/types.ts';
import type { On } from './dom.ts';

// Friends > Friends, and the window that shows another player.
const root = () => (document.getElementById('ui') as HTMLElement);

function catchCard(c: Claim, label?: string) {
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
export async function showProfile(code: string) {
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
  const p = res.player!;
  const prof = p.profile;
  const mine = p.code === friendCode();
  const isFriend = store.get().friends.some((f) => f.id === p.id);
  const report: HTMLButtonElement = h('button', { class: 'btn ghost small', onclick: async () => { report.disabled = true; toast((await banner.report(p.id)) ? 'Reported. Nobody sees this picture until it was checked' : 'Could not reach the server right now.'); } }, 'Report this photo');
  body.replaceChildren(
    profileCard({ name: p.name, title: prof?.title, level: prof?.level ?? 1, types: prof?.types, friends: p.friends, rod: prof?.rod, character: prof?.character, frame: prof?.frame, nameColor: prof?.nameColor, banner: prof?.banner, photo: p.photo },
      { action: !mine && !isFriend ? h('button', { class: 'btn small go', onclick: async (e: On<HTMLButtonElement>) => { const b = e.currentTarget; b.disabled = true; const r = await friends.add(p.id); if (!r.ok) b.disabled = false; toast(r.ok ? (r.mutual ? 'You are friends now' : 'Request sent. They need to say yes') : r.reason); } }, 'Add friend') : null }),
    prof ? h('div', {},
      h('h3', { class: 'section' }, 'Trophy shelf'),
      prof.shelf.length ? h('div', { class: 'shelf' }, prof.shelf.map((c) => catchCard(c))) : h('p', { class: 'muted' }, 'Nothing on the shelf yet.'),
      prof.rarest ? h('div', {}, h('h3', { class: 'section' }, 'Rarest catch'), h('div', { class: 'shelf' }, catchCard(prof.rarest))) : null,
      prof.titles.length ? h('div', {}, h('h3', { class: 'section' }, 'Titles'), h('div', { class: 'chips' }, prof.titles.map((x) => h('span', { class: 'badge' }, titleName(x))))) : null,
      p.photo && !mine ? report : null) : null as unknown as Node);
}

// My link: one tap to share it. On phones the share sheet opens, elsewhere it is copied.
export async function shareLink() {
  const url = inviteLink();
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ title: 'Shaky Fish', url }); return; } catch (err) { if ((err as { name?: string })?.name === 'AbortError') return; }
  }
  toast((await copyText(url)) ? 'Link copied. Send it to a friend' : 'Could not copy the link');
}

// The search box is built once and used again on every redraw, so the text and the results stay.
let findBox: HTMLDivElement | null = null;
function buildFindBox() {
  const input = h('input', { type: 'text', class: 'text-input', placeholder: 'Nickname', 'aria-label': 'Nickname', maxlength: 16 });
  const msg = h('span', { class: 'muted small', role: 'status' }, 'They get a request and have to say yes');
  const results = h('div', { class: 'list' });
  const find: HTMLButtonElement = h('button', { class: 'btn', type: 'submit' }, 'Search');
  const form = h('form', { class: 'row gap' }, input, find);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = input.value.trim();
    results.replaceChildren();
    if (!SEARCH_RE.test(q)) { setText(msg, 'Type at least 2 letters of a nickname'); return; }
    find.disabled = true;
    const r = await tournament.search(q);
    find.disabled = false;
    if (r.error) { setText(msg, r.error === 'slow' ? 'Searching too fast. Wait a moment.' : 'Could not reach the server right now.'); return; }
    const found = r.players!.filter((p) => p.code !== friendCode());
    setText(msg, found.length ? 'Is it one of these?' : 'Nobody with that nickname.');
    results.replaceChildren(...found.map((p) => {
      const id = parseCode(p.code), known = store.get().friends.some((f) => f.id === id);
      const ask: HTMLButtonElement = h('button', { class: 'btn small', disabled: known, onclick: async () => { ask.disabled = true; const x = await friends.add(id as string); if (!x.ok) ask.disabled = false; toast(x.ok ? (x.mutual ? 'You are friends now' : 'Request sent. They need to say yes') : x.reason); } }, known ? 'Added' : 'Add friend');
      return h('div', { class: 'feed-row' }, h('strong', {}, raw(p.name)), h('div', { class: 'row gap' }, h('button', { class: 'btn small ghost', onclick: () => showProfile(id as string) }, 'View'), ask));
    }));
  });
  return h('div', { class: 'titan-card' }, h('strong', { class: 'titan-title' }, 'Find a friend by nickname'), form, msg, results);
}

const answer = (job: () => Promise<{ ok: boolean; reason?: string }>, text: string) => async (e: On<HTMLButtonElement>) => { e.currentTarget.disabled = true; const r = await job(); toast(r.ok ? text : r.reason); };

function friendsView(state: Save) {
  friends.refresh();
  if (!hasName()) return h('div'); // the name screen comes first
  findBox ??= buildFindBox();
  const asks = friends.friendRequests();
  const remove = (f: Friend) => (e: On<HTMLButtonElement>) => { // the first tap asks, the second one does it
    if (e.currentTarget.dataset.sure) return answer(() => friends.remove(f.id), 'Removed')(e);
    e.currentTarget.dataset.sure = '1'; e.currentTarget.replaceChildren(h('span', {}, 'Remove?'));
  };
  return h('div', { class: 'titan-view' },
    asks.length ? h('div', {}, h('h3', { class: 'section' }, 'Want to be friends'), h('div', { class: 'list' }, asks.map((f) => h('div', { class: 'feed-row' },
      h('div', { class: 'board-name' }, h('strong', {}, raw(f.name)), h('span', { class: 'muted small' }, `Level ${f.level}`)),
      h('div', { class: 'row gap' }, h('button', { class: 'btn small ghost', onclick: answer(() => friends.hide(f.id), 'Request hidden') }, 'Not now'), h('button', { class: 'btn small go', onclick: answer(() => friends.add(f.id), 'You are friends now') }, 'Say yes')))))) : null,
    h('div', { class: 'titan-card share-card' }, h('div', {}, h('strong', { class: 'titan-title' }, 'Your friend link'), h('p', { class: 'muted' }, 'Send it to anyone. They tap Add, and you are friends. New players count as your invite too')),
      h('button', { class: 'btn big', onclick: shareLink }, 'Share my link')),
    h('h3', { class: 'section' }, `Friends (${state.friends.length})`),
    h('div', { class: 'list' }, state.friends.length ? state.friends.map((f) => h('div', { class: 'feed-row' },
      h('div', { class: 'board-name' }, h('strong', {}, raw(f.name)), h('span', { class: 'muted small' }, f.mutual ? `Level ${f.level ?? 1}` : 'Has not added you back yet')),
      h('div', { class: 'row gap' },
        f.mutual ? h('button', { class: 'btn small', onclick: () => { startTrade(f); openMenu('trades'); } }, 'Trade') : null,
        h('button', { class: 'btn small ghost', onclick: () => showProfile(f.id) }, 'Profile'),
        h('button', { class: 'btn ghost small', 'aria-label': 'Remove friend', onclick: remove(f) }, icon('close', 16))))) : [h('div', { class: 'empty' }, h('p', { class: 'muted' }, 'No friends yet. One link fixes that.'))]),
    findBox);
}

registerWorldView('friends', 'Friends', friendsView, { dot: () => friends.friendRequests().length > 0 });
