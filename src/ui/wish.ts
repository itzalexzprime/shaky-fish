import { titleName } from '../../shared/title-names.ts';
import { h, fmt, setText } from './dom.ts';
import { toast } from './overlays.ts';
import { registerWorldView } from './tabs-world.ts';
import { playSanta } from './santa.ts';
import { openMenu } from './menus-bridge.ts';
import { icon } from './svg.ts';
import { whenFree } from './queue.ts';
import { rodPic } from '../art/sheets.ts';
import { bus } from '../systems/bus.ts';
import { audio } from '../systems/audio.ts';
import { store } from '../systems/store.ts';
import { equipRod } from '../systems/actions.ts';
import { formatLeft } from '../systems/world.ts';
import { nyNow, wishActive } from '../systems/nyclock.ts';
import { claimGift, giftWaiting, makeWish, wishAccess, wishWaiting } from '../online/newyear.ts';
import { getIdentity } from '../online/identity.ts';
import { NEWYEAR, wishPrice } from '../../shared/newyear.ts';
import { rods, rodById } from '../data/rods.ts';
import { enchants, enchantById } from '../data/enchants.ts';
import type { Rod, Save, Wish } from '../../shared/types.ts';
import type { MenuCtx } from './menus-bridge.ts';

// ---------------- the wish ----------------
// What the player has picked so far. It lives outside the view, because the menu is rebuilt whenever something changes.
const pick: { rod: string | null; enchants: string[]; sure: boolean } = { rod: null, enchants: [], sure: false };
const forWish = rods.filter((r) => wishPrice(r) !== null).sort((a, b) => (wishPrice(a) as number) - (wishPrice(b) as number));

const closeMenu = () => openMenu(null);
const enchantNames = (ids: string[]) => ids.map((id) => enchantById[id].name).join(' and ');

async function send(rerender: () => void) {
  const r = await makeWish(pick.rod as string, [...pick.enchants]);
  if (!r.ok) { pick.sure = false; toast(r.reason); if (r.earlier) Object.assign(pick, { rod: r.earlier.rodId, enchants: [...r.earlier.enchants] }); return rerender(); }
  closeMenu();
  await playSanta({
    name: getIdentity()?.name, rod: rodById(r.wish!.rodId), lines: [`With ${enchantNames(r.wish!.enchants)}`],
    actions: [{ label: 'Take it fishing', run: () => equipRod(r.wish!.rodId) }],
  });
}

function wishView(state: Save, ctx: MenuCtx) {
  const rerender = () => ctx.rerender();
  const made = state.newyear.wish;
  if (made) {
    return h('div', { class: 'titan-card' }, h('strong', { class: 'titan-title' }, 'Your wish came true'),
      h('p', {}, `${rodById(made.rodId).name}, with ${enchantNames(made.enchants)}`),
      h('button', { class: 'btn small', onclick: () => { closeMenu(); playSanta({ name: getIdentity()?.name, rod: rodById(made.rodId), lines: [`With ${enchantNames(made.enchants)}`] }); } }, 'Watch it again'));
  }
  const waiting = state.newyear.pending; // sent, and the answer never came: only that wish can be finished
  if (waiting) Object.assign(pick, { rod: waiting.rodId, enchants: [...waiting.enchants] });
  const rod = pick.rod ? rodById(pick.rod) : null;
  const access = rod ? wishAccess(rod, state) : null;
  const ready = !!rod && access!.ok && pick.enchants.length === NEWYEAR.wishEnchants;
  const chooseRod = (id: string) => { pick.rod = id; pick.sure = false; rerender(); };
  const toggle = (id: string) => {
    if (pick.enchants.includes(id)) pick.enchants = pick.enchants.filter((x) => x !== id);
    else pick.enchants = [...pick.enchants, id].slice(-NEWYEAR.wishEnchants); // a third pick replaces the oldest
    pick.sure = false;
    rerender();
  };
  if (waiting) {
    return h('div', { class: 'titan-card' }, h('strong', { class: 'titan-title' }, 'Your wish is on its way'),
      h('p', {}, `${rod!.name} with ${enchantNames(pick.enchants)}, for ${access!.price ? `${fmt(access!.price)} D` : 'free'}. The connection was lost before the answer arrived. Nothing was taken yet.`),
      access!.ok ? null : h('p', {}, `${access!.reason}. It waits for you.`),
      h('button', { class: `btn big ${access!.ok ? '' : 'busy'}`, disabled: !access!.ok, onclick: () => send(rerender) }, 'Finish my wish'));
  }
  return h('div', { class: 'wish-view' },
    h('div', { class: 'titan-card' }, h('strong', { class: 'titan-title' }, 'One wish, any level'),
      h('p', { class: 'muted' }, `Pick a rod and two enchants. You pay the price of the rod, the enchants are free. Only one wish per player. Ends in ${formatLeft(NEWYEAR.wish[1] - nyNow())}.`)),
    h('h3', { class: 'section' }, '1. The rod'),
    h('div', { class: 'wish-grid', role: 'group', 'aria-label': 'Rod' }, forWish.map((r) => {
      const a = wishAccess(r, state);
      return h('button', { class: `wish-item ${pick.rod === r.id ? 'on' : ''} ${a.ok ? '' : 'poor'}`, 'aria-pressed': pick.rod === r.id ? 'true' : 'false', onclick: () => chooseRod(r.id) },
        rodPic(r.id, 2), h('strong', {}, r.name), h('span', { class: 'muted small' }, a.price === 0 ? 'Yours already, free' : `${fmt(a.price as number)} D`), h('span', { class: 'muted small' }, `Luck ${r.luck}%`));
    })),
    h('h3', { class: 'section' }, `2. Two enchants (${pick.enchants.length} of ${NEWYEAR.wishEnchants})`),
    h('div', { class: 'wish-grid', role: 'group', 'aria-label': 'Enchants' }, enchants.map((e) => h('button', { class: `wish-item ${pick.enchants.includes(e.id) ? 'on' : ''}`, 'aria-pressed': pick.enchants.includes(e.id) ? 'true' : 'false', onclick: () => toggle(e.id) },
      h('strong', {}, e.name), h('span', { class: 'muted small' }, e.text)))),
    h('div', { class: 'wish-foot' },
      h('p', {}, !rod ? 'Pick a rod first' : !access!.ok ? `${rod.name}: ${access!.reason}` : pick.enchants.length < NEWYEAR.wishEnchants ? `${rod.name}: pick ${NEWYEAR.wishEnchants - pick.enchants.length} more` : `${rod.name} with ${enchantNames(pick.enchants)}`),
      h('button', { class: `btn big ${ready ? '' : 'busy'}`, disabled: !ready, onclick: () => { if (!pick.sure) { pick.sure = true; return rerender(); } send(rerender); } },
        pick.sure ? `Yes, wish for ${access!.price ? `${fmt(access!.price)} D` : 'it'}` : 'Make the wish')));
}

registerWorldView('wish', 'Wish', wishView, { offline: true, shown: () => wishActive() || !!store.get().newyear.wish || !!store.get().newyear.pending, dot: () => wishWaiting() });

// ---------------- the gift ----------------
let shown = false;
function showGift() {
  if (!giftWaiting()) return null;
  return new Promise<void>((resolve) => {
  const veil = h('div', { class: 'veil' });
  const shut = () => { card.remove(); veil.remove(); bus.emit('menu', false); resolve(); };
  const rod = rodById(NEWYEAR.gift.rod);
  const take: HTMLButtonElement = h('button', { class: 'btn big', onclick: async () => {
    take.disabled = true;
    const r = await claimGift();
    if (!r.ok) { take.disabled = false; setText(msg, (r as { reason?: string }).reason); return; }
    audio.play('gift');
    shut();
    toast(r.applied ? `${fmt(NEWYEAR.gift.money)} D, ${rod.name} and a title are yours` : 'You already have this gift');
  } }, 'Open it');
  const msg = h('p', { class: 'muted center', role: 'status' }, '');
  const card = h('div', { class: 'modal catch-card split daily', role: 'dialog', 'aria-label': 'A New Year gift' },
    h('div', { class: 'hero-wrap gift' }, rodPic('firework2026', 3)), h('div', { class: 'card-info' }, h('h2', {}, 'Happy New Year!'),
    h('p', { class: 'price big' }, `${fmt(NEWYEAR.gift.money)} D`), h('p', { class: 'center' }, `${rod.name}, only this New Year`), h('p', { class: 'muted center' }, `And the title "${titleName(NEWYEAR.gift.title)}" for your profile`),
    msg), h('div', { class: 'card-foot' }, h('button', { class: 'btn ghost', onclick: shut }, 'Later'), take));
  bus.emit('menu', true);
  (document.getElementById('ui') as HTMLElement).append(veil, card);
  });
}

// Offered once per visit, when nothing else is on the screen and the server has answered (so the date is right).
export function initNewYear() {
  bus.on<unknown>('world', (w) => {
    if (!w || shown || !giftWaiting()) return;
    shown = true;
    whenFree(showGift);
  });
}
