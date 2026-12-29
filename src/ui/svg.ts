import sheet from '../art/px/icons.png';
import atlas from '../art/px/icons.json';

// Pixel icons from one drawn sheet (art/icons.px.js). Each is 16x16 and shown one, two, three or four times as big, never in between.
const CELL = 16;
const ALIAS = { snowflake: 'snow', scroll: 'quests', globe: 'world', trophy: 'trophy' };
const W = atlas.meta.size.w, H = atlas.meta.size.h;

export function icon(name, size = 32) {
  const frame = (atlas.frames[`i_${ALIAS[name] ?? name}`] ?? atlas.frames.i_events).frame;
  const k = Math.max(1, Math.round(size / CELL));
  const el = document.createElement('span');
  el.className = 'pxi';
  el.setAttribute('aria-hidden', 'true');
  Object.assign(el.style, { width: `${CELL * k}px`, height: `${CELL * k}px`, backgroundImage: `url(${sheet})`, backgroundSize: `${W * k}px ${H * k}px`, backgroundPosition: `${-frame.x * k}px ${-frame.y * k}px` });
  return el;
}
