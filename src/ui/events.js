import { h } from './dom.js';
import { bus } from '../systems/bus.js';
import { activeEvents, activeWorld } from '../systems/adminState.js';
import { eventById, EVENT_TIERS } from '../../shared/events.js';
import { toast } from './overlays.js';
import { audio } from '../systems/audio.js';
import { formatLeft } from '../systems/world.js';
import * as net from '../online/net.js';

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
  ui.append(strip);
  let known = new Set();
  let timer = null;

  const paint = () => {
    const list = activeEvents();
    const forced = activeWorld();
    strip.replaceChildren(...list.map((e) => {
      const def = eventById[e.id];
      return h('div', { class: `event-chip tier-${def.tier}`, title: def.text }, eventIcon(def.icon), h('strong', {}, def.name), h('span', { class: 'event-left' }, formatLeft(e.endsAt - Date.now())));
    }), ...(forced ? [h('div', { class: 'event-chip tier-normal', title: 'Set by Itz' }, h('strong', {}, [forced.season, forced.night == null ? null : forced.night ? 'night' : 'day', forced.weather].filter(Boolean).join(' · ')))] : []));
    strip.hidden = !list.length && !forced;
    if (!list.length && !forced && timer) { clearInterval(timer); timer = null; }
  };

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
    if ((now.length || activeWorld()) && !timer) timer = setInterval(() => { if (!document.hidden) paint(); }, 1000);
  });
  bus.on('net', () => { if (net.getStatus() !== 'online') paint(); });
  strip.hidden = true;
}
