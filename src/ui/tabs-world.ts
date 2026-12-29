import { visibleInterval } from '../systems/lifecycle.ts';
import { h, raw, fmt, setText } from './dom.ts';
import { icons } from '../art/icons.ts';
import { bus } from '../systems/bus.ts';
import { sailToSpot } from '../systems/actions.ts';
import { SPOTS, spotById } from '../../shared/world.ts';
import { validateName } from '../../shared/names.ts';
import { request } from '../online/api.ts';
import { getIdentity, hasName } from '../online/identity.ts';
import * as net from '../online/net.ts';
import { formatLeft } from '../systems/world.ts';
import { toast } from './overlays.ts';
import { openMenu } from './menus-bridge.ts';
import type { Save } from '../../shared/types.ts';
import type { MenuCtx, TabView } from './menus-bridge.ts';
import type { On } from './dom.ts';
export type World = NonNullable<ReturnType<typeof net.getWorld>>;
export interface WorldView { id: string; label: string; render: (state: Save, ctx: MenuCtx, world: World) => HTMLElement; offline?: boolean; dot?: () => unknown; shown?: () => boolean }

// The World tab: everything that needs the server. Other stages add their own views with registerWorldView.
const views: WorldView[] = [];
let current = 'population';
let rerender = () => {};

// opts: offline (the view also works without the server), dot() (show a red dot on its chip), shown() (false hides its chip)
export function registerWorldView(id: string, label: string, render: WorldView['render'], opts: Pick<WorldView, 'offline' | 'dot' | 'shown'> = {}) {
  if (!views.some((v) => v.id === id)) views.push({ id, label, render, ...opts });
}
// Some views have a tab of their own in the menu (Friends, Invites, Leaderboards, Advent, Wish); the World tab shows the rest.
const OWN_TAB = new Set(['friends', 'trades', 'invite', 'tournament', 'advent', 'wish', 'characters']);
export const viewShown = (id: string) => { const v = views.find((x) => x.id === id); return !!v && (v.shown?.() ?? true); };
export const viewDot = (id: string) => !!views.find((x) => x.id === id)?.dot?.();
export const worldViewDot = () => views.some((v) => !OWN_TAB.has(v.id) && v.dot?.());
const shownViews = () => views.filter((v) => !OWN_TAB.has(v.id) && (v.shown?.() ?? true));

// ---- keeps countdowns ticking without re-drawing the screen ----
visibleInterval(() => {
  const now = Date.now();
  document.querySelectorAll<HTMLElement>('[data-until]').forEach((el) => { setText(el, formatLeft(Number(el.dataset.until) - now)); });
}, 1000);

const refresh = () => { if (document.querySelector('.world-root')) rerender(); };
bus.on('world', refresh);
bus.on('net', refresh);
bus.on('titan', refresh);
bus.on('tournament', refresh);
bus.on('friends', refresh);
bus.on('banner', refresh);
bus.on('advent', refresh);
bus.on('xmas', refresh);

// Server time and this computer's clock can differ a little; this turns a server timestamp into local time.
export const toLocal = (serverMs: number, serverNow: number | undefined = net.getWorld()?.serverTime) => serverMs - (serverNow ?? Date.now()) + Date.now();

// Built once and used again on every redraw, so what was typed is still there.
let nameBox: HTMLDivElement | null = null;
const nameForm = () => (nameBox ??= buildNameForm());
function buildNameForm() {
  const input = h('input', { type: 'text', maxlength: 16, placeholder: 'Pick a display name', 'aria-label': 'Display name', class: 'text-input' });
  const msg = h('span', { class: 'muted small' }, '3 to 16 letters, numbers, spaces, dashes or underscores.');
  const save: HTMLButtonElement = h('button', { class: 'btn', onclick: async () => {
    const v = validateName(input.value);
    if (!v.ok) { setText(msg, v.reason); return; }
    save.disabled = true;
    const r = await net.setName(v.name);
    save.disabled = false;
    if (r.ok) { toast(`Welcome, ${r.name}`); nameBox = null; rerender(); } else setText(msg, r.reason);
  } }, 'Save name');
  return h('div', { class: 'name-form' }, h('div', { class: 'row gap' }, input, save), msg);
}

// Shown only when something is wrong or a name is missing: on a phone every line counts.
function connectionBar() {
  const st = net.getStatus();
  if (st === 'online' && hasName()) return null;
  const id = getIdentity();
  const note = st === 'locked' ? 'Your save was changed outside the game, so the leaderboards, tournament, global fish, Sea Titan and profiles are off. Restore the backup in Settings to turn them back on.'
    : st === 'online' ? (hasName() ? `Playing as ${id!.name}` : 'Choose a name to join in')
    : st === 'off' ? 'No world server is set up, so the game is single-player.'
      : st === 'connecting' ? 'Looking for the world server…'
        : 'Cannot reach the world server right now. Everything else still works.';
  return h('div', { class: 'online-bar' },
    h('span', { class: `status-dot ${st}` }),
    h('div', { class: 'online-text' }, h('strong', {}, net.statusLabel()), h('span', { class: 'muted small' }, note)),
    st === 'offline' || st === 'off'
      ? h('div', { class: 'row gap' },
        st === 'offline' ? h('button', { class: 'btn small', onclick: () => net.reconnect() }, 'Retry') : null,
        h('button', { class: 'btn small ghost', onclick: () => openMenu('settings') }, 'Server settings'))
      : null);
}

// ---- population: how many of each global fish are left ----
function populationView(state: Save) {
  const world = net.getWorld() as World;
  const cards = world.species.map((s) => {
    const pct = (s.left / s.total) * 100;
    const there = s.spot && spotById[s.spot];
    return h('div', { class: `pop-card tier-6 ${s.gone ? 'gone' : ''}` },
      h('img', { src: icons[s.id], alt: '', width: 150, height: 96 }),
      h('div', { class: 'pop-info' },
        h('strong', {}, `${s.plural}: ${fmt(s.left)} / ${fmt(s.total)}`),
        h('span', { class: 'progress wide' }, h('i', { style: { width: `${pct}%` } })),
        s.gone
          ? h('span', { class: 'muted' }, world.zeroBehavior === 'restock' ? 'Gone for now. They return at the weekly reset, Saturday 00:00 Moscow time.' : 'Gone until the keeper restocks.')
          : !there ? h('span', { class: 'muted' }, 'Out of sight right now. It shows up now and then. Next check in ', h('b', { class: 'tick', 'data-until': toLocal(s.nextMoveAt) }, formatLeft(toLocal(s.nextMoveAt) - Date.now())))
          : h('span', { class: 'muted' }, `Near ${there.name} · moves in `, h('b', { class: 'tick', 'data-until': toLocal(s.nextMoveAt) }, formatLeft(toLocal(s.nextMoveAt) - Date.now())))),
      s.gone ? h('span', { class: 'badge' }, 'Gone')
        : !there ? h('span', { class: 'badge' }, 'Away')
        : h('button', { class: 'btn small', onclick: () => { const r = sailToSpot(s.spot as string); if (r.ok) { toast(`Sailing to ${there.name}`); openMenu(null); } else toast(r.reason); } }, 'Sail there'));
  });
  return h('div', {},
    h('p', { class: 'muted pad' }, 'Only 50 of each live in the whole world, shared by every player. Cast near one with a boat and the server may hook it for you. The count only goes down when someone lands one.'),
    h('div', { class: 'list stagger' }, cards));
}

// ---- sea map: spots, where the fish are, where you are ----
function seaMapView(state: Save) {
  const world = net.getWorld() as World;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('class', 'sea-map');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Map of the far spots and where the global fish are');
  const add = (tag: string, attrs: Record<string, string | number>, text?: string) => { const el = document.createElementNS(ns, tag); Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, String(v))); if (text) setText(el, text); svg.append(el); return el; };
  add('rect', { x: 0, y: 0, width: 100, height: 100, fill: '#cfe0e0' });
  add('ellipse', { cx: 20, cy: 80, rx: 26, ry: 20, fill: '#bfd5c0' });
  add('ellipse', { cx: 55, cy: 22, rx: 30, ry: 18, fill: '#dfe9ee' });
  add('ellipse', { cx: 82, cy: 72, rx: 24, ry: 22, fill: '#c9d3b8' });
  add('text', { x: 5, y: 95, 'font-size': 3.6, fill: '#4f5f6a' }, 'Shaky Shore');
  add('text', { x: 40, y: 8, 'font-size': 3.6, fill: '#4f5f6a' }, 'Frostmere Lake');
  add('text', { x: 70, y: 97, 'font-size': 3.6, fill: '#4f5f6a' }, 'Murkwater Swamp');
  for (const sp of SPOTS) {
    const fishHere = world.species.filter((s) => s.spot === sp.id && !s.gone);
    const mine = state.spot === sp.id;
    const g = document.createElementNS(ns, 'g');
    g.setAttribute('class', `spot ${mine ? 'mine' : ''}`);
    g.setAttribute('tabindex', '0');
    g.setAttribute('role', 'button');
    g.setAttribute('aria-label', `${sp.name}${fishHere.length ? `, ${fishHere.map((f) => f.name).join(' and ')} here` : ''}`);
    const go = () => { const r = sailToSpot(sp.id); if (r.ok) { toast(`Sailing to ${sp.name}`); openMenu(null); } else toast(r.reason); };
    g.addEventListener('click', go);
    g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    const c = document.createElementNS(ns, 'circle');
    c.setAttribute('cx', String(sp.x)); c.setAttribute('cy', String(sp.y)); c.setAttribute('r', String(fishHere.length ? 4.2 : 2.6));
    c.setAttribute('fill', fishHere.length ? '#f2b84b' : '#ffffff'); c.setAttribute('stroke', mine ? '#1b2b36' : '#76838c'); c.setAttribute('stroke-width', String(mine ? 1.2 : 0.6));
    g.append(c);
    if (fishHere.length) {
      const t = document.createElementNS(ns, 'text');
      t.setAttribute('x', String(sp.x)); t.setAttribute('y', String(sp.y + 1.4)); t.setAttribute('text-anchor', 'middle'); t.setAttribute('font-size', String(4)); t.setAttribute('fill', '#1b2b36');
      setText(t, fishHere.map((f) => f.name[0]).join(''));
      g.append(t);
    }
    const label = document.createElementNS(ns, 'text');
    label.setAttribute('x', String(sp.x)); label.setAttribute('y', String(sp.y + 7)); label.setAttribute('text-anchor', 'middle'); label.setAttribute('font-size', String(3.3)); label.setAttribute('fill', '#1b2b36');
    setText(label, sp.name);
    g.append(label);
    svg.append(g);
  }
  return h('div', {},
    h('p', { class: 'muted pad' }, 'Yellow spots have a global fish right now (O Orca, M Megalodon, N Narwhal). Choose a spot to sail there. You need a boat.'),
    svg,
    state.spot ? h('p', { class: 'muted pad' }, `You are at ${spotById[state.spot].name}.`) : null);
}

// ---- announcement history ----
let feedCache: { at: number; items: World['feed'] | null } = { at: 0, items: null };
async function loadFeed() {
  if (Date.now() - feedCache.at < 4000) return;
  const r = await request('GET', '/api/feed?limit=50', { auth: false });
  if (r.ok) { feedCache = { at: Date.now(), items: r.data.feed }; refresh(); }
}

function feedView() {
  loadFeed();
  const items = feedCache.items ?? net.getWorld()?.feed ?? [];
  if (!items.length) return h('div', { class: 'empty' }, h('h3', {}, 'Nothing yet'), h('p', { class: 'muted' }, 'Rare catches and big events show up here for everyone.'));
  return h('div', { class: 'list' }, items.map((f) => h('div', { class: `feed-row kind-${f.kind}` },
    h('span', {}, f.kind === 'typed' ? raw(f.text) : f.text),
    h('span', { class: 'muted small' }, new Date(toLocal(f.ts)).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })))));
}

registerWorldView('population', 'Population', populationView);
registerWorldView('map', 'Sea map', seaMapView);
registerWorldView('feed', 'Feed', feedView);

// One view as a whole tab. Views marked `offline` need no connection bar and no name.
export const viewTab = (id: string): TabView => (state, ctx) => {
  rerender = ctx.refresh;
  const v = views.find((x) => x.id === id);
  if (!v) return h('div', { class: 'world-root' });
  const root = h('div', { class: 'world-root' }, v.offline ? null : connectionBar());
  if (!v.offline && !net.online()) root.append(h('div', { class: 'empty' }, h('h3', {}, 'Offline'), h('p', { class: 'muted' }, 'This needs the world server. Everything else works without it.')));
  else {
    if (!v.offline && !hasName()) root.append(h('div', { class: 'name-card' }, h('strong', {}, 'Choose a display name'), nameForm()));
    root.append(v.render(state, ctx, net.getWorld() as World));
  }
  return root;
};

export function worldTab(state: Save, ctx: MenuCtx) {
  rerender = ctx.refresh; // these redraws come from the server, so they wait while the player types
  // a view that works on its own (the Advent calendar) gets the whole screen: no connection bar, no name card
  const solo = shownViews().some((v) => v.id === current && v.offline);
  const root = h('div', { class: 'world-root' }, solo ? null : connectionBar());
  if (!solo && net.online() && !hasName()) root.append(h('div', { class: 'name-card' }, h('strong', {}, 'Choose a display name'), h('p', { class: 'muted' }, "Other players see it in announcements, leaderboards and on your profile. Most online features don't work without it."), nameForm()));
  const offlineView = shownViews().find((v) => v.id === current && v.offline);
  if (!net.online() && offlineView) {
    root.append(offlineView.render(state, ctx, net.getWorld() as World));
    return root;
  }
  if (!net.online()) {
    shownViews().filter((v) => v.offline).forEach((v) => root.append(h('button', { class: `chip-btn strong ${v.dot?.() ? 'has-dot' : ''}`, onclick: () => { current = v.id; ctx.rerender(true); } }, v.label)));
    root.append(h('div', { class: 'empty' }, h('h3', {}, net.getStatus() === 'off' ? 'Single-player mode' : net.getStatus() === 'locked' ? 'Online features are off' : 'Offline'),
      h('p', { class: 'muted' }, 'The world features need the server. Fishing, selling, quests, boats and everything else work without it.')));
    return root;
  }
  const list = shownViews();
  const view = list.find((v) => v.id === current) ?? list[0];
  const chips = h('div', { class: 'chips sub-tabs' }, list.map((v) => h('button', { class: `chip-btn strong ${view.id === v.id ? 'on' : ''} ${v.dot?.() ? 'has-dot' : ''}`, onclick: () => { current = v.id; ctx.rerender(true); } }, v.label)));
  root.append(chips, view.render(state, ctx, net.getWorld() as World));
  return root;
}

