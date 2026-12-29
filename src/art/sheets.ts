import fishUrl from './px/fish.png';
import fishAtlas from './px/fish.json';
import rodsUrl from './px/rods.png';
import rodsAtlas from './px/rods.json';

// The drawn fish (50x32) and rods (40x40), each kind on one sheet. Always shown a whole number of times as big.
export const FISH = { w: 50, h: 32 };
export const ROD = 40;
const sheets = {};
const load = (name, url) => (sheets[name] ??= new Promise((done, fail) => { const i = new Image(); i.onload = () => done(i); i.onerror = () => fail(new Error(`${name} art did not load`)); i.src = url; }));
export const loadSheets = () => Promise.all([load('fish', fishUrl), load('rods', rodsUrl)]);

function cut(image, frame) {
  const c = document.createElement('canvas');
  c.width = frame.w; c.height = frame.h;
  c.getContext('2d').drawImage(image, frame.x, frame.y, frame.w, frame.h, 0, 0, frame.w, frame.h);
  return c;
}
export const fishCanvas = async (id) => { const f = fishAtlas.frames[`fish_${id}`]; return f ? cut((await loadSheets())[0], f.frame) : null; };
export const rodCanvas = async (id) => { const f = rodsAtlas.frames[`rod_${id}`]; return f ? cut((await loadSheets())[1], f.frame) : null; };

// A rod picture for the menus.
export function rodPic(id, k = 2) {
  const f = (rodsAtlas.frames[`rod_${id}`] ?? rodsAtlas.frames.rod_rusty).frame, size = rodsAtlas.meta.size;
  const el = document.createElement('span');
  el.className = 'pxi rod-pic';
  el.setAttribute('aria-hidden', 'true');
  Object.assign(el.style, { width: `${ROD * k}px`, height: `${ROD * k}px`, backgroundImage: `url(${rodsUrl})`, backgroundSize: `${size.w * k}px ${size.h * k}px`, backgroundPosition: `${-f.x * k}px ${-f.y * k}px` });
  return el;
}

import itemsUrl from './px/items.png';
import itemsAtlas from './px/items.json';
import peopleUrl from './px/people.png';
import peopleAtlas from './px/people.json';

function pic(url, atlas, frame, k, cls) {
  const f = frame.frame, size = atlas.meta.size, el = document.createElement('span');
  el.className = `pxi ${cls}`;
  el.setAttribute('aria-hidden', 'true');
  Object.assign(el.style, { width: `${f.w * k}px`, height: `${f.h * k}px`, backgroundImage: `url(${url})`, backgroundSize: `${size.w * k}px ${size.h * k}px`, backgroundPosition: `${-f.x * k}px ${-f.y * k}px` });
  return el;
}
// baits, relics, materials, junk and treasure (16x16), and the people you meet (32x32)
export const itemPic = (id, k = 2) => (itemsAtlas.frames[`it_${id}`] ? pic(itemsUrl, itemsAtlas, itemsAtlas.frames[`it_${id}`], k, 'item-pic') : null);
export const personPic = (id, k = 2) => pic(peopleUrl, peopleAtlas, peopleAtlas.frames[`np_${id}`] ?? peopleAtlas.frames.np_barnaby, k, 'portrait');
import funUrl from './px/fun.png';
import funAtlas from './px/fun.json';
// the seagull, the buoys and the frenzy splash
export const funPic = (id, k = 3) => pic(funUrl, funAtlas, funAtlas.frames[`fn_${id}`], k, `fun-pic fn-${id}`);
import framesUrl from './px/frames.png';
import framesAtlas from './px/frames.json';
export const framePic = (id, k = 2) => pic(framesUrl, framesAtlas, framesAtlas.frames[`fr_${id}`], k, 'frame-pic');
