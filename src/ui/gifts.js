import { h } from './dom.js';
import { bus } from '../systems/bus.js';
import { icon } from './svg.js';
import { audio } from '../systems/audio.js';

// "A gift from Itz!" One popup per gift, one after another.
const root = () => document.getElementById('ui');
const queue = [];
let open = false;

function showNext() {
  const gift = queue.shift();
  if (!gift) { open = false; return; }
  open = true;
  audio.play('gift');
  const veil = h('div', { class: 'veil' });
  const close = () => { card.classList.add('out'); veil.classList.add('out'); setTimeout(() => { card.remove(); veil.remove(); bus.emit('menu', false); showNext(); }, 170); };
  const from = gift.from ?? 'Itz';
  const thanks = h('button', { class: 'btn big', onclick: close }, `Thanks, ${from}`);
  const card = h('div', { class: 'modal catch-card daily', role: 'dialog', 'aria-label': `A gift from ${from}` },
    h('h2', {}, `A gift from ${from}!`),
    h('div', { class: 'hero-wrap gift' }, icon('gift', 64)),
    h('p', { class: 'price big' }, gift.title),
    ...gift.lines.map((l) => h('p', { class: 'muted center' }, l)),
    gift.note ? h('p', { class: 'center' }, gift.note) : null,
    thanks);
  bus.emit('menu', true);
  root().append(veil, card);
  setTimeout(() => thanks.focus(), 400);
}

export function initGifts() {
  bus.on('gift', (g) => { queue.push(g); if (!open) showNext(); });
}
