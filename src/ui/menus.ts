import { h, fmt, fmtKg, typingIn } from './dom.ts';
import { tierLabel } from '../data/fish.ts';
import { magicTab } from './tabs-magic.ts';
import { buyElevatorToken, buyElevatorPass, ELEVATOR } from '../systems/magic.ts';
import { icon } from './svg.ts';
import { icons } from '../art/icons.ts';
import { fish, describeReq } from '../data/fish.ts';
import { rods, rodInMode, rodGate } from '../data/rods.ts';
import { locations, locationById } from '../data/locations.ts';
import { balance } from '../data/balance.ts';
import { store } from '../systems/store.ts';
import { isActive as xmasActive } from '../systems/christmas.ts';
import { isOpen as nullOpen, inBiome as inNull, msLeft as nullLeft, countdown as nullCountdown } from '../systems/nullbiome.ts';
import { nullValue } from '../../shared/null.ts';
import { bus } from '../systems/bus.ts';
import { conditions, cap, formatLeft } from '../systems/world.ts';
import { friendPicker } from './tabs-invite.ts';
import { baitPanel, equippedBaitLine, shownBaits } from './baits.ts';
import { cosmeticsView } from './tabs-cosmetics.ts';
import { sellOne, sellAll, sellNullOne, sellNullAll, buyRod, equipRod, setRodMode, rodAccess, travelTo, selectBait, shelfAdd, buyBoat, equipBoat, boatAccess, setZone, locationAccess, climbStairs, SHELF_SIZE } from '../systems/actions.ts';
import { boats } from '../data/boats.ts';
import { junkById } from '../data/junk.ts';
import { bookTab } from './tabs-book.ts';
import { questsTab } from './tabs-quests.ts';
import { masterySection } from './tabs-mastery.ts';
import { entryOf, masteredRod } from '../systems/mastery.ts';
import { profileTab } from './tabs-profile.ts';
import { settingsTab } from './tabs-settings.ts';
import { audio } from '../systems/audio.ts';
import { worldTab, viewTab, viewShown, viewDot } from './tabs-world.ts';
import './tabs-titan.ts';
import './tabs-tournament.ts';
import './tabs-friends.ts';
import { setMenuOpener } from './menus-bridge.ts';
import { displayName } from '../systems/roll.ts';
import { palette } from '../art/lakeArt.ts';
import { Raster } from '../art/raster.ts';
import { rodPic, itemPic } from '../art/sheets.ts';
import { paintPlace } from '../art/places.ts';
import { mix } from '../art/theme.ts';
import { mutationTags, sizeTag, toast } from './overlays.ts';
import type { MenuCtx, TabView } from './menus-bridge.ts';
import type { BagFish, BagItem, Conditions, Dict, Fish, Rod, RodMode, Save } from '../../shared/types.ts';
import type { Place } from '../data/locations.ts';
import type { Boat } from '../data/boats.ts';

interface OpenMenu { tab: string; el: HTMLDivElement; veil: HTMLDivElement; tabs: HTMLDivElement; pill: HTMLSpanElement; body: HTMLDivElement; unsub: () => void; stale?: boolean }
let open: OpenMenu | null = null; // { tab, el, veil, unsub, ... }
const stagger = (els: HTMLElement[]) => els.map((el, i) => { el.style.setProperty('--i', String(Math.min(i, 6))); return el; });
const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

// ---------- bag ----------
function bagRow(i: BagItem, state: Save) {
  if (i.kind === 'junk') {
    const j = junkById[i.junkId];
    const row: HTMLDivElement = h('div', { class: 'catch-row tier-0 junk-row' },
      h('div', { class: 'junk-ico' }, itemPic(i.junkId, 4) ?? icon('bag', 32)),
      h('div', { class: 'catch-info' }, h('strong', {}, j.name), h('span', { class: 'tier-chip' }, 'Junk'), h('span', { class: 'muted small' }, j.desc)),
      h('button', { class: 'btn small', onclick: () => { row.classList.add('leaving'); audio.play('coin'); setTimeout(() => sellOne(i.uid), 200); } }, `Sell ${fmt(i.price)} D`));
    return row;
  }
  const f = fish.find((x) => x.id === i.fishId) as Fish;
  const row: HTMLDivElement = h('div', { class: `catch-row tier-${f.tier}` },
    h('img', { src: icons[f.id], alt: '', width: 100, height: 64 }),
    h('div', { class: 'catch-info' },
      h('strong', {}, displayName(f, i.mutations)),
      h('span', { class: 'tier-chip' }, `${tierLabel(f)} · ${fmtKg(i.kg)}`),
      h('span', { class: 'tags' }, sizeTag(i.size), mutationTags(i.mutations))),
    h('button', { class: 'btn ghost small round', title: 'Put on your trophy shelf', 'aria-label': 'Put on trophy shelf', onclick: () => { const r = shelfAdd(i.uid); toast(r.ok ? 'Added to your trophy shelf' : r.reason); } }, icon('trophy', 16)),
    i.nullFish ? nullSellButton(i, () => row.classList.add('leaving'))
      : h('button', { class: 'btn small', onclick: () => { row.classList.add('leaving'); audio.play('coin'); setTimeout(() => sellOne(i.uid), 200); } }, `Sell ${fmt(i.price)} D`));
  return row;
}

function nullSellButton(i: BagFish, leave: () => void) {
  if (!inNull()) return h('span', { class: 'badge null-note', title: 'NULL fish only sell inside the NULL while it is open. They turn into N$ when it closes' }, `${fmt(nullValue(i))} N$ in the NULL`);
  return h('button', { class: 'btn small null-btn', onclick: () => { leave(); audio.play('coin'); setTimeout(() => sellNullOne(i.uid), 200); } }, `Sell ${fmt(nullValue(i))} N$`);
}

function baitStrip(state: Save) {
  return h('div', { class: 'bait-strip' }, h('span', { class: 'muted small' }, 'Bait (one is used per cast)'),
    h('div', { class: 'chips' }, [
      h('button', { class: `chip-btn ${!state.activeBait ? 'on' : ''}`, onclick: () => selectBait(null) }, 'None'),
      ...shownBaits(state).map((b) => {
        const n = state.bait[b.id] ?? 0;
        return h('button', { class: `chip-btn ${state.activeBait === b.id ? 'on' : ''} ${n ? '' : 'dim'}`, title: b.desc, onclick: () => { if (!selectBait(b.id)) toast(`You have no ${b.name}`); } }, `${b.name} x${n}`);
      })]));
}

let bagView = 'catch'; // catch | cosmetics
function bagTab(state: Save, ctx: MenuCtx) {
  const chips = h('div', { class: 'chips sub-tabs' }, ([['catch', 'Catch'], ['cosmetics', 'Cosmetics']] as [string, string][]).map(([id, label]) =>
    h('button', { class: `chip-btn strong ${bagView === id ? 'on' : ''}`, onclick: () => { bagView = id; ctx.rerender(true); } }, label)));
  return h('div', {}, chips, bagView === 'cosmetics' ? cosmeticsView(state) : catchView(state));
}

function catchView(state: Save) {
  const items = [...state.bag].sort((a, b) => b.price - a.price);
  const normal = items.filter((i) => !i.nullFish);
  const nulls = items.filter((i) => i.nullFish) as BagFish[];
  const total = normal.reduce((s, i) => s + i.price, 0);
  const nullTotal = nulls.reduce((s, i) => s + nullValue(i), 0);
  const head = h('div', {}, baitStrip(state));
  if (!items.length) return h('div', {}, head, h('div', { class: 'empty' }, h('h3', {}, 'Your bag is empty'), h('p', { class: 'muted' }, 'Cast a line and catch something to sell.')));
  return h('div', {}, head,
    h('div', { class: 'head-line' },
      h('span', { class: 'muted' }, `${items.length} items worth ${fmt(total)} D${nulls.length ? ` and ${fmt(nullTotal)} N$` : ''} · shelf ${state.shelf.length}/${SHELF_SIZE}`),
      normal.length ? h('button', { class: 'btn', onclick: () => { const got = sellAll(); audio.play('coin'); toast(`Sold everything for ${fmt(got)} D`); } }, `Sell all for ${fmt(total)} D`) : null,
      nulls.length && inNull() ? h('button', { class: 'btn null-btn', onclick: () => { const got = sellNullAll(); audio.play('coin'); toast(`Sold the NULL fish for ${fmt(got)} N$`); } }, `Sell NULL fish for ${fmt(nullTotal)} N$`) : null),
    h('div', { class: 'list stagger' }, stagger(items.map((i) => bagRow(i, state)))));
}

// ---------- rods ----------
const forSale = rods.filter((r) => !r.admin); // an admin rod would squash every bar
const MAX = { luck: Math.max(...forSale.map((r) => r.luck)), lure: Math.max(...forSale.map((r) => r.lure)), control: Math.max(...rods.map((r) => r.control)), haste: Math.max(...rods.map((r) => r.haste)) };
// square-root scale so early rods still show a visible bar next to the 520% wand
const meter = (label: string, value: number, max: number, suffix = '') => h('div', { class: 'meter' },
  h('span', { class: 'meter-name' }, icon(label.toLowerCase(), 16), label),
  h('span', { class: 'bar' }, h('i', { style: { width: `${Math.min(100, Math.max(3, Math.sqrt(value / max) * 100))}%` } })),
  h('b', {}, `${value}${suffix}`));

// The Firework 2026 Rod: two modes, switched right next to Equip.
function modeSwitch(r: Rod, state: Save) {
  const now = rodInMode(r, state.rodModes[r.id]).mode;
  return h('div', { class: 'mode-switch', role: 'group', 'aria-label': 'Mode' }, Object.entries(r.modes as Dict<RodMode>).map(([id, m]) =>
    h('button', { class: `chip-btn strong ${now === id ? 'on' : ''}`, 'aria-pressed': now === id ? 'true' : 'false', onclick: () => setRodMode(r.id, id) }, m.name)));
}

export function rodCard(r: Rod, state: Save) {
    const access = rodAccess(r, state);
    const equipped = state.rod === r.id;
    const owned = access.kind === 'owned';
    let action: HTMLElement;
    if (equipped) action = h('span', { class: 'badge new' }, 'In your hands');
    else if (owned && r.calendar && state.level < r.level && state.newyear.wish?.rodId !== r.id) action = h('span', { class: 'badge' }, `Usable from level ${r.level}`);
    else if (owned) action = h('button', { class: 'btn small', onclick: () => equipRod(r.id) }, 'Equip');
    else if (access.kind === 'craft') action = h('button', { class: 'btn small', onclick: () => { const res = buyRod(r.id); toast(res.ok ? `${r.name} crafted` : res.reason); } }, 'Craft it');
    else if (access.kind === 'unlock') action = h('button', { class: 'btn small', onclick: () => { buyRod(r.id); toast(`${r.name} unlocked`); } }, 'Take it');
    else if (r.unlock) action = h('span', { class: 'badge' }, access.reason);
    else if (access.kind === 'level' || access.kind === 'locked') action = h('span', { class: 'badge' }, access.reason);
    else if (r.shop === 'null') action = h('button', { class: `btn small null-btn ${access.ok ? '' : 'busy'}`, onclick: () => { const res = buyRod(r.id); toast(res.ok ? `${r.name} bought and equipped` : res.reason); } }, `Buy for ${fmt(r.nullPrice as number)} N$`);
    else action = h('button', { class: `btn small ${access.ok ? '' : 'busy'}`, onclick: () => { const res = buyRod(r.id); toast(res.ok ? `${r.name} bought and equipped` : res.reason); } }, `Buy for ${fmt(r.price)} D`);
    const inMode = rodInMode(r, state.rodModes[r.id]);
    const slots = inMode.slots;
    const shown = owned ? masteredRod(inMode, entryOf(r.id)) : inMode; // a mastered rod shows what its buff makes of it
    const price = r.unlock ? 'Not for sale' : r.gift ? 'New Year gift' : r.admin ? 'Admin only' : r.price ? `${fmt(r.price)} D` : 'Free';
    return h('div', { class: `rod-card with-pic ${equipped ? 'equipped' : ''} ${owned && entryOf(r.id)?.status === 'mastered' ? 'mastered' : ''} ${!owned && !access.ok && access.kind !== 'money' ? 'locked' : ''}` },
      h('div', { class: 'rod-art' }, rodPic(r.id, 2)),
      h('div', { class: 'rod-head' }, h('strong', {}, r.name), h('span', { class: 'muted' }, r.unlock ? r.unlock.text : r.friendship ? `Level ${r.friendship.invitedLevel} if invited, ${r.friendship.inviterLevel} if you invited · ${price}` : r.shop === 'null' ? `Any level · ${fmt(r.nullPrice as number)} N$` : `Level ${rodGate(r)} · ${price}`)),
      h('div', { class: 'meters' },
        meter('Luck', shown.luck, MAX.luck, '%'), meter('Lure', shown.lure, MAX.lure),
        meter('Control', shown.control, MAX.control), meter('Haste', shown.haste, MAX.haste, '%')),
      r.passive ? h('p', { class: 'passive' }, `${r.passive.name}: ${r.passive.text}`) : null,
      r.friendship && owned ? friendPicker(state) : null,
      equipped ? equippedBaitLine(state) : null,
      owned ? masterySection(r, state) : null,
      h('div', { class: 'rod-foot' }, h('span', { class: 'muted' }, `${slots} mutation ${slots === 1 ? 'slot' : 'slots'}`), h('div', { class: 'row gap' }, owned && r.modes ? modeSwitch(r, state) : null, action)));
}

// Event rods are sold (or given) elsewhere, so they appear here only once they are yours.
function rodsTab(state: Save) {
  const cards = stagger(rods.filter((r) => !(r.shop || r.calendar || r.gift || r.admin) || state.ownedRods.includes(r.id)).map((r) => rodCard(r, state)));
  return h('div', { class: 'rods-layout' }, h('div', { class: 'list stagger' }, cards), baitPanel(state));
}

// ---------- map ----------
// A small picture of each place, painted like the lake itself in today's season and time of day.
function placeArt(loc: Place, c: Conditions) {
  const full = document.createElement('canvas'); full.width = 320; full.height = 180;
  const r = new Raster(full.getContext('2d') as CanvasRenderingContext2D, 320, 180), n = Math.round(c.nightness * 4) / 4, p = palette(loc.id, c.season, n);
  r.grad(0, 86, [mix(p.sky, 0x0a0d1f, 0.12), p.sky, mix(p.sky, 0xffffff, 0.12)]);
  r.grad(84, 180, [mix(p.lake1, 0xffffff, 0.1), p.lake1, p.lake2, p.lake3]);
  paintPlace(r, loc.id, p, { season: c.season, n, snowy: c.season === 'winter' || c.weather === 'snow', xmas: xmasActive() });
  const canvas = h('canvas', { class: 'place-art', width: 192, height: 108, 'aria-hidden': 'true' });
  (canvas.getContext('2d') as CanvasRenderingContext2D).drawImage(full, 0, 12, 192, 108, 0, 0, 192, 108);
  return canvas;
}

function mapTab(state: Save, ctx: MenuCtx) {
  const c = conditions();
  const stairs = c.weather === 'rainbow' ? h('div', { class: 'stairs-card' },
    h('span', { class: 'ico' }, icon('stairs', 24)),
    h('div', {}, h('strong', {}, 'Rainbow Stairs'), h('span', { class: 'muted' }, `A rainbow staircase leads up to the Rainbow Islands. It folds away when the weather changes (in about ${formatLeft(c.weatherMsLeft)}), but the islands stay yours once you have climbed.`)),
    h('button', { class: 'btn', onclick: () => { const r = climbStairs(); if (r.ok) { toast('You climb above the clouds'); closeMenu(); } else toast(r.reason); } }, state.unlocked.includes('rainbow') ? 'Climb again' : 'Climb')) : null;
  const cards = locations.filter((loc) => !(loc.eventOnly && !xmasActive())).filter((loc) => !(loc.biome && !nullOpen())).filter((loc) => !(loc.requires?.stairs && !state.unlocked.includes(loc.id) && c.weather === 'rainbow')).map((loc) => {
    const here = state.location === loc.id;
    const access = locationAccess(loc, state);
    const pool = fish.filter((f) => f.loc.includes(loc.id));
    const found = pool.filter((f) => state.book[f.id]).length;
    return h('div', { class: `place ${loc.biome ? 'null-place' : ''} ${here ? 'here' : ''} ${access.ok || access.kind === 'elevator' ? '' : 'locked'}` },
      placeArt(loc, c),
      h('div', { class: 'place-info' },
        h('strong', {}, loc.name),
        h('span', { class: 'muted' }, loc.tagline),
        h('p', { class: 'desc' }, loc.blurb),
        loc.biome ? h('span', { class: 'badge null-note' }, `Open for about ${nullCountdown(nullLeft())} more`) : null,
        h('span', { class: 'muted' }, `${found} of ${pool.length} fish found here · ${cap(c.season)}, ${c.night ? 'night' : 'day'}, ${c.weather}`)),
      here ? h('span', { class: 'badge new' }, 'You are here')
        : access.ok ? h('button', { class: 'btn', onclick: () => { const r = travelTo(loc.id); if (r.ok) closeMenu(); else toast(r.reason ?? 'Cannot go there'); } }, loc.requires?.elevator && !state.elevator.pass ? 'Ride the elevator' : 'Travel')
          : access.kind === 'elevator' ? h('div', { class: 'elevator-buy' },
            h('button', { class: 'btn small', onclick: () => { const r = buyElevatorToken(); toast(r.ok ? 'Elevator token bought' : r.reason); } }, `Token ${fmt(ELEVATOR.token)} D`),
            h('button', { class: 'btn small', onclick: () => { const r = buyElevatorPass(); toast(r.ok ? 'Unlimited pass bought' : r.reason); } }, `Pass ${fmt(ELEVATOR.pass)} D`))
          : h('span', { class: 'badge locked-note' }, access.reason));
  });
  return h('div', { class: 'list stagger' }, stairs, stagger(cards));
}

// ---------- boats ----------
function boatsTab(state: Save, ctx: MenuCtx) {
  const loc = locationById(state.location);
  const far = loc.far;
  const out = state.zone === 'far';
  return h('div', {},
    h('div', { class: 'boat-intro' },
      h('strong', {}, `${far.name}, ${loc.name}`),
      h('p', { class: 'muted' }, 'Past the pier the water gets deep. Rarer fish live out there, and only a boat can reach them.'),
      state.boat ? h('button', { class: 'btn', onclick: () => { const r = setZone(out ? 'near' : 'far'); if (!r.ok) toast(r.reason); else ctx.close(); } }, out ? 'Head back to the pier' : `Go out in the ${(boats.find((b) => b.id === state.boat) as Boat).name}`) : h('span', { class: 'badge' }, 'Buy a boat to go out')),
    h('div', { class: 'list stagger' }, stagger(boats.map((b) => {
      const access = boatAccess(b, state);
      const owned = access.kind === 'owned';
      const using = state.boat === b.id;
      let action: HTMLElement;
      if (using) action = h('span', { class: 'badge new' }, 'In use');
      else if (owned) action = h('button', { class: 'btn small', onclick: () => equipBoat(b.id) }, 'Use this one');
      else if (access.kind === 'level') action = h('span', { class: 'badge' }, access.reason);
      else action = h('button', { class: `btn small ${access.ok ? '' : 'busy'}`, onclick: () => { const r = buyBoat(b.id); toast(r.ok ? `${b.name} bought` : r.reason); } }, `Buy for ${fmt(b.price)} D`);
      return h('div', { class: `rod-card ${using ? 'equipped' : ''} ${access.kind === 'level' ? 'locked' : ''}` },
        h('div', { class: 'rod-head' }, h('strong', {}, b.name), h('span', { class: 'muted' }, `Level ${b.level} · ${fmt(b.price)} D`)),
        h('p', { class: 'muted' }, b.text),
        h('div', { class: 'meters' }, meter('Speed', Math.round(10 / b.travelSeconds * 10) / 10, 8), h('div', { class: 'meter' }, h('span', { class: 'muted' }, 'Storms'), h('span', {}), h('b', {}, b.stormSafe ? 'Safe' : 'Unsafe'))),
        h('div', { class: 'rod-foot' }, h('span', { class: 'muted' }, `Trip: ${b.travelSeconds} seconds`), action));
    }))));
}

// id: [label, what it shows, icon]
const TABS: Dict<[string, TabView, string]> = {
  bag: ['Bag', bagTab, 'bag'], rods: ['Rods', rodsTab, 'rod'], magic: ['Enchants', magicTab, 'magic'], book: ['Book', bookTab, 'book'],
  map: ['Map', mapTab, 'map'], quests: ['Quests', questsTab, 'quests'], world: ['World', worldTab, 'world'], boats: ['Row out', boatsTab, 'boat'],
  friends: ['Friends', viewTab('friends'), 'friends'], trades: ['Trades', viewTab('trades'), 'trade'], invite: ['Invites', viewTab('invite'), 'invite'], tournament: ['Leaders', viewTab('tournament'), 'crown'], characters: ['Characters', viewTab('characters'), 'heart'],
  advent: ['Advent', viewTab('advent'), 'calendar'], wish: ['Wish', viewTab('wish'), 'gift'],
  profile: ['Profile', profileTab, 'trophy'], settings: ['Settings', settingsTab, 'gear'],
};
// What the four buttons on the main screen open. A menu shows the tabs of one group.
const GROUPS = [['bag', 'rods', 'magic', 'book'], ['map', 'quests', 'world', 'boats'], ['friends', 'trades', 'invite', 'tournament', 'characters'], ['advent', 'wish'], ['profile'], ['settings']];
const HIDEABLE = new Set(['advent', 'wish', 'characters']);
const groupOf = (tab: string) => (GROUPS.find((g) => g.includes(tab)) as string[]).filter((id) => !HIDEABLE.has(id) || viewShown(id));
export const eventsOpen = () => ['advent', 'wish'].some(viewShown);
export const openEvents = () => openMenu(viewShown('wish') && viewDot('wish') ? 'wish' : ['advent', 'wish'].find(viewShown) as string);

function movePill() {
  if (!open) return;
  const on = open.tabs.querySelector<HTMLElement>('.tab.on');
  if (!on) return;
  open.pill.style.width = `${on.offsetWidth}px`;
  open.pill.style.transform = `translateX(${on.offsetLeft - 4}px)`;
}

// refresh() is for changes the player did not make (a save, news from the server). It waits while a text box is in use, because
// rebuilding the screen would throw the box away in the middle of a word. rerender() is for the player's own taps and never waits.
let pointerDown = false;
for (const [name, down] of [['pointerdown', true], ['pointerup', false], ['pointercancel', false]] as [string, boolean][]) globalThis.addEventListener?.(name, () => { pointerDown = down; }, true);
function refresh() {
  if (!open) return;
  if (typingIn(open.body)) { open.stale = true; return; }
  open.stale = false;
  render({ animate: false });
}
// After the box is left, wait for a tap in progress to finish: replacing a button under a finger would lose the tap.
function refreshLater() {
  if (!open?.stale) return;
  setTimeout(() => (pointerDown ? refreshLater() : refresh()), 250);
}

const ctx: MenuCtx = { close: () => closeMenu(), rerender: (reset = false) => render({ animate: reset }), refresh };

function render({ animate = true } = {}) {
  if (!open) return;
  const scroll = open.body.scrollTop;
  const [, fn] = TABS[open.tab];
  const content = fn(store.get(), ctx);
  if (!animate) content.querySelectorAll<HTMLElement>('.stagger > *, .meter i, .progress i').forEach((n) => { n.style.animation = 'none'; });
  open.body.replaceChildren(content);
  open.body.scrollTop = animate ? 0 : scroll;
  [...open.tabs.querySelectorAll<HTMLElement>('.tab')].forEach((b) => b.classList.toggle('on', b.dataset.tab === open!.tab));
  movePill();
}

export function closeMenu() {
  if (!open) return;
  const { el, veil, unsub } = open;
  open = null;
  unsub();
  el.classList.add('out'); veil.classList.add('out');
  setTimeout(() => { el.remove(); veil.remove(); }, 170);
  bus.emit('menu', false);
}

export function openMenu(tab: string): void {
  if (open && groupOf(open.tab).includes(tab)) { if (open.tab !== tab) { open.tab = tab; render(); } return; }
  if (open) { open.unsub(); open.el.remove(); open.veil.remove(); open = null; }
  const veil = h('div', { class: 'veil', onclick: closeMenu });
  const pill = h('span', { class: 'tab-pill' });
  const tabs = h('div', { class: `tabs ${groupOf(tab).length > 4 ? 'many' : ''}`, role: 'tablist' }, groupOf(tab).map((id) =>
    h('button', { class: `tab ${viewDot(id) ? 'has-dot' : ''}`, 'data-tab': id, role: 'tab', onclick: () => { open!.tab = id; render(); } }, icon(TABS[id][2], 32), h('span', {}, TABS[id][0]))));
  const body = h('div', { class: 'menu-body' });
  const el = h('div', { class: 'modal menu', role: 'dialog' },
    h('div', { class: 'menu-head' }, tabs, h('button', { class: 'btn ghost round menu-close', onclick: closeMenu, 'aria-label': 'Close' }, icon('close', 32))),
    body);
  (document.getElementById('ui') as HTMLElement).append(veil, el);
  // a sale or purchase refreshes the list in place, without replaying the entrance
  open = { tab, el, veil, tabs, pill, body, unsub: store.subscribe(refresh) };
  body.addEventListener('focusout', refreshLater);
  bus.emit('menu', true);
  render();
  requestAnimationFrame(movePill);
  setTimeout(movePill, 400);
}

export const menuIsOpen = () => !!open;
bus.on('banner', () => { if (open?.tab === 'profile') refresh(); });
setMenuOpener((tab) => (tab ? openMenu(tab) : closeMenu()));
