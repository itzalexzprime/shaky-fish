import { h } from './dom.js';
import { bus } from '../systems/bus.js';
import { activeEvents, activeWorld } from '../systems/adminState.js';
import { eventById, EVENT_TIERS } from '../../shared/events.js';
import { toast } from './overlays.js';
import { audio } from '../systems/audio.js';
import { formatLeft } from '../systems/world.js';
import * as net from '../online/net.js';
import * as christmas from '../systems/christmas.js';
import * as nullbiome from '../systems/nullbiome.js';
import { travelTo } from '../systems/actions.js';
import { store } from '../systems/store.js';
import { openNullShop } from './nullshop.js';
import { XMAS } from '../../shared/christmas.js';
import { icon } from './svg.js';

// A small strip under the top bar showing which admin events are running, with a countdown.
// The strip only ticks while there is something on it and the tab is visible.
const NS = 'http://www.w3.org/2000/svg';
function eventIcon(path) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('width', '16'); svg.setAttribute('height', '16');
  svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor'); svg.setAttribute('stroke-width', '1.7'); svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round');
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', path);
  svg.append(p);
  return svg;
}

export function initEvents() {
  const ui = document.getElementById('ui');
  const strip = h('div', { class: 'event-strip', 'aria-live': 'polite' });
  (ui.querySelector('.hud-mid') ?? ui).append(strip);
  let known = new Set();
  let timer = null;

  const paint = () => {
    const list = activeEvents();
    const forced = activeWorld();
    const xmas = christmas.isActive();
    const nullOn = nullbiome.isOpen();
    strip.replaceChildren(...(nullOn ? [nullChip()] : []), ...(xmas ? [
      h('div', { class: 'event-chip xmas', title: 'x1.5 XP and more snow' }, icon('tree', 16), h('strong', {}, XMAS.name), h('span', { class: 'event-left' }, christmas.countdown(christmas.msLeft()))),
      h('div', { class: 'event-chip xmas-xp', title: 'Christmas XP boost' }, h('strong', {}, `x${XMAS.xpMult} XP`)),
    ] : []), ...list.map((e) => {
      const def = eventById[e.id];
      return h('div', { class: `event-chip tier-${def.tier}`, title: def.text }, eventIcon(def.icon), h('strong', {}, def.name), h('span', { class: 'event-left' }, formatLeft(e.endsAt - Date.now())));
    }), ...(forced ? [h('div', { class: 'event-chip tier-normal', title: 'Set by Itz' }, h('strong', {}, [forced.season, forced.night == null ? null : forced.night ? 'night' : 'day', forced.weather].filter(Boolean).join(' · ')))] : []));
    strip.hidden = !list.length && !forced && !xmas && !nullOn;
    if (strip.hidden && timer) { clearInterval(timer); timer = null; }
  };
  const tickWhile = (on) => { if (on && !timer) timer = setInterval(() => { if (!document.hidden) paint(); }, 1000); };

  // The NULL biome chip: a button. Away from it, it takes you there; inside, it opens the Trader.
  // One button that is kept and only updated, so a tap is never lost to the once-a-second repaint.
  const nullName = h('strong', {}), nullLeft = h('span', { class: 'event-left' }), nullGo = h('span', { class: 'null-go' });
  const nullButton = h('button', { class: 'event-chip null-chip', onclick: () => { if (nullbiome.inBiome(store.get())) openNullShop(); else { const r = travelTo('null'); if (!r.ok) toast(r.reason); } } }, nullName, nullLeft, nullGo);
  const nullChip = () => {
    const soon = nullbiome.closingSoon();
    nullButton.classList.toggle('soon', soon);
    nullButton.title = soon ? 'Closing soon' : 'The NULL biome is open';
    nullName.textContent = soon ? 'NULL closing' : 'NULL open';
    nullLeft.textContent = nullbiome.countdown(nullbiome.msLeft());
    nullGo.textContent = nullbiome.inBiome(store.get()) ? 'Trader' : 'Enter';
    return nullButton;
  };
  let warned = null;
  let wasNull = nullbiome.isOpen();
  bus.on('nullb', ({ open, closingSoon }) => {
    const run = nullbiome.run();
    if (open && closingSoon && warned !== run?.runId && store.get().location === 'null') { warned = run.runId; toast('The NULL closes in 5 minutes. Sell your NULL fish now'); audio.play('rare'); }
    if (wasNull && !open && store.get().location !== 'null') toast('The NULL biome has closed');
    wasNull = open;
    paint();
    tickWhile(open);
  });

  let wasXmas = christmas.isActive();
  bus.on('xmas', ({ active }) => {
    if (wasXmas && !active) toast('The Christmas Event has ended. Everything you got is yours to keep');
    wasXmas = active;
    paint();
    tickWhile(active);
  });

  bus.on('admin', () => {
    const now = activeEvents();
    for (const e of now) {
      if (known.has(e.id)) continue;
      const def = eventById[e.id];
      toast(`${def.name} has started: ${def.text}`);
      if (EVENT_TIERS[def.tier].confirm || def.tier === 'op') audio.play('rare');
    }
    known = new Set(now.map((e) => e.id));
    paint();
    tickWhile(now.length || activeWorld() || christmas.isActive() || nullbiome.isOpen());
  });
  bus.on('net', () => { if (net.getStatus() !== 'online') paint(); });
  paint(); // the event may already be running from the saved state, before the server answers
  tickWhile(christmas.isActive() || nullbiome.isOpen());
}
