import { h } from './dom.js';
import { store } from '../systems/store.js';
import { setDebug, getDebug, conditions, CONSTANTS as C, SEASONS, WEATHERS, formatLeft, cap } from '../systems/world.js';
import { rods } from '../data/rods.js';
import { fish, fishById } from '../data/fish.js';
import { locations } from '../data/locations.js';
import { recordCatch, currentRod, travelTo, checkAchievements, todayStr, dateKey } from '../systems/actions.js';
import { audio } from '../systems/audio.js';
import { settings } from '../systems/settings.js';
import { showDaily } from './overlays.js';
import { junk, treasure } from '../data/junk.js';
import { boats } from '../data/boats.js';
import * as net from '../online/net.js';
import * as titan from '../online/titan.js';
import * as tournament from '../online/tournament.js';

// Only exists when the page is opened with ?debug=1. Used for testing and tuning.
// ?playtest=1 unlocks everything so the whole game can be tried: every rod, both boats,
// plenty of D and bait. Your level and progress are left alone.
function grantPlaytest() {
  const s = store.get();
  store.set({
    ownedRods: [...new Set([...s.ownedRods, ...rods.map((r) => r.id)])],
    boats: [...new Set([...s.boats, ...boats.map((b) => b.id)])],
    boat: 'runner', // the storm-safe boat, so playtesting is never blocked by weather
    money: Math.max(s.money, 5000000),
    bait: Object.fromEntries(['worm', 'shiny', 'golden'].map((id) => [id, Math.max(s.bait[id] ?? 0, 25)])),
  });
}

export function initDebug(game) {
  const params = new URLSearchParams(globalThis.location?.search ?? '');
  if (params.get('playtest') === '1') grantPlaytest();
  if (params.get('debug') !== '1') return;

  const api = {
    conditions,
    addTime: (ms) => setDebug({ offsetMs: getDebug().offsetMs + ms }),
    setTime: (offsetMs) => setDebug({ offsetMs }),
    force: (force) => setDebug({ force }),
    setLevel: (level) => { store.set({ level, xp: 0 }); checkAchievements(); },
    giveBoats: () => store.set({ boats: ['rowboat', 'runner'], boat: store.get().boat ?? 'rowboat' }),
    addBait: (id, n = 5) => store.set({ bait: { ...store.get().bait, [id]: (store.get().bait[id] ?? 0) + n } }),
    setStats: (patch) => { store.set({ stats: { ...store.get().stats, ...patch } }); checkAchievements(); },
    set: (patch) => { store.set(patch); checkAchievements(); },
    setDate: (key) => { globalThis.__today = key; },
    nextDay: () => { const [y, m, dd] = todayStr().split('-').map(Number); globalThis.__today = dateKey(new Date(y, m - 1, dd + 1)); return globalThis.__today; },
    showDaily: () => showDaily(),
    pullJunk: (kind = 'junk') => game.scene.getScene('Lake')?.pullJunk(kind === 'treasure' ? { kind: 'treasure', item: treasure[0], money: 750, bait: { worm: 2 } } : { kind: 'junk', item: junk[0] }),
    audio: () => audio.state(),
    audioApi: audio,
    settings,
    unlockAudio: () => audio.unlock(),
    checkAchievements,
    addMoney: (n) => store.set({ money: store.get().money + n }),
    giveAllRods: () => store.set({ ownedRods: rods.map((r) => r.id) }),
    setRod: (id) => store.set({ ownedRods: [...new Set([...store.get().ownedRods, id])], rod: id }),
    setLocation: (id) => travelTo(id),
    catchFish: (id) => recordCatch(fishById[id], currentRod()),
    net, titan, tournament,
    // Plays the real end-of-reel path for a catch (records it, feeds the wake meter, shows the catch card).
    finishCatch: (id) => game.scene.getScene('Lake')?.afterReel(fishById[id], currentRod(), true),
    // Hooks a chosen fish right now, as if it had just bitten (skips the wait).
    hook: (id) => game.scene.getScene('Lake')?.hooked(fishById[id]),
    fillBook: (n = 50) => store.set({ book: { ...store.get().book, ...Object.fromEntries(fish.slice(0, n).map((f) => [f.id, { caught: 1, bestKg: 1, mutations: [] }])) } }),
    reset: () => { store.reset(); },
    scene: (key) => game.scene.getScene(key),
  };
  window.__debug = api;

  const out = h('div', { class: 'out' });
  const sel = (items, onchange, blank) => h('select', { onchange: (e) => onchange(e.target.value) },
    blank ? h('option', { value: '' }, blank) : null, items.map((i) => h('option', { value: i.value ?? i }, i.label ?? i)));
  const btn = (label, fn) => h('button', { onclick: fn }, label);
  const forced = {};
  const applyForce = () => setDebug({ force: { ...forced } });

  const panel = h('details', { class: 'debug paper', open: true },
    h('summary', {}, 'Debug'),
    h('div', { class: 'row' },
      btn('+20 min', () => api.addTime(20 * C.MIN)), btn('+1 h', () => api.addTime(60 * C.MIN)),
      btn('+5h15', () => api.addTime(C.SEASON)), btn('-5h15', () => api.addTime(-C.SEASON)), btn('Reset time', () => { api.setTime(0); })),
    h('div', { class: 'row' },
      sel(SEASONS.map((s) => ({ value: s, label: cap(s) })), (v) => { v ? (forced.season = v) : delete forced.season; applyForce(); }, 'Season: auto'),
      sel([{ value: 'day', label: 'Day' }, { value: 'night', label: 'Night' }], (v) => { v ? (forced.night = v === 'night') : delete forced.night; applyForce(); }, 'Time: auto'),
      sel(WEATHERS.map((w) => ({ value: w, label: cap(w) })), (v) => { v ? (forced.weather = v) : delete forced.weather; applyForce(); }, 'Weather: auto')),
    h('div', { class: 'row' },
      sel(locations.map((l) => ({ value: l.id, label: l.name })), (v) => api.setLocation(v)),
      sel(rods.map((r) => ({ value: r.id, label: r.name })), (v) => api.setRod(v))),
    h('div', { class: 'row' },
      btn('Boats', api.giveBoats), btn('+5 bait', () => ['worm', 'shiny', 'golden'].forEach((b) => api.addBait(b, 5))), btn('Next day', () => api.nextDay()), btn('Junk', () => api.pullJunk('junk')), btn('Chest', () => api.pullJunk('treasure'))),
    h('div', { class: 'row' },
      btn('All rods', api.giveAllRods), btn('+1M D', () => api.addMoney(1e6)), btn('Lv 300', () => api.setLevel(300)), btn('Fill book 50', () => api.fillBook(50))),
    h('div', { class: 'row' },
      sel(fish.map((f) => ({ value: f.id, label: `${f.name} (${f.tier})` })), (v) => { panel.dataset.fish = v; }),
      btn('Hook it', () => api.hook(panel.dataset.fish || fish[0].id))),
    out);
  panel.dataset.fish = fish[0].id;
  document.getElementById('ui').append(panel);

  setInterval(() => {
    const c = conditions();
    const d = getDebug();
    out.textContent = `${cap(c.season)} ${formatLeft(c.seasonMsLeft)} | ${c.night ? 'Night' : 'Day'} ${formatLeft(c.dayNightMsLeft)} | ${cap(c.weather)} ${formatLeft(c.weatherMsLeft)} | offset ${(d.offsetMs / C.MIN).toFixed(0)} min`;
  }, 500);
}
