import { h } from './dom.js';
import { bus } from '../systems/bus.js';
import { audio } from '../systems/audio.js';
import yard from '../art/px/yard.png';
import santaA from '../art/px/santa_a.png';
import santaB from '../art/px/santa_b.png';
import santaC from '../art/px/santa_c.png';
import santaBend from '../art/px/santa_bend.png';
import presentUrl from '../art/px/present.png';
import presentOpen from '../art/px/present_open.png';
import lidUrl from '../art/px/lid.png';

// The wish comes true: Santa walks in at night, leaves a present under the tree and goes. The present opens and the rod rises out of it.
// Drawn on a 320x180 canvas, so every pixel is as big as in the rest of the scene.
const W = 320, H = 180;
const GROUND = 158; // where Santa's boots stand
const SPOT = 166; // left edge of the present
const T = { arrive: 2.6, drop: 3.5, gone: 6.3, open: 7.1, up: 8.3 }; // seconds
const WALK = ['a', 'b', 'a', 'c'];
const SOURCES = { yard, a: santaA, b: santaB, c: santaC, bend: santaBend, present: presentUrl, openBox: presentOpen, lid: lidUrl };

const load = (src) => new Promise((resolve) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => resolve(null); i.src = src; });
const css = (n) => `#${n.toString(16).padStart(6, '0')}`;
const ease = (k) => 1 - (1 - k) ** 3;
const flakes = Array.from({ length: 70 }, (_, i) => ({ x: (i * 97) % W, y: (i * 53) % H, v: 9 + (i % 5) * 4, s: i % 9 === 0 ? 2 : 1 }));

// The wished rod, standing upright, in its own colours.
function drawRod(g, look, x, y) {
  const px = (dx, dy, w, hh, c) => { g.fillStyle = c; g.fillRect(x + dx, y + dy, w, hh); };
  px(-2, -47, 5, 49, '#0a0d1f');
  px(-1, -46, 3, 30, css(look.shaft));
  px(-1, -46, 1, 30, 'rgba(255,255,255,.35)');
  px(-1, -16, 3, 17, '#734332');
  px(-1, -16, 1, 17, '#a3683f');
  px(-2, -49, 5, 5, '#0a0d1f'); px(-1, -48, 3, 3, css(look.tip));
  px(2, -14, 7, 7, '#0a0d1f'); px(3, -13, 5, 5, '#8a93ad'); px(3, -13, 2, 2, '#f2f6ff');
}

function burst(g, x, y, k) {
  const colors = ['#ffd76a', '#ff5f7a', '#6fe3ff', '#b98cff'];
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2, r = (i % 2 ? 46 : 34) * ease(k);
    if (k > 0.75 && i % 3 === 0) continue;
    g.fillStyle = colors[i % 4];
    g.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r + k * k * 12), 2, 2);
  }
}

function paint(g, img, t, look) {
  g.drawImage(img.yard, 0, 0);
  const shake = t > T.gone + 0.2 && t < T.open ? Math.round(Math.sin(t * 60)) : 0;
  if (t >= T.drop - 0.3 && t < T.open) g.drawImage(img.present, SPOT + shake, GROUND - 22);
  if (t >= T.open) {
    const k = Math.min(1, (t - T.open) / 1.2);
    drawRod(g, look, SPOT + 14, Math.round(GROUND - 12 - 18 * ease(k)));
    g.drawImage(img.openBox, SPOT, GROUND - 28);
    if (k < 1) { g.drawImage(img.lid, Math.round(SPOT - 1 + 46 * k), Math.round(GROUND - 26 - Math.sin(k * Math.PI) * 44 + 18 * k)); burst(g, SPOT + 14, GROUND - 40, k); }
    else g.drawImage(img.lid, SPOT + 45, GROUND - 8);
  }
  // Santa: walks in, bends down, walks on
  const step = img[WALK[Math.floor(t * 8) % 4]];
  if (t < T.arrive) g.drawImage(step, Math.round(-26 + (SPOT - 4) * (t / T.arrive)), GROUND - 33);
  else if (t < T.drop) g.drawImage(img.bend, SPOT - 30, GROUND - 29);
  else if (t < T.gone) g.drawImage(step, Math.round(SPOT - 26 + (W + 30 - SPOT) * ((t - T.drop) / (T.gone - T.drop))), GROUND - 31);
  g.fillStyle = '#f2f6ff';
  for (const f of flakes) g.fillRect(Math.round((f.x + Math.sin(t + f.y) * 4 + W) % W), Math.round((f.y + t * f.v) % H), f.s, f.s);
}

// Plays the scene and shows the note. Resolves when the player closes it. `actions`: [{ label, run }]
export async function playSanta({ name, rod, lines = [], actions = [] }) {
  const canvas = h('canvas', { class: 'santa-canvas', width: W, height: H, 'aria-hidden': 'true' });
  const stage = h('div', { class: 'santa', role: 'dialog', 'aria-label': 'Your wish came true' }, canvas);
  bus.emit('menu', true);
  document.getElementById('ui').append(stage);
  const entries = await Promise.all(Object.entries(SOURCES).map(async ([k, src]) => [k, await load(src)]));
  const img = Object.fromEntries(entries);
  const g = canvas.getContext('2d');
  const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches || entries.some(([, i]) => !i);

  return new Promise((resolve) => {
    let start = performance.now();
    let noted = false, opened = false, raf = 0;
    const seconds = () => (performance.now() - start) / 1000;
    const close = () => { cancelAnimationFrame(raf); stage.remove(); bus.emit('menu', false); resolve(); };
    const note = () => {
      noted = true;
      const buttons = [...actions, { label: 'Close', run: null }].map((a, i) => h('button', { class: `px-btn ${i === 0 ? 'main' : ''}`, onclick: () => { a.run?.(); close(); } }, a.label));
      stage.append(h('div', { class: 'santa-note' }, h('p', { class: 'santa-to' }, `To ${name ? `"${name}"` : 'You'} - ${rod.name}`), ...lines.map((l) => h('p', {}, l)), h('div', { class: 'santa-actions' }, buttons)));
      buttons[0].focus();
    };
    const frame = () => {
      const t = seconds();
      if (img.yard) paint(g, img, t, rod.look);
      if (t >= T.open && !opened) { opened = true; audio.play('rare'); }
      if (t >= T.up && !noted) note();
      raf = requestAnimationFrame(frame);
    };
    const skip = () => { if (!noted && seconds() > 1 && seconds() < T.open) start = performance.now() - T.open * 1000; };
    stage.addEventListener('pointerdown', skip);
    if (calm) start -= T.up * 1000;
    frame();
  });
}
