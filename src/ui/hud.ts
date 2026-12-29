import { h, raw, fmt, fmtShort, isTextBox, setText } from './dom.ts';
import { icon } from './svg.ts';
import { store } from '../systems/store.ts';
import { bus } from '../systems/bus.ts';
import { xpForNext, currentRod } from '../systems/actions.ts';
import { balance } from '../data/balance.ts';
import { formatLeft, cap } from '../systems/world.ts';
import { openMenu, closeMenu, menuIsOpen, openEvents, eventsOpen } from './menus.ts';
import { toast, showDaily } from './overlays.ts';
import { titleName } from '../../shared/title-names.ts';
import { whenFree } from './queue.ts';
import { getLang, onLang } from '../systems/lang.ts';
import { setZone, currentBoat } from '../systems/actions.ts';
import { audio } from '../systems/audio.ts';
import { baitIcon } from './baits.ts';
import './characters.ts';
import { baitById } from '../data/bait.ts';
import * as christmas from '../systems/christmas.ts';
import { inBiome as inNull } from '../systems/nullbiome.ts';
import { openNullShop } from './nullshop.ts';
import { openFrostShop } from './frostshop.ts';
import { worldViewDot, viewDot } from './tabs-world.ts';
import './tabs-advent.ts';
import { locationById } from '../data/locations.ts';
import * as net from '../online/net.ts';
import * as titan from '../online/titan.ts';
import { wishWaiting } from '../online/newyear.ts';
import { boostActive, snowActive } from '../systems/nyclock.ts';
import './wish.ts';
import type { Conditions, Dict, Save } from '../../shared/types.ts';
interface Earned { name: string; title?: string; xpGain?: number }

const SEASON_ICON: Dict<string> = { spring: 'sprout', summer: 'sun', autumn: 'leaf', winter: 'snowflake' };
const WEATHER_ICON: Dict<string> = { clear: 'sun', rain: 'rain', storm: 'storm', fog: 'fog', snow: 'snowflake', rainbow: 'rainbow' };

const navBtn = (name: string, label: string, onclick: () => void, cls = '') => h('button', { class: `nav-btn ${cls}`, onclick }, h('span', { class: 'snowcap' }), icon(name, 48), h('span', {}, label));

// One piece of the conditions panel: an icon, a name and a countdown.
function segment(tip: string) {
  const ico = h('span', { class: 'ico' });
  const name = h('span', { class: 'seg-name' });
  const left = h('span', { class: 'seg-left' });
  const el = h('div', { class: 'seg', title: tip }, ico, h('div', { class: 'seg-text' }, name, left));
  return { el, ico, name, left, kind: null as string | null };
}

export function initHud() {
  const ui = (document.getElementById('ui') as HTMLElement);
  setText(document.getElementById('rotate') as HTMLElement, 'Turn your phone sideways to fish');
  const speak = () => { document.documentElement.lang = getLang(); };
  onLang(speak);
  speak();

  // the plate: level, name, rod, money and XP. It opens the profile
  const levelBadge = h('span', { class: 'lvl' });
  const rodName = h('span', { class: 'plate-name' });
  const baitChip = h('span', { class: 'hud-bait' });
  const streakChip = h('span', { class: 'hud-streak', hidden: true, title: 'Catches in a row with this rod. A fish that gets away breaks it' });
  const xpFill = h('i', {});
  const money = h('span', { class: 'money' });
  const moneyWrap = h('span', { class: 'money-wrap' }, icon('coin', 16), money);
  const nullMoney = h('span', { class: 'money' });
  const nullWrap = h('span', { class: 'money-wrap null-wrap', hidden: true, title: 'N$: only exists in the NULL' }, h('span', { class: 'coin null-coin', 'aria-hidden': 'true' }, 'N'), nullMoney);
  const plate = h('button', { class: 'plate', 'aria-label': 'Your profile', onclick: () => openMenu('profile') },
    h('span', { class: 'plate-row' }, levelBadge, moneyWrap, nullWrap), h('span', { class: 'xp-bar' }, xpFill), h('span', { class: 'plate-row sub' }, rodName, baitChip, streakChip));

  const castLabel = h('span', {}, 'Cast');
  const castBtn = h('button', { class: 'cast ready', onclick: () => bus.emit('cast') }, h('span', { class: 'snowcap' }), castLabel);

  const seasonSeg = segment('Season. Changes every 5 hours 15 minutes.');
  const dnSeg = segment('Day and night each last 20 minutes.');
  const wxSeg = segment('Weather changes about every 15 minutes.');
  const eventName = h('span', { class: 'seg-name' }, ''), eventLeft = h('span', { class: 'seg-left' }, '');
  const eventSlot = h('div', { class: 'seg event-slot', hidden: true }, h('span', { class: 'ico' }, icon('events', 32)), h('div', { class: 'seg-text' }, eventName, eventLeft));
  const conditionsEl = h('div', { class: 'conditions', 'aria-label': 'World conditions' }, seasonSeg.el, dnSeg.el, wxSeg.el, eventSlot);

  // what is running right now. Phones show only pictures and times; a tap on one says the rest (data-tip)
  const boostText = 'x5 luck, x2 bar until Jan 3';
  const boostNote = h('div', { class: 'boost-note', hidden: true, 'data-tip': boostText }, icon('luck', 16), h('span', { class: 'chip-long' }, boostText), h('span', { class: 'chip-short' }, 'x5'));
  const notes = h('div', { class: 'hud-notes' }, boostNote);
  notes.addEventListener('pointerdown', (e) => { const { name, tip } = (e.target as Element).closest<HTMLElement>('[data-tip]')?.dataset ?? {}; if (tip) toast(name ? h('span', {}, h('b', {}, name), ' ', h('span', {}, tip)) : tip); });
  const settingsBtn = h('button', { class: 'plate settings-btn', onclick: () => openMenu('settings') }, icon('gear', 32), h('span', {}, 'Settings'));
  const top = h('div', { class: 'hud-top' }, h('div', { class: 'hud-left' }, plate), h('div', { class: 'hud-mid' }, conditionsEl, notes), settingsBtn);

  const mapBtn = navBtn('map', 'Map', () => openMenu('map'));
  const eventsBtn = navBtn('events', 'Events', () => openEvents(), 'events');
  const friendsBtn = navBtn('friends', 'Friends', () => openMenu(viewDot('trades') && !viewDot('friends') ? 'trades' : 'friends'));
  const flagFriends = () => friendsBtn.classList.toggle('alert', ['friends', 'trades', 'tournament'].some(viewDot));
  bus.on('friends', flagFriends); bus.on('tournament', flagFriends);

  // buttons that belong to where you are: a shop, the boat, a wish
  const shopBtn = h('button', { class: 'place-btn', hidden: true, onclick: openFrostShop }, icon('gift', 32), "Santa's Shop");
  const nullShopBtn = h('button', { class: 'place-btn null-shop-btn', hidden: true, onclick: openNullShop }, icon('magic', 32), 'The Trader');
  const boatLabel = h('span', {}, 'Row out');
  const row = () => { const r = setZone(store.get().zone === 'far' ? 'near' : 'far'); if (!r.ok) toast(r.reason); };
  const boatBtn = h('button', { class: 'place-btn boat-btn', hidden: true, onclick: row }, icon('boat', 32), boatLabel);
  // phones have no room over the water: there the boat stands next to Events, and the wish is only inside Events
  const boatNav = navBtn('boat', 'Row out', row, 'boat-nav');
  const nav = h('div', { class: 'nav' }, navBtn('bag', 'Bag', () => openMenu('bag')), mapBtn, castBtn, friendsBtn, eventsBtn, boatNav);
  const wishBtn = h('button', { class: 'place-btn wish-btn', hidden: true, onclick: () => openMenu('wish') }, icon('gift', 32), 'Make a wish');
  const bottom = h('div', { class: 'hud-bottom' }, h('div', { class: 'place-btns' }, wishBtn, shopBtn, nullShopBtn, boatBtn), nav);

  const paintNewYear = () => { wishBtn.hidden = !wishWaiting(); boostNote.hidden = !boostActive(); eventsBtn.hidden = !eventsOpen(); eventsBtn.classList.toggle('alert', viewDot('advent') || viewDot('wish')); ui.classList.toggle('snowy', snowActive()); };
  for (const e of ['newyear', 'world', 'net', 'xmas', 'advent']) bus.on(e, paintNewYear);
  paintNewYear();

  // Keys typed into a text box belong to the box: the game listens to Space and W for the whole page.
  for (const type of ['keydown', 'keyup', 'keypress'] as const) ui.addEventListener(type, (e) => { if (isTextBox(e.target) && e.key !== 'Escape') e.stopPropagation(); });

  ui.append(top, bottom);

  // A small dot on World while the Titan is awake or a reward is waiting.
  const flagWorld = () => {
    const b = net.getWorld()?.boss;
    const rw = titan.getMe()?.reward;
    const reward = rw && !store.get().online.claimedBoss.includes(rw.cycle);
    mapBtn.classList.toggle('alert', !!(b && b.status === 'active') || !!reward || worldViewDot());
  };
  bus.on('world', flagWorld); bus.on('titan', flagWorld); bus.on('net', flagWorld); bus.on('advent', flagWorld);
  flagWorld();

  // Announcements from the world server scroll past here. History is in the World tab.
  const ticker = h('div', { class: 'ticker paper', hidden: true, 'aria-live': 'polite' });
  ui.append(ticker);
  const queue: { text: string; kind?: string }[] = [];
  let showing = false;
  const showNext = () => {
    const next = queue.shift();
    if (!next) { showing = false; ticker.classList.remove('show'); setTimeout(() => { if (!showing) ticker.hidden = true; }, 300); return; }
    showing = true;
    if (next.kind === 'typed') ticker.replaceChildren(raw(next.text)); else setText(ticker, next.text);
    ticker.hidden = false;
    requestAnimationFrame(() => ticker.classList.add('show'));
    setTimeout(showNext, 6500);
  };
  bus.on<{ text: string }[]>('announce', (items) => { queue.push(...items.slice(-5)); if (!showing) showNext(); });

  // money counts up and shows the gain
  let shown = store.get().money;
  let raf = 0;
  const countTo = (target: number) => {
    cancelAnimationFrame(raf);
    const from = shown;
    const start = performance.now();
    const dur = Math.min(900, 300 + Math.abs(target - from) * 0.02);
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / dur);
      shown = from + (target - from) * (1 - Math.pow(1 - k, 3));
      setText(money, fmtShort(shown));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  };
  setText(money, fmtShort(shown));

  let lastLevel = store.get().level;
  let lastMoney = store.get().money;
  const paint = (s: Save) => {
    setText(levelBadge, `Level ${s.level}`);
    boatBtn.hidden = boatNav.hidden = !s.boat;
    setText(boatNav.lastElementChild as HTMLElement, s.zone === 'far' ? 'To shore' : 'Row out');
    setText(boatLabel, s.zone === 'far' ? 'Back to shore' : 'Row out');
    setText(rodName, currentRod().name);
    const bait = s.activeBait ? baitById[s.activeBait] : null;
    baitChip.hidden = !bait;
    baitChip.title = bait ? `${bait.name}: ${s.bait[bait.id] ?? 0} left` : '';
    baitChip.replaceChildren(...(bait ? [baitIcon(bait.id, 16) as Node, h('small', {}, `${s.bait[bait.id] ?? 0}`)] : []));
    const st = s.mastery.streak;
    streakChip.hidden = !(st.rod === s.rod && st.n >= 2);
    setText(streakChip, `Streak ${st.n}`);
    const need = xpForNext(s.level);
    xpFill.style.width = `${s.level >= balance.xp.maxLevel ? 100 : Math.min(100, (s.xp / need) * 100)}%`;
    if (s.money !== lastMoney) {
      if (s.money > lastMoney) {
        const gain = h('span', { class: 'float-gain' }, `+${fmtShort(s.money - lastMoney)} D`);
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
    const atSpikes = christmas.isActive() && !!locationById(store.get().location).eventOnly;
    shopBtn.hidden = !atSpikes;
  };
  const paintNull = () => {
    const here = inNull(store.get());
    nullWrap.hidden = !here;
    nullShopBtn.hidden = !here;
    setText(nullMoney, fmtShort(store.get().nullCash));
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
  const setSeg = (seg: ReturnType<typeof segment>, kind: string, iconName: string, label: string, ms: number, cls: string) => {
    if (seg.kind !== kind) {
      seg.kind = kind;
      seg.ico.replaceChildren(icon(iconName, 32));
      seg.el.dataset.kind = cls;
      setText(seg.name, label);
      seg.el.classList.remove('swap'); void seg.el.offsetWidth; seg.el.classList.add('swap');
    }
    setText(seg.left, formatLeft(ms));
  };
  bus.on<Conditions>('clock', (c) => {
    setSeg(seasonSeg, c.season, SEASON_ICON[c.season], cap(c.season), c.seasonMsLeft, c.season);
    setSeg(dnSeg, c.night ? 'night' : 'day', c.night ? 'moon' : 'sun', c.night ? 'Night' : 'Day', c.dayNightMsLeft, c.night ? 'night' : 'day');
    setSeg(wxSeg, c.weather, WEATHER_ICON[c.weather], cap(c.weather), c.weatherMsLeft, c.weather);
    eventSlot.hidden = !c.event;
    if (c.event) { setText(eventName, c.event.name); setText(eventLeft, formatLeft(c.event.msLeft)); }
  });

  bus.on<boolean>('minigame', (on) => ui.classList.toggle('minigame', on));
  bus.on<string>('state', (st) => {
    setText(castLabel, st === 'waiting' ? 'Pull in' : st === 'idle' ? 'Cast' : 'Fishing…');
    castBtn.classList.toggle('busy', st !== 'idle' && st !== 'waiting');
    castBtn.classList.toggle('ready', st === 'idle');
  });

  // told once the catch card is closed: the card already lists it, and the message would cover the fish's name
  const earned: Earned[] = [];
  let telling: ReturnType<typeof setInterval> | null = null;
  const tell = () => { if (document.querySelector('.modal, .gull-layer')) return; const a = earned.shift(); if (!a) { clearInterval(telling as ReturnType<typeof setInterval>); telling = null; return; } toast(`Achievement: ${a.name}${a.title ? ` (title: ${titleName(a.title)})` : ''} · +${fmt(a.xpGain ?? 0)} XP`); audio.play('achievement'); };
  bus.on<Earned[]>('achievement', (list) => { earned.push(...list); telling ??= setInterval(tell, 900); });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menuIsOpen()) closeMenu();
  });

  // the daily login reward shows up shortly after the game loads
  setTimeout(() => whenFree(showDaily), 1400);
}
