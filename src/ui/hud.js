import { h, fmt, isTextBox } from './dom.js';
import { icon } from './svg.js';
import { store } from '../systems/store.js';
import { bus } from '../systems/bus.js';
import { xpForNext, currentRod } from '../systems/actions.js';
import { balance } from '../data/balance.js';
import { formatLeft, cap } from '../systems/world.js';
import { openMenu, closeMenu, menuIsOpen } from './menus.js';
import { toast, showDaily } from './overlays.js';
import { setZone, currentBoat } from '../systems/actions.js';
import { audio } from '../systems/audio.js';
import { baitIcon } from './baits.js';
import { baitById } from '../data/bait.js';
import * as christmas from '../systems/christmas.js';
import { inBiome as inNull } from '../systems/nullbiome.js';
import { openNullShop } from './nullshop.js';
import { openFrostShop } from './frostshop.js';
import { showWorldView, worldViewDot } from './tabs-world.js';
import './tabs-advent.js';
import { locationById } from '../data/locations.js';
import * as net from '../online/net.js';
import { getIdentity } from '../online/identity.js';
import * as titan from '../online/titan.js';
import { wishWaiting } from '../online/newyear.js';
import { boostActive } from '../systems/nyclock.js';
import './wish.js';
import * as tournament from '../online/tournament.js';

const SEASON_ICON = { spring: 'sprout', summer: 'sun', autumn: 'leaf', winter: 'snowflake' };
const WEATHER_ICON = { clear: 'sun', rain: 'rain', storm: 'storm', fog: 'fog', snow: 'snowflake', rainbow: 'rainbow' };

const dockBtn = (name, label, onclick) =>
  h('button', { class: 'dock-btn', onclick, 'aria-label': label }, icon(name, 20), h('span', {}, label));

// One piece of the conditions panel: an icon, a name and a countdown.
function segment(tip) {
  const ico = h('span', { class: 'ico' });
  const name = h('span', { class: 'seg-name' });
  const left = h('span', { class: 'seg-left' });
  const el = h('div', { class: 'seg', title: tip }, ico, h('div', { class: 'seg-text' }, name, left));
  return { el, ico, name, left, kind: null };
}

export function initHud() {
  const ui = document.getElementById('ui');

  const levelBadge = h('div', { class: 'lvl-badge' });
  const rodName = h('strong', {});
  const baitChip = h('span', { class: 'hud-bait' });
  const streakChip = h('span', { class: 'hud-streak', hidden: true, title: 'Catches in a row with this rod. A fish that gets away breaks it' });
  const xpFill = h('span', { class: 'xp-fill' });
  const money = h('span', { class: 'money' });
  const moneyWrap = h('div', { class: 'pill paper money-wrap' }, h('span', { class: 'coin', 'aria-hidden': 'true' }, 'D'), money);
  const nullMoney = h('span', { class: 'money' });
  const nullWrap = h('div', { class: 'pill paper money-wrap null-wrap', hidden: true, title: 'N$: only exists in the NULL' }, h('span', { class: 'coin null-coin', 'aria-hidden': 'true' }, 'N$'), nullMoney);
  const castBtn = h('button', { class: 'btn big cast ready', onclick: () => bus.emit('cast') }, 'Cast');

  const seasonSeg = segment('Season. Changes every 5 hours 15 minutes.');
  const dnSeg = segment('Day and night each last 20 minutes.');
  const wxSeg = segment('Weather changes about every 15 minutes.');
  const eventName = h('span', { class: 'seg-name' }, 'Event');
  const eventLeft = h('span', { class: 'seg-left' }, 'None soon');
  const eventSlot = h('div', { class: 'seg event-slot', id: 'event-slot', title: 'Special events will show up here' }, h('span', { class: 'ico' }, icon('calendar', 18)), h('div', { class: 'seg-text' }, eventName, eventLeft));
  const conditionsEl = h('div', { class: 'conditions paper', 'aria-label': 'World conditions' }, seasonSeg.el, dnSeg.el, wxSeg.el, eventSlot);

  // the little tree shows while the Christmas Event runs
  const xmasBtn = h('button', { class: 'btn ghost round gear xmas-btn', 'aria-label': 'Christmas Event', hidden: true, onclick: () => { showWorldView('advent'); openMenu('world'); } }, icon('tree', 22));

  const top = h('div', { class: 'hud-top' },
    h('div', { class: 'player paper' }, levelBadge, h('div', { class: 'player-info' }, h('div', { class: 'rod-line' }, rodName, baitChip, streakChip), h('div', { class: 'xp-bar' }, xpFill))),
    conditionsEl,
    h('div', { class: 'row gap' }, moneyWrap, nullWrap, xmasBtn, h('button', { class: 'btn ghost round gear', 'aria-label': 'Settings', onclick: () => openMenu('settings') }, icon('gear', 20))));

  const boatLabel = h('span', {}, 'Boats');
  const boatBtn = h('button', { class: 'dock-btn', 'aria-label': 'Boat', onclick: () => {
    const s = store.get();
    if (!s.boat) return openMenu('boats');
    const r = setZone(s.zone === 'far' ? 'near' : 'far');
    if (!r.ok) toast(r.reason);
  } }, icon('boat', 20), boatLabel);

  const worldBtn = dockBtn('globe', 'World', () => openMenu('world'));
  const bottom = h('div', { class: 'hud-bottom' },
    h('div', { class: 'dock paper' },
      dockBtn('bag', 'Bag', () => openMenu('bag')),
      dockBtn('rod', 'Rods', () => openMenu('rods')),
      dockBtn('book', 'Book', () => openMenu('book')),
      dockBtn('scroll', 'Quests', () => openMenu('quests'))),
    castBtn,
    h('div', { class: 'dock paper end' },
      dockBtn('map', 'Map', () => openMenu('map')),
      worldBtn,
      boatBtn,
      dockBtn('trophy', 'Profile', () => openMenu('profile'))));

  // Santa's shop, only while you stand in Frozen Spikes
  const shopBtn = h('button', { class: 'btn small shop-btn', hidden: true, onclick: openFrostShop }, icon('gift', 16), "Santa's Shop");

  const nullShopBtn = h('button', { class: 'btn small shop-btn null-shop-btn', hidden: true, onclick: openNullShop }, icon('gift', 16), 'The Trader');
  // New Year: the wish button, and what is boosted right now
  const wishBtn = h('button', { class: 'btn small shop-btn wish-btn', hidden: true, onclick: () => { showWorldView('wish'); openMenu('world'); } }, icon('gift', 16), 'Make a wish');
  const boostNote = h('div', { class: 'boost-note paper', hidden: true }, 'x5 luck and a x2 white bar until January 3');
  const paintNewYear = () => { wishBtn.hidden = !wishWaiting(); boostNote.hidden = !boostActive(); };
  for (const e of ['newyear', 'world', 'net']) bus.on(e, paintNewYear);
  paintNewYear();

  // Keys typed into a text box belong to the box: the game listens to Space and W for the whole page.
  for (const type of ['keydown', 'keyup', 'keypress']) ui.addEventListener(type, (e) => { if (isTextBox(e.target) && e.key !== 'Escape') e.stopPropagation(); });

  ui.append(top, bottom, shopBtn, nullShopBtn, wishBtn, boostNote);

  // A small dot on World while the Titan is awake or a reward is waiting.
  const flagWorld = () => {
    const b = net.getWorld()?.boss;
    const rw = titan.getMe()?.reward;
    const reward = rw && !store.get().online.claimedBoss.includes(rw.cycle);
    const tw = tournament.getMe()?.reward;
    const prize = tw && !store.get().online.claimedWeeks.includes(tw.week);
    worldBtn.classList.toggle('alert', !!(b && b.status === 'active') || !!reward || !!prize || worldViewDot());
    xmasBtn.classList.toggle('alert', worldViewDot());
  };
  bus.on('world', flagWorld); bus.on('titan', flagWorld); bus.on('net', flagWorld); bus.on('tournament', flagWorld); bus.on('advent', flagWorld);
  flagWorld();

  // Announcements from the world server scroll past here. History is in the World tab.
  const ticker = h('div', { class: 'ticker paper', hidden: true, 'aria-live': 'polite' });
  ui.append(ticker);
  const queue = [];
  let showing = false;
  const showNext = () => {
    const next = queue.shift();
    if (!next) { showing = false; ticker.classList.remove('show'); setTimeout(() => { if (!showing) ticker.hidden = true; }, 300); return; }
    showing = true;
    ticker.textContent = next.text;
    ticker.hidden = false;
    requestAnimationFrame(() => ticker.classList.add('show'));
    setTimeout(showNext, 6500);
  };
  bus.on('announce', (items) => { queue.push(...items.slice(-5)); if (!showing) showNext(); });

  // money counts up and shows the gain
  let shown = store.get().money;
  let raf = 0;
  const countTo = (target) => {
    cancelAnimationFrame(raf);
    const from = shown;
    const start = performance.now();
    const dur = Math.min(900, 300 + Math.abs(target - from) * 0.02);
    const tick = (now) => {
      const k = Math.min(1, (now - start) / dur);
      shown = from + (target - from) * (1 - Math.pow(1 - k, 3));
      money.textContent = fmt(shown);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  };
  money.textContent = fmt(shown);

  let lastLevel = store.get().level;
  let lastMoney = store.get().money;
  const paint = (s) => {
    levelBadge.textContent = s.level;
    boatLabel.textContent = !s.boat ? 'Boats' : s.zone === 'far' ? 'Shore' : 'Row out';
    rodName.textContent = getIdentity()?.name ? `${getIdentity().name} · ${currentRod().name}` : currentRod().name;
    const bait = s.activeBait ? baitById[s.activeBait] : null;
    baitChip.hidden = !bait;
    baitChip.title = bait ? `${bait.name}: ${s.bait[bait.id] ?? 0} left` : '';
    baitChip.replaceChildren(...(bait ? [baitIcon(bait.id, 16), h('small', {}, `${s.bait[bait.id] ?? 0}`)] : []));
    const st = s.mastery.streak;
    streakChip.hidden = !(st.rod === s.rod && st.n >= 2);
    streakChip.textContent = `Streak ${st.n}`;
    const need = xpForNext(s.level);
    xpFill.style.width = `${s.level >= balance.xp.maxLevel ? 100 : Math.min(100, (s.xp / need) * 100)}%`;
    if (s.money !== lastMoney) {
      if (s.money > lastMoney) {
        const gain = h('span', { class: 'float-gain' }, `+${fmt(s.money - lastMoney)} D`);
        moneyWrap.append(gain);
        setTimeout(() => gain.remove(), 1300);
        money.classList.remove('bump'); void money.offsetWidth; money.classList.add('bump');
      }
      countTo(s.money);
      lastMoney = s.money;
    }
    if (s.level > lastLevel) {
      levelBadge.classList.remove('pop'); void levelBadge.offsetWidth; levelBadge.classList.add('pop');
      toast(`Level ${s.level}`);
    }
    lastLevel = s.level;
  };
  store.subscribe(paint);
  paint(store.get());

  const paintXmas = () => {
    xmasBtn.hidden = !christmas.isActive();
    const atSpikes = christmas.isActive() && !!locationById(store.get().location).eventOnly;
    shopBtn.hidden = !atSpikes;
    ui.classList.toggle('snowy', christmas.isActive()); // snow settles on the buttons for the whole event
  };
  const paintNull = () => {
    const here = inNull(store.get());
    nullWrap.hidden = !here;
    nullShopBtn.hidden = !here;
    nullMoney.textContent = fmt(store.get().nullCash);
  };
  bus.on('nullb', paintNull);
  store.subscribe(paintNull);
  paintNull();
  bus.on('xmas', paintXmas);
  store.subscribe(paintXmas);
  paintXmas();

  // a one-time tip: baits moved somewhere easier to find
  setTimeout(() => {
    const s = store.get();
    if (s.hints.baits) return;
    toast('Baits are now in the Rods tab');
    store.set({ hints: { ...s.hints, baits: true } });
  }, 3200);

  // conditions: icons swap only when the value changes, countdowns tick every second
  const setSeg = (seg, kind, iconName, label, ms, cls) => {
    if (seg.kind !== kind) {
      seg.kind = kind;
      seg.ico.replaceChildren(icon(iconName, 18));
      seg.el.dataset.kind = cls;
      seg.name.textContent = label;
      seg.el.classList.remove('swap'); void seg.el.offsetWidth; seg.el.classList.add('swap');
    }
    seg.left.textContent = formatLeft(ms);
  };
  bus.on('clock', (c) => {
    setSeg(seasonSeg, c.season, SEASON_ICON[c.season], cap(c.season), c.seasonMsLeft, c.season);
    setSeg(dnSeg, c.night ? 'night' : 'day', c.night ? 'moon' : 'sun', c.night ? 'Night' : 'Day', c.dayNightMsLeft, c.night ? 'night' : 'day');
    setSeg(wxSeg, c.weather, WEATHER_ICON[c.weather], cap(c.weather), c.weatherMsLeft, c.weather);
    eventName.textContent = c.event ? c.event.name : 'Event';
    eventLeft.textContent = c.event ? formatLeft(c.event.msLeft) : 'None soon';
  });

  bus.on('minigame', (on) => ui.classList.toggle('minigame', on));
  bus.on('state', (st) => {
    castBtn.textContent = st === 'waiting' ? 'Pull in' : st === 'idle' ? 'Cast' : 'Fishing…';
    castBtn.classList.toggle('busy', st !== 'idle' && st !== 'waiting');
    castBtn.classList.toggle('ready', st === 'idle');
  });

  bus.on('achievement', (list) => list.forEach((a, i) => setTimeout(() => { toast(`Achievement: ${a.name}${a.title ? ` (title: ${a.title})` : ''} · +${fmt(a.xpGain ?? 0)} XP`); audio.play('achievement'); }, 400 + i * 900)));

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menuIsOpen()) closeMenu();
  });

  // the daily login reward shows up shortly after the game loads
  setTimeout(() => { if (!menuIsOpen()) showDaily(); }, 1400);
}
