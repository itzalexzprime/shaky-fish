import { Raster, art } from './raster.ts';
import { paintPlace, HORIZON } from './places.ts';
import { palette } from './lakeArt.ts';
import { mix } from './theme.ts';
import { quality } from '../systems/power.ts';
import { locationById } from '../data/locations.ts';
import * as christmas from '../systems/christmas.ts';

import type Phaser from 'phaser';
import type { Palette } from './lakeArt.ts';
import type { PlaceEnv } from './places.ts';
import type { Conditions, RodLook } from '../../shared/types.ts';

export type LakeEnv = Conditions & { location: string; zone: 'near' | 'far'; boat: string | null };
export interface Bobber { x: number; y: number; dip: number; landed: boolean; ripple: number }
export interface Shadow { x: number; y: number; v: number }
export interface Fly { x: number; y: number; p: number; s: number }
export interface Pose { lean: number; mood?: string; jump?: number; slump?: boolean }
export interface Actors extends Pose {
  tip: { x: number; y: number }; bobber: Bobber; rod: { look: RodLook }; skin?: RodLook | null; character: string;
  shadows: Shadow[]; flies: Fly[]; sag: number; showLine: boolean; glow: number; intensity?: number;
}

// The lake in real pixels: 320x180, shown three times as big. Two layers: the scenery (painted again only when the place, season,
// weather or light changes) and everything that moves. Positions from the game (960x540) are divided by three.
export const PW = 320, PH = 180, Q = 3;
const PIER_Y = 102, PIER_END = 152;
const HAND = { x: 23, y: 27 }; // where a character holds the rod, inside its picture
const CHAR_X = 110;
const LEGS = 31; // the row where the legs start
const DEEP = new Set(['abyss', 'depths']);
const rnd = (i: number, k = 1) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
const wrap = (v: number, n: number) => ((v % n) + n) % n;

export class PixelScene {
  declare scene: Phaser.Scene;
  declare back: ReturnType<PixelScene['layer']>;
  declare live: ReturnType<PixelScene['layer']>;
  declare key: string;
  declare flash: number;
  declare bolt: [number, number, number, number][] | null;
  declare nextBolt: number;
  declare flakes: { x: number; y: number; v: number; s: number }[];
  declare drops: { x: number; y: number; v: number }[];
  declare hand: { x: number; y: number } | undefined;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.back = this.layer('px-back', 0);
    this.live = this.layer('px-live', 1);
    this.key = '';
    this.flash = 0; this.bolt = null; this.nextBolt = 3;
    const q = quality();
    this.flakes = Array.from({ length: Math.round(170 * q) }, (_, i) => ({ x: rnd(i) * PW, y: rnd(i, 2) * PH, v: 9 + rnd(i, 3) * 16, s: i % 7 === 0 ? 2 : 1 }));
    this.drops = Array.from({ length: Math.round(110 * q) }, (_, i) => ({ x: rnd(i, 4) * PW, y: rnd(i, 5) * PH, v: 170 + rnd(i, 6) * 80 }));
  }

  layer(name: string, depth: number) {
    const { textures } = this.scene;
    if (textures.exists(name)) textures.remove(name);
    const tex = textures.createCanvas(name, PW, PH)!;
    tex.setFilter(1); // nearest neighbour: hard pixel edges
    this.scene.add.image(0, 0, name).setOrigin(0, 0).setScale(Q).setDepth(depth);
    return { tex, r: new Raster(tex.getContext(), PW, PH) };
  }

  // ---------------- scenery ----------------
  paintBack(env: LakeEnv) {
    const n = Math.round((env.nightness ?? 0) * 8) / 8;
    const xmas = christmas.isActive();
    const key = [env.location, env.season, env.weather, n, env.zone, env.event?.id, xmas].join('|');
    if (key === this.key) return;
    this.key = key;
    const r = this.back.r, c = palette(env.location, env.season, n);
    const snowy = env.season === 'winter' || env.weather === 'snow';
    const deep = DEEP.has(env.location), loc = env.location;
    const gloom = ({ storm: 0.5, rain: 0.32, fog: 0.25, snow: 0.12 } as Record<string, number>)[env.weather] ?? 0;
    const grey = mix(0x8e99a6, 0x1a2234, n);
    const sky = (k: number) => mix(k, grey, deep || loc === 'null' ? 0 : gloom);
    const glow = loc === 'null' || deep ? mix(c.sky, 0x353b7c, 0.35) : mix(mix(c.sky, 0xffd9b0, 0.35), 0x5a4a8c, n);
    r.grad(0, HORIZON + 2, [sky(mix(c.sky, 0x0a0d1f, 0.12 + n * 0.3)), sky(mix(c.sky, 0x0a0d1f, 0.05 + n * 0.12)), sky(c.sky), sky(mix(c.sky, glow, 0.35)), sky(mix(c.sky, glow, 0.7))]);
    if (env.event?.id === 'bloodmoon' && n > 0.05) r.rect(0, 0, PW, HORIZON + 2, 0x8a0a1a, 0.34 * n);
    if (!deep && loc !== 'null' && loc !== 'underworld') this.paintSunAndMoon(r, env, n);
    if (env.weather === 'rainbow') [0xe9604a, 0xf29a4a, 0xf2d24a, 0x6ac06a, 0x4aa8e0, 0x9a60c8].forEach((k, i) => { for (let a = 0; a <= 180; a++) { const t = (a / 180) * Math.PI; r.rect(180 - Math.cos(t) * (108 - i * 3), 100 - Math.sin(t) * (92 - i * 3), 3, 3, k, 0.75); } });
    const e = { season: env.season, n, snowy, xmas };
    this.paintWater(r, c, env, n);
    if (env.zone === 'far') { // out on the water the shore is a strip far away
      paintPlaceFar(r, loc, c, e);
    } else {
      paintPlace(r, loc, c, e);
      if (deep) r.img(art.sub, -4, PIER_Y - 14); else this.paintPier(r, c, snowy || loc === 'frost' || loc === 'spikes', loc, n);
    }
    this.back.tex.refresh();
  }

  paintSunAndMoon(r: Raster, env: LakeEnv, n: number) {
    const cover = env.weather === 'clear' || env.weather === 'rainbow' ? 1 : env.weather === 'snow' ? 0.5 : 0.2;
    if (n < 0.6 && cover * (1 - n) > 0.1 && env.location !== 'helios') { r.circ(112, 30, 13, 0xffe08a, 0.25 * cover); r.circ(112, 30, 10, 0xffc34d, cover * (1 - n)); r.circ(111, 29, 8, 0xffe08a, cover * (1 - n)); }
    if (n > 0.4) {
      const red = env.event?.id === 'bloodmoon', a = Math.max(0.35, cover) * n;
      r.circ(170, 28, 11, red ? 0x8f2740 : 0xb9c8e8, a); r.circ(169, 27, 10, red ? 0xdd4650 : 0xf2f6ff, a);
      r.circ(173, 31, 2, red ? 0x8f2740 : 0xb9c8e8, a); r.circ(165, 24, 1, red ? 0x8f2740 : 0xb9c8e8, a); r.circ(167, 33, 1, red ? 0x8f2740 : 0xb9c8e8, a);
    }
  }

  paintWater(r: Raster, c: Palette, env: LakeEnv, n: number) {
    const hot = env.location === 'forge';
    r.grad(HORIZON, PH, [mix(c.lake1, 0xffffff, hot ? 0.1 : 0.12), c.lake1, mix(c.lake1, c.lake2, 0.5), c.lake2, mix(c.lake2, c.lake3, 0.6), c.lake3, mix(c.lake3, 0x0a0d1f, 0.25)]);
    r.rect(0, HORIZON, PW, 1, mix(c.lake1, hot ? 0xffd76a : 0xffffff, 0.45));
    for (let i = 0; i < 70; i++) { const y = HORIZON + 5 + rnd(i) * 88, deep = (y - HORIZON) / 96; r.rect(rnd(i, 2) * PW, y, 3 + rnd(i, 3) * 4 + deep * 9, 1, mix(deep > 0.55 ? c.lake2 : c.lake1, 0xffffff, 0.1), 0.8); }
    if (n > 0.4 && (env.weather === 'clear' || env.weather === 'snow') && !DEEP.has(env.location) && env.location !== 'null' && env.location !== 'underworld') for (let y = HORIZON + 3; y < 146; y += 2) { const w = Math.max(2, 9 - (y - HORIZON) * 0.12); r.rect(170 - w + ((y * 5) % 7) - 3, y, w * 2 - ((y * 3) % 5), 1, y < 106 ? 0xe8f0d0 : 0x74b8cc, 0.8 * n); }
  }

  paintPier(r: Raster, c: Palette, snowy: boolean, loc: string, n: number) {
    const wood = c.pier, low = c.pierDark, top = mix(wood, 0xffffff, 0.28);
    for (const x of [100, 122, 144]) { r.rect(x, PIER_Y + 7, 4, 20, mix(low, 0x0a0d1f, 0.2)); r.rect(x, PIER_Y + 7, 1, 20, wood); r.rect(x - 3, PIER_Y + 26, 10, 1, mix(c.lake1, 0xffffff, 0.4)); r.rect(x - 1, PIER_Y + 28, 6, 1, mix(c.lake1, 0xffffff, 0.2)); }
    r.rect(58, PIER_Y, PIER_END - 58, 7, wood); r.rect(58, PIER_Y, PIER_END - 58, 1, top); r.rect(58, PIER_Y + 6, PIER_END - 58, 3, low);
    for (let x = 65; x < PIER_END; x += 9) { r.rect(x, PIER_Y + 1, 1, 6, low); r.px(x + 2, PIER_Y + 4, low); r.px(x + 6, PIER_Y + 2, top); }
    if (snowy) { for (let x = 58; x < PIER_END; x += 5) r.rect(x, PIER_Y - 1 - (x % 3 ? 0 : 1), 5, 2, 0xf2f6ff); }
    if (loc !== 'null') { // a lamp at the end
      r.rect(PIER_END - 6, PIER_Y - 9, 3, 9, 0x48292b); r.rect(PIER_END - 6, PIER_Y - 9, 1, 9, 0x734332);
      if (n > 0.25) { r.circ(PIER_END - 5, PIER_Y - 13, 12, 0xffb84a, 0.13 * n); r.circ(PIER_END - 5, PIER_Y - 13, 8, 0xffb84a, 0.2 * n); }
      r.img(art.lantern, PIER_END - 8, PIER_Y - 18);
    }
    r.img(art.box, 82, PIER_Y - 13);
  }

  // ---------------- what moves ----------------
  // actors: { state, swing, lean, tip, bobber, rod, skin, character, boat, shadows, flies, glow, trail }
  draw(time: number, dt: number, env: LakeEnv, a: Actors) {
    this.paintBack(env);
    const r = this.live.r, t = time / 1000, n = env.nightness ?? 0, loc = env.location;
    r.clear();
    const c = palette(loc, env.season, n);
    const sky = !DEEP.has(loc) && loc !== 'null';
    if (n > 0.2 && sky) for (let i = 0; i < 46; i++) { const x = (i * 73 + i * i * 7) % PW, y = (i * 37 + i * i * 3) % 58; if (Math.sin(t * 1.5 + i * 2.1) > -0.6) r.px(x, y, i % 5 ? 0xb9c8e8 : 0xffffff, n * (env.weather === 'clear' ? 1 : 0.35)); if (i % 15 === 0 && n > 0.6) { const k = Math.sin(t * 2 + i) > 0.3 ? 1 : 0; if (k) { r.px(x - 1, y, 0x7f93c4); r.px(x + 1, y, 0x7f93c4); r.px(x, y - 1, 0x7f93c4); r.px(x, y + 1, 0x7f93c4); } } }
    if (loc === 'spikes' && n > 0.2) for (let i = 0; i < PW; i += 2) { const y = 16 + Math.sin(i / 34 + t * 0.4) * 7 + Math.sin(i / 13 - t * 0.3) * 3; r.rect(i, y, 2, 12, 0x6ff0c0, 0.22 * n); r.rect(i, y + 6, 2, 10, 0xb98cff, 0.14 * n); }
    if (env.event?.id === 'meteor' && n > 0.05) for (let i = 0; i < 6; i++) { const p = (t / 2.2 + i * 0.37) % 1, x = 30 + ((i * 54) % 260) - p * 50, y = 5 + p * 60; r.line(x, y, x + 14, y - 9, 0xffe08a, 1, (1 - p) * n); r.rect(x, y, 2, 2, 0xffffff, (1 - p) * n); }
    if (sky && loc !== 'underworld') this.clouds(r, t, env, c, n);
    this.water(r, t, c, loc);
    for (const s of a.shadows) { const d = Math.sign(s.v), x = s.x / Q, y = s.y / Q; r.ellipse(x, y, 8, 3, 0x0a0d1f, 0.28); r.poly([x - d * 6, y, x - d * 12, y - 3, x - d * 12, y + 3], 0x0a0d1f, 0.28); }
    if (loc === 'frost' || loc === 'spikes') for (let i = 0; i < 4; i++) { const x = wrap(i * 97 + t * 4, PW + 40) - 20, y = 112 + i * 15; if (x > PIER_END + 14 || y > 134) { r.poly([x - 13, y, x - 6, y - 3, x + 10, y - 2, x + 15, y + 1, x + 6, y + 3, x - 8, y + 3], 0xf2f6ff); r.rect(x - 8, y + 3, 15, 2, 0x7fb0d0); } }
    if (loc === 'murk') [[200, 126], [228, 136], [256, 124], [280, 142], [186, 146], [304, 130]].forEach(([x, y], i) => { const b = Math.round(Math.sin(t * 1.2 + i) * 0.7); r.ellipse(x, y + b, 7, 2, 0x4c9160); r.rect(x - 4, y + b - 1, 6, 1, 0x8ccf63); if (i % 2 === 0) { r.rect(x - 3, y + b - 4, 4, 2, 0xff9ab0); r.px(x - 2, y + b - 5, 0xffe08a); } });
    if (loc === 'forge') for (let i = 0; i < 16; i++) { const p = (t * 0.4 + rnd(i)) % 1; r.px(150 + rnd(i, 2) * 170 + Math.sin(t + i) * 3, 170 - p * 120, i % 2 ? 0xffd76a : 0xff7a3d, 1 - p); }
    this.people(r, t, env, a);
    this.lineAndBobber(r, t, a);
    if (locationById(loc).dark) this.darkness(r, t, a);
    this.weather(r, t, dt, env, a.intensity ?? 1);
    if (n > 0.15 && !['rain', 'storm', 'snow'].includes(env.weather) && !DEEP.has(loc) && env.season !== 'winter') for (const f of a.flies) { const x = f.x / Q + Math.sin((t / 1.4) * f.s + f.p) * 11, y = f.y / Q + Math.cos((t / 1.1) * f.s + f.p * 2) * 6; if (Math.sin(t / 0.52 + f.p * 3) > -0.2) { r.rect(x - 1, y - 1, 3, 3, 0xffe08a, 0.25 * n); r.px(x, y, 0xfff6c8, n); } }
    this.live.tex.refresh();
  }

  clouds(r: Raster, t: number, env: LakeEnv, c: Palette, n: number) {
    const bad = ({ storm: 0.75, rain: 0.55, fog: 0.4 } as Record<string, number>)[env.weather] ?? 0;
    const col = mix(mix(c.cloud, 0x59647a, bad), 0x0a0d1f, n * 0.1), low = mix(col, 0x0a0d1f, 0.18);
    const count = env.weather === 'clear' || env.weather === 'rainbow' ? 3 : 7;
    for (let i = 0; i < count; i++) {
      const s = 0.7 + rnd(i, 9) * 0.6, x = wrap(i * 0.37 * 420 + t * (env.weather === 'storm' ? 9 : 3), 420) - 50, y = 12 + ((i * 17) % 34);
      const w = 22 * s, a = n > 0.5 ? 0.75 : 1;
      r.rect(x - w, y, w * 2, 5, low, a); r.rect(x - w + 2, y - 3, w * 2 - 5, 5, col, a); r.ellipse(x - w * 0.35, y - 3, w * 0.45, 5 * s, col, a); r.ellipse(x + w * 0.3, y - 4, w * 0.4, 7 * s, col, a); r.rect(x + w * 0.15, y - 4 - 6 * s, w * 0.25, 1, mix(col, 0xffffff, 0.5), a);
    }
  }

  water(r: Raster, t: number, c: Palette, loc: string) {
    const shine = loc === 'forge' ? 0xffd76a : loc === 'null' ? 0x3af0e8 : mix(c.lake1, 0xffffff, 0.5);
    for (let i = 0; i < 26; i++) {
      const y = HORIZON + 4 + ((i * 37) % 88), far = (y - HORIZON) / 90, life = Math.sin(t * 0.9 + i * 1.7);
      if (life < 0.1) continue;
      const x = wrap(i * 61 + t * (2 + far * 5), PW + 30) - 15;
      if (x < 60 + (y < 122 ? 45 : 0)) continue; // not over the shore
      r.rect(x, y, Math.round((3 + far * 10) * life), 1, shine, 0.35 + life * 0.3);
    }
  }

  people(r: Raster, t: number, env: LakeEnv, a: Actors) {
    const img = art[`c_${a.character}`] ?? art.c_base;
    if (!img) return;
    const boat = env.zone === 'far', bob = boat ? Math.round(Math.sin(t * 1.5) * 1.2) : 0;
    const x = CHAR_X + (boat ? -4 : 0), y = PIER_Y - 40 + (boat ? 4 + bob : 0) - Math.round(a.jump ?? 0);
    const lean = Math.round(a.lean * 2.4), breath = Math.sin(t * 2.1) > 0.35 ? 1 : 0;
    if (boat) { const b = art[env.boat === 'runner' ? 'runner' : 'rowboat']; if (env.boat === 'runner') r.img(b, 70, PIER_Y - 14 + bob); }
    if (!boat) { r.ellipse(x + 14, PIER_Y + 1, 11, 1.5, 0x0a0d1f, 0.35); r.part(img, LEGS, img.height, x, y + LEGS); }
    r.part(img, 0, LEGS + 1, x + lean, y + breath + (a.slump ? 1 : 0));
    if ((img === art.c_base) && t % 4.3 < 0.12) { const ex = x + lean, ey = y + breath; r.rect(ex + 12, ey + 15, 3, 3, 0xf4c7a0); r.rect(ex + 16, ey + 15, 3, 3, 0xf4c7a0); r.rect(ex + 12, ey + 17, 3, 1, 0x0a0d1f); r.rect(ex + 16, ey + 17, 3, 1, 0x0a0d1f); }
    if (boat && env.boat !== 'runner') r.img(art.rowboat, 88, PIER_Y - 4 + bob);
    if (boat) { const wave = Math.sin(t * 2) * 3; r.rect(82 - wave, PIER_Y + 14, 78 + wave * 2, 1, 0xffffff, 0.5); r.rect(92 + wave, PIER_Y + 17, 58 - wave * 2, 1, 0xffffff, 0.3); }
    this.hand = { x: x + HAND.x + lean, y: y + HAND.y + breath };
  }

  lineAndBobber(r: Raster, t: number, a: Actors) {
    const h = this.hand; if (!h) return;
    const tip = { x: a.tip.x / Q, y: a.tip.y / Q }, shaft = a.skin?.shaft ?? a.rod.look.shaft, end = a.skin?.tip ?? a.rod.look.tip;
    const b = a.bobber, bx = b.x / Q, by = b.y / Q;
    if (a.showLine) {
      const mx = (tip.x + bx) / 2, my = (tip.y + by) / 2 + a.sag / Q; let px = tip.x, py = tip.y;
      for (let i = 1; i <= 14; i++) { const k = i / 14, x = (1 - k) ** 2 * tip.x + 2 * (1 - k) * k * mx + k * k * bx, y = (1 - k) ** 2 * tip.y + 2 * (1 - k) * k * my + k * k * by; r.line(px, py, x, y, 0xb9c8e8); px = x; py = y; }
    }
    const back = { x: h.x - (tip.x - h.x) * 0.16, y: h.y - (tip.y - h.y) * 0.16 }, mid = { x: h.x + (tip.x - h.x) * 0.3, y: h.y + (tip.y - h.y) * 0.3 };
    r.line(back.x, back.y, tip.x, tip.y, 0x0a0d1f, 3); r.line(back.x, back.y, mid.x, mid.y, 0x734332, 2); r.line(mid.x, mid.y, tip.x, tip.y, shaft); r.rect(tip.x - 1, tip.y - 1, 3, 3, 0x0a0d1f); r.px(tip.x, tip.y, end); r.px(tip.x, tip.y - 1, end);
    r.rect(h.x - 1, h.y + 2, 4, 4, 0x0a0d1f); r.rect(h.x, h.y + 3, 2, 2, 0x8a93ad); // the reel
    r.rect(h.x - 1, h.y - 1, 3, 3, 0xf4c7a0); r.px(h.x + 1, h.y + 1, 0xc98a68);
    if (b.landed) {
      const k = (t % 2) / 2, w = 5 + k * 13; for (const [d, alpha] of [[0, 0.7 - k * 0.7], [4, 0.4 - k * 0.4]]) if (alpha > 0.05) { r.rect(bx - w - d, by + 2, w * 0.7, 1, 0xffffff, alpha); r.rect(bx + w * 0.3 + d, by + 2, w * 0.7, 1, 0xffffff, alpha); }
      if (b.ripple > 0) r.rect(bx - 16 * (1.2 - b.ripple), by + 4, 32 * (1.2 - b.ripple), 1, 0xffffff, b.ripple);
    }
    r.img(art.bobber, bx - 2, by - 3);
  }

  darkness(r: Raster, t: number, a: Actors) { // the deep places: only the lamp by the bobber lights the water
    const pulse = 1 + Math.sin(t * 2) * 0.04, x = a.bobber.x / Q, y = a.bobber.y / Q;
    for (const [rad, alpha] of [[34, 0.3], [56, 0.32]]) {
      const R = rad * a.glow * pulse;
      for (let row = 0; row < PH; row++) { const d = row - y, half = Math.abs(d) < R ? Math.sqrt(R * R - d * d) : 0; r.rect(0, row, Math.max(0, x - half), 1, 0x010610, alpha); r.rect(x + half, row, PW, 1, 0x010610, alpha); if (!half) continue; }
    }
  }

  weather(r: Raster, t: number, dt: number, env: LakeEnv, intensity: number) {
    const w = env.weather, falling = locationById(env.location).snowflakes ? 1 : w === 'snow' ? 0.7 : 0;
    if (falling) this.flakes.slice(0, Math.round(this.flakes.length * falling)).forEach((f, i) => r.rect(wrap(f.x + Math.sin(t * 0.9 + i) * 5 + t * 3, PW), wrap(f.y + t * f.v, PH), f.s, f.s, i % 4 ? 0xf2f6ff : 0xb9c8e8));
    if (w === 'rain' || w === 'storm') {
      r.rect(0, 0, PW, PH, 0x0a0d1f, w === 'storm' ? 0.22 : 0.1);
      this.drops.forEach((d, i) => { if (w === 'rain' && i % 3 === 0) return; const y = wrap(d.y + t * d.v, PH), x = wrap(d.x - t * d.v * 0.25, PW); r.px(x, y, 0x9fc4e8, 0.8); r.px(x, y + 1, 0x9fc4e8, 0.8); r.px(x - 1, y + 2, 0x9fc4e8, 0.8); r.px(x - 1, y + 3, 0x9fc4e8, 0.5); });
      for (let i = 0; i < 14; i++) if ((t * 3 + rnd(i)) % 1 < 0.35) r.rect(150 + ((i * 47 + Math.floor(t * 3 + rnd(i)) * 31) % 170), HORIZON + 8 + ((i * 29) % 80), 3, 1, 0xcfe4f8, 0.6);
    }
    if (w === 'fog' || env.location === 'murk') { const k = w === 'fog' ? 1 : 0.45; for (let i = 0; i < 9; i++) { const y = 46 + i * 13 + Math.sin(t * 0.3 + i) * 3, x = Math.sin(t * 0.12 + i * 1.9) * 40; r.rect(x - 40 + (i % 3) * 30, y, 260 + (i % 4) * 30, 5, 0xdfe6ea, 0.13 * k); r.rect(x - 10 + (i % 2) * 50, y + 2, 180, 7, 0xdfe6ea, 0.1 * k); } }
    if (w === 'storm') {
      this.nextBolt -= dt;
      if (this.nextBolt <= 0) { this.nextBolt = 4 + Math.random() * 6; this.flash = 1; let x = 130 + Math.random() * 170, y = 0; this.bolt = []; while (y < HORIZON - 4) { const nx = x + (Math.random() - 0.5) * 22, ny = y + 7 + Math.random() * 8; this.bolt.push([x, y, nx, ny]); x = nx; y = ny; } }
      if (this.flash > 0) { this.flash -= dt * 3; if (intensity > 0) r.rect(0, 0, PW, PH, 0xeaf2ff, Math.max(0, this.flash) * 0.3 * intensity); if (this.flash > 0.4) for (const s of this.bolt!) { r.line(...s, 0xffe08a, 3, 0.7); r.line(...s, 0xffffff); } }
    }
    if (!falling && w !== 'rain' && w !== 'storm' && ((env.season === 'autumn' && env.location !== 'frost') || (env.season === 'spring' && env.location === 'shore'))) for (let i = 0; i < 16; i++) { const y = wrap(rnd(i) * PH + t * (6 + rnd(i, 2) * 8), PH), x = wrap(rnd(i, 3) * PW + t * 9 + Math.sin(t + i) * 8, PW); r.rect(x, y, 2, Math.sin(t * 4 + i) > 0 ? 2 : 1, (env.season === 'autumn' ? [0xd9702e, 0xdd4650, 0xffab3d] : [0xff9ab0, 0xffd0dc, 0xffffff])[i % 3]); }
  }
}

// Seen from the boat: the same place, moved back to the horizon.
function paintPlaceFar(r: Raster, loc: string, c: Palette, e: PlaceEnv) {
  const canvas = document.createElement('canvas'); canvas.width = PW; canvas.height = PH;
  paintPlace(new Raster(canvas.getContext('2d')!, PW, PH), loc, c, e);
  r.ctx.drawImage(canvas, 104, 0, 216, HORIZON + 1, 0, 0, 216, HORIZON + 1); // the far shore without the bank on the left
  r.ctx.drawImage(canvas, 104, 0, 104, HORIZON + 1, 216, 0, 104, HORIZON + 1);
}
