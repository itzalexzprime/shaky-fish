// Flat bust portraits for the fishermen and the player. Same cut-paper look as the scene:
// plain shapes, one offset shadow (CSS drop-shadow on the whole picture).
const NS = 'http://www.w3.org/2000/svg';

function build(size, draw) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 80 80');
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  svg.setAttribute('class', 'portrait');
  svg.setAttribute('aria-hidden', 'true');
  const add = (tag, attrs) => {
    const el = document.createElementNS(NS, tag);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    svg.append(el);
    return el;
  };
  draw(add);
  return svg;
}

const SKIN = '#f0c9a0';
const SKIN_D = '#d8a67c';
const INK = '#1b2b36';

// shared pieces
const face = (add, mood = 'smile') => {
  add('circle', { cx: 40, cy: 38, r: 15, fill: SKIN });
  add('circle', { cx: 25.5, cy: 40, r: 3.5, fill: SKIN_D });
  add('path', { d: 'M54 36l6 5-6 3z', fill: SKIN_D });
  if (mood === 'smile') add('path', { d: 'M38 49q6 4 12 0', stroke: INK, 'stroke-width': 2, fill: 'none', 'stroke-linecap': 'round' });
};
const body = (add, color, dark) => {
  add('path', { d: 'M10 80c1-17 13-24 30-24s29 7 30 24z', fill: color });
  add('path', { d: 'M40 56v24', stroke: dark, 'stroke-width': 2 });
};

export function npcPortrait(npc, size = 72) {
  return build(size, (add) => {
    add('circle', { cx: 40, cy: 40, r: 40, fill: '#e6dfd2' });
    if (npc.id === 'barnaby') {
      // flat cap, white moustache, round glasses, red scarf
      body(add, '#6b4a36', '#4a3326');
      add('path', { d: 'M24 62q16 10 32 0l-2 8q-14 8-28 0z', fill: '#c8553d' });
      face(add, 'none');
      add('path', { d: 'M30 46c4-3 8-2 10 0 2-2 6-3 10 0-2 5-6 6-10 4-4 2-8 1-10-4z', fill: '#f4efe6' });
      add('circle', { cx: 34, cy: 36, r: 5, fill: 'none', stroke: INK, 'stroke-width': 1.6 });
      add('circle', { cx: 47, cy: 36, r: 5, fill: 'none', stroke: INK, 'stroke-width': 1.6 });
      add('path', { d: 'M39 36h3', stroke: INK, 'stroke-width': 1.6 });
      add('path', { d: 'M22 30c0-9 8-14 20-14s18 5 17 14z', fill: '#6b6a60' });
      add('path', { d: 'M40 30h22q0 4-4 5H40z', fill: '#55554c' });
    } else if (npc.id === 'frosttrader') {
      // Santa: red coat, big fluffy beard, hat with a pompom
      body(add, '#c8303a', '#9c222c');
      face(add, 'none');
      [[26, 46, 7], [54, 46, 7], [31, 54, 9], [49, 54, 9], [40, 58, 11]].forEach(([cx, cy, r]) => add('circle', { cx, cy, r, fill: '#fdfaf4' }));
      add('ellipse', { cx: 34, cy: 46, rx: 8, ry: 4.5, fill: '#fdfaf4', stroke: '#e3ddd0', 'stroke-width': 1 });
      add('ellipse', { cx: 46, cy: 46, rx: 8, ry: 4.5, fill: '#fdfaf4', stroke: '#e3ddd0', 'stroke-width': 1 });
      add('path', { d: 'M36 51q4 3 8 0', stroke: '#b5402f', 'stroke-width': 2.2, fill: 'none', 'stroke-linecap': 'round' });
      [34, 46].forEach((cx) => { add('circle', { cx, cy: 37, r: 2.2, fill: INK }); add('ellipse', { cx, cy: 32.5, rx: 4.5, ry: 1.6, fill: '#fdfaf4' }); });
      add('circle', { cx: 40, cy: 42, r: 3.6, fill: '#e58a78' });
      add('path', { d: 'M24 28C27 12 40 6 52 12c8 4 11 11 12 18l-8-7v5z', fill: '#c8303a' });
      add('rect', { x: 22, y: 24, width: 36, height: 8, rx: 4, fill: '#fdfaf4' });
      add('circle', { cx: 64, cy: 31, r: 5.5, fill: '#fdfaf4' });
    } else if (npc.id === 'nulltrader') {
      // the NULL Trader: a hood with nothing in it but two lit eyes, a pixel out of line
      body(add, '#2a2150', '#15102a');
      add('path', { d: 'M18 64C18 26 30 10 40 10s22 16 22 54z', fill: '#15102a' });
      add('ellipse', { cx: 40, cy: 38, rx: 14, ry: 17, fill: '#07060e' });
      add('rect', { x: 29, y: 35, width: 8, height: 4, fill: '#f040c8', opacity: 0.6 });
      add('rect', { x: 30, y: 34, width: 8, height: 4, fill: '#3af0e8' });
      add('rect', { x: 43, y: 34, width: 8, height: 4, fill: '#3af0e8' });
    } else if (npc.id === 'greta') {
      // beanie with pom, goggles on the forehead, yellow scarf
      body(add, '#dfe9f0', '#b3c6d4');
      add('path', { d: 'M22 60q18 12 36 0v8q-18 10-36 0z', fill: '#f2b84b' });
      face(add);
      add('path', { d: 'M24 30c0-12 7-17 16-17s16 5 16 17z', fill: '#c8553d' });
      add('rect', { x: 23, y: 27, width: 34, height: 7, rx: 3, fill: '#c8553d' });
      [30, 40, 50].forEach((x) => add('rect', { x: x - 1.5, y: 27, width: 3, height: 7, fill: '#ede9e0' }));
      add('circle', { cx: 38, cy: 11, r: 5, fill: '#ede9e0' });
      add('rect', { x: 28, y: 32, width: 24, height: 6, rx: 3, fill: INK });
      add('circle', { cx: 34, cy: 35, r: 2.4, fill: '#9fe4ff' });
      add('circle', { cx: 46, cy: 35, r: 2.4, fill: '#9fe4ff' });
      add('circle', { cx: 35, cy: 40, r: 2, fill: INK });
      add('circle', { cx: 46, cy: 40, r: 2, fill: INK });
    } else {
      // wide soft hat with moss, cat-eye glasses, lantern
      body(add, '#5f7a3a', '#455a2a');
      face(add);
      add('ellipse', { cx: 40, cy: 28, rx: 27, ry: 6, fill: '#3d3226' });
      add('path', { d: 'M26 28c0-12 6-18 14-18s14 6 14 18z', fill: '#4a3e2c' });
      add('rect', { x: 26, y: 22, width: 28, height: 4, fill: '#9bb86b' });
      add('path', { d: 'M28 40l6-4h6l-1 6h-9zM44 36h6l6 4-3 3h-8z', fill: 'none', stroke: INK, 'stroke-width': 1.6 });
      add('circle', { cx: 31, cy: 38, r: 2, fill: INK });
      add('circle', { cx: 47, cy: 38, r: 2, fill: INK });
      add('rect', { x: 60, y: 54, width: 10, height: 13, rx: 2, fill: '#f2b84b' });
      add('path', { d: 'M62 54q3-6 6 0', stroke: INK, 'stroke-width': 1.6, fill: 'none' });
    }
  });
}

// The player: bucket hat, sunglasses, rust scarf, teal vest. Matches the angler on the pier.
export function playerPortrait(size = 64) {
  return build(size, (add) => {
    add('circle', { cx: 40, cy: 40, r: 40, fill: '#e6dfd2' });
    body(add, '#3f7f8c', '#2e6577');
    add('path', { d: 'M10 80c1-17 13-24 30-24s29 7 30 24H58c0-10-8-16-18-16s-18 6-18 16z', fill: '#f4efe6' });
    add('rect', { x: 24, y: 56, width: 32, height: 9, rx: 4, fill: '#c8553d' });
    face(add, 'none');
    add('rect', { x: 36, y: 33, width: 20, height: 8, rx: 3, fill: INK });
    add('path', { d: 'M36 36l-12 2', stroke: INK, 'stroke-width': 2 });
    add('path', { d: 'M40 35l3 0-2 4-3 0z', fill: '#fff', opacity: 0.75 });
    add('path', { d: 'M40 48q5 3 10 0', stroke: INK, 'stroke-width': 2, fill: 'none', 'stroke-linecap': 'round' });
    add('rect', { x: 27, y: 12, width: 26, height: 17, rx: 5, fill: '#c9b27a' });
    add('ellipse', { cx: 41, cy: 29, rx: 22, ry: 5, fill: '#c9b27a' });
    add('rect', { x: 27, y: 24, width: 26, height: 4, fill: '#c8553d' });
  });
}
