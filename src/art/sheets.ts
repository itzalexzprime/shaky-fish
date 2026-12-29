import fishUrl from './px/fish.png';
import fishAtlas from './px/fish.json';
import rodsUrl from './px/rods.png';
import rodsAtlas from './px/rods.json';
import type { Dict } from '../../shared/types.ts';

interface Frame { x: number; y: number; w: number; h: number }
interface Entry { frame: Frame }
interface Atlas { meta: { size: { w: number; h: number } } }

// The drawn fish (50x32) and rods (40x40), each kind on one sheet. Always shown a whole number of times as big.
export const FISH = { w: 50, h: 32 };
export const ROD = 40;
const sheets: Dict<Promise<HTMLImageElement>> = {};
const load = (name: string, url: string) => (sheets[name] ??= new Promise<HTMLImageElement>((done, fail) => { const i = new Image(); i.onload = () => done(i); i.onerror = () => fail(new Error(`${name} art did not load`)); i.src = url; }));
export const loadSheets = () => Promise.all([load('fish', fishUrl), load('rods', rodsUrl)]);

function cut(image: CanvasImageSource, frame: Frame) {
  const c = document.createElement('canvas');
  c.width = frame.w; c.height = frame.h;
  c.getContext('2d')!.drawImage(image, frame.x, frame.y, frame.w, frame.h, 0, 0, frame.w, frame.h);
  return c;
}
export const fishCanvas = async (id: string) => { const f = (fishAtlas.frames as Dict<Entry>)[`fish_${id}`]; return f ? cut((await loadSheets())[0], f.frame) : null; };
export const rodCanvas = async (id: string) => { const f = (rodsAtlas.frames as Dict<Entry>)[`rod_${id}`]; return f ? cut((await loadSheets())[1], f.frame) : null; };

// A rod picture for the menus.
export function rodPic(id: string, k = 2) {
  const f = ((rodsAtlas.frames as Dict<Entry>)[`rod_${id}`] ?? rodsAtlas.frames.rod_rusty).frame, size = rodsAtlas.meta.size;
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

function pic(url: string, atlas: Atlas, frame: Entry, k: number, cls: string) {
  const f = frame.frame, size = atlas.meta.size, el = document.createElement('span');
  el.className = `pxi ${cls}`;
  el.setAttribute('aria-hidden', 'true');
  Object.assign(el.style, { width: `${f.w * k}px`, height: `${f.h * k}px`, backgroundImage: `url(${url})`, backgroundSize: `${size.w * k}px ${size.h * k}px`, backgroundPosition: `${-f.x * k}px ${-f.y * k}px` });
  return el;
}
// baits, relics, materials, junk and treasure (16x16), and the people you meet (32x32)
export const itemPic = (id: string, k = 2) => ((itemsAtlas.frames as Dict<Entry>)[`it_${id}`] ? pic(itemsUrl, itemsAtlas, (itemsAtlas.frames as Dict<Entry>)[`it_${id}`], k, 'item-pic') : null);
export const personPic = (id: string, k = 2) => pic(peopleUrl, peopleAtlas, (peopleAtlas.frames as Dict<Entry>)[`np_${id}`] ?? peopleAtlas.frames.np_barnaby, k, 'portrait');
import funUrl from './px/fun.png';
import funAtlas from './px/fun.json';
// the seagull, the buoys and the frenzy splash
export const funPic = (id: string, k = 3) => pic(funUrl, funAtlas, (funAtlas.frames as Dict<Entry>)[`fn_${id}`], k, `fun-pic fn-${id}`);
import framesUrl from './px/frames.png';
import framesAtlas from './px/frames.json';
export const framePic = (id: string, k = 2) => pic(framesUrl, framesAtlas, (framesAtlas.frames as Dict<Entry>)[`fr_${id}`], k, 'frame-pic');
