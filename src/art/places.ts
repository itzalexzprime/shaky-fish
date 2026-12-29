import { mix } from './theme.ts';
import { art } from './raster.ts';
import type { Raster } from './raster.ts';
import type { Palette } from './lakeArt.ts';

export interface PlaceEnv { season: string; n: number; snowy: boolean; xmas: boolean }
type Painter = (r: Raster, c: Palette, e: PlaceEnv) => void;

// The scenery of each place, painted once in 320x180 pixels and kept until the season, the weather or the light changes.
// Every painter gets: r (Raster), c (the colours of the place for this season and hour), e { season, n (0 day .. 1 night), snowy, xmas }.
export const HORIZON = 84;
const dark = (c: number, k = 0.3) => mix(c, 0x0a0d1f, k);
const lite = (c: number, k = 0.25) => mix(c, 0xffffff, k);
const rnd = (i: number, k = 1) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };

// a mountain with a lit side, a dark side and, if asked, a jagged snow cap
function peak(r: Raster, x: number, top: number, half: number, base: number, col: number, snow?: number | null) {
  r.poly([x - half, base, x, top, x + half, base], col);
  r.poly([x, top, x + half, base, x + half * 0.25, base, x + half * 0.08, top + (base - top) * 0.45], dark(col, 0.22));
  if (!snow) return;
  const s = (base - top) * 0.36, w = half * 0.36;
  r.poly([x, top, x + w, top + s, x + w * 0.45, top + s * 0.72, x + w * 0.15, top + s * 1.15, x - w * 0.3, top + s * 0.75, x - w * 0.6, top + s * 1.1, x - w, top + s], snow);
  r.poly([x, top, x + w, top + s, x + w * 0.45, top + s * 0.72, x + w * 0.2, top + s], dark(snow, 0.18));
}
function hills(r: Raster, pts: number[][], base: number, col: number) { // rolling: [x, height, width]
  for (const [x, h, w] of pts) r.ellipse(x, base, w, h, col);
  for (const [x, h, w] of pts) for (let i = 0; i < w / 3; i++) { const a = -0.9 + rnd(i, x) * 1.2; r.rect(x + a * w * 0.8, base - h * Math.sqrt(1 - a * a * 0.8) + 3 + rnd(i, x + 1) * h * 0.6, 2 + rnd(i, 3) * 3, 1, i % 2 ? dark(col, 0.12) : lite(col, 0.12)); }
}
function oak(r: Raster, x: number, y: number, s: number, leaf: number, bare?: boolean, snow?: boolean) {
  r.rect(x - 1, y - s, 3, s, 0x4a2c2c); r.rect(x - 1, y - s, 1, s, 0x744433);
  if (bare) { r.line(x, y - s, x - s * 0.6, y - s * 1.7, 0x4a2c2c); r.line(x, y - s, x + s * 0.6, y - s * 1.8, 0x4a2c2c); r.line(x, y - s, x, y - s * 2, 0x4a2c2c); if (snow) { r.rect(x - s * 0.6, y - s * 1.7 - 1, 3, 1, 0xf2f6ff); r.rect(x + s * 0.4, y - s * 1.8 - 1, 3, 1, 0xf2f6ff); } return; }
  r.circ(x, y - s * 1.5, s * 0.85, dark(leaf)); r.circ(x - 1, y - s * 1.6, s * 0.7, leaf); r.circ(x - s * 0.3, y - s * 1.85, s * 0.35, lite(leaf));
}
function pines(r: Raster, x0: number, x1: number, y: number, col: number, snow: boolean, k = 1) { for (let i = 0, x = x0; x < x1; i++, x += 3 + rnd(i, k) * 4) { const h = 7 + rnd(i, k + 1) * 10; r.poly([x, y - h, x + h * 0.36, y, x - h * 0.36, y], i % 2 ? col : dark(col, 0.15)); if (snow) { r.px(x, y - h, 0xf2f6ff); r.rect(x - 1, y - h + 2, 2, 1, 0xf2f6ff); if (i % 2) r.rect(x - 2, y - h + 5, 3, 1, 0xb9c8e8); } } }
function bank(r: Raster, col: number, snow: boolean) { // the shore on the left, where the pier starts
  const top = snow ? 0xf2f6ff : col, low = snow ? 0xb9c8e8 : dark(col, 0.22), edge = snow ? 0x7f93c4 : dark(col, 0.45);
  r.poly([0, 80, 34, 77, 72, 82, 96, 91, 106, 100, 92, 112, 50, 120, 0, 126], edge);
  r.poly([0, 78, 34, 75, 70, 80, 92, 89, 102, 98, 88, 108, 48, 115, 0, 121], low);
  r.poly([0, 78, 34, 75, 70, 80, 92, 89, 98, 94, 80, 96, 40, 101, 0, 104], top);
  for (let i = 0; i < 26; i++) { const x = rnd(i, 7) * 78, y = 84 + rnd(i, 8) * 28 - x * 0.03; if (snow) r.rect(x, y, 2, 1, 0xffffff); else { r.rect(x, y, 1, 2, lite(col, 0.2)); r.rect(x + 1, y + 1, 1, 1, low); } }
}
function windowLight(r: Raster, x: number, y: number, w: number, h: number, n: number) { if (n < 0.25) return; for (let i = 0; i < 5; i++) r.rect(x - i, y - i, w + i * 2, h + i * 2, 0xffb84a, 0.05 * n); }

const PLACES: Record<string, Painter> = {
  shore(r, c, e) {
    peak(r, 250, 44, 80, HORIZON, dark(c.hill2, 0.1), e.snowy ? 0xf2f6ff : null); peak(r, 190, 56, 56, HORIZON, c.hill2, e.snowy ? 0xf2f6ff : null); peak(r, 306, 54, 50, HORIZON, c.hill2, e.snowy ? 0xf2f6ff : null);
    hills(r, [[150, 15, 60], [232, 11, 52], [304, 16, 50]], HORIZON + 1, c.hill1);
    if (e.snowy) pines(r, 110, 320, HORIZON + 1, 0x17403d, true); else [[126, 7], [142, 6], [170, 8], [206, 6], [222, 7], [262, 8], [282, 6], [304, 9]].forEach(([x, s], i) => oak(r, x, HORIZON + 1, s, i % 3 ? c.leaf : dark(c.leaf, 0.12), e.season === 'winter', e.snowy));
    bank(r, c.bank, e.snowy);
    if (e.snowy) { r.img(art.pine, -8, 40); r.img(art.pine, 78, 48); } else { oak(r, 4, 84, 15, c.leaf, e.season === 'winter'); oak(r, 90, 88, 11, c.leaf, e.season === 'winter'); }
    cabin(r, 8, 36, e);
    if (e.xmas) { r.img(art.xtree, 76, 46); r.img(art.gift, 72, 94); r.img(art.gift2, 98, 95); }
  },
  frost(r, c, e) {
    peak(r, 176, 28, 70, HORIZON, c.hill2, 0xf2f6ff); peak(r, 262, 38, 74, HORIZON, dark(c.hill2, 0.08), 0xf2f6ff); peak(r, 122, 46, 50, HORIZON, dark(c.hill2, 0.12), 0xf2f6ff);
    r.poly([100, HORIZON, 140, 78, 200, 81, 260, 76, 320, 80, 320, HORIZON + 2, 100, HORIZON + 2], c.hill1);
    pines(r, 108, 320, HORIZON + 1, mix(c.leaf, 0x17403d, 0.5), true, 4);
    bank(r, 0xe3ecef, true); r.img(art.pine, -6, 42); r.img(art.pine, 12, 38); r.img(art.pine, 74, 48);
    // an igloo with a light inside
    r.circ(48, 90, 15, 0x7f93c4); r.circ(48, 89, 14, 0xdfeaf8); r.rect(30, 90, 38, 16, 0xf2f6ff); for (const [x, y, w] of [[38, 80, 9], [50, 80, 8], [35, 85, 11], [49, 85, 12]]) r.rect(x, y, w, 1, 0xb9c8e8);
    for (const [x, y] of [[43, 76], [53, 76], [40, 81], [47, 81], [57, 81]]) r.rect(x, y, 1, 4, 0xb9c8e8);
    r.circ(60, 90, 6, 0x7f93c4); r.rect(54, 90, 13, 3, 0xf2f6ff); r.circ(60, 90, 4, 0x26161f); r.rect(56, 90, 9, 3, 0xf2f6ff); if (e.n > 0.2) r.circ(60, 88, 2, 0xffab3d);
  },
  murk(r, c, e) {
    hills(r, [[140, 16, 60], [230, 22, 70], [310, 14, 50]], HORIZON + 1, c.hill2);
    for (const [x, h, f] of [[118, 44, 1], [168, 34, -1], [206, 50, 1], [252, 38, -1], [296, 54, -1]]) deadTree(r, x, HORIZON + 2, h, f, dark(c.hill2, 0.55), c.leaf);
    bank(r, c.bank, e.snowy);
    // a crooked hut on stilts
    const wood = dark(0x744433, e.n * 0.3); for (const x of [16, 34, 56]) r.line(x, 84, x + 2, 106, 0x26161f, 2);
    r.poly([12, 88, 14, 58, 62, 54, 62, 88], wood); for (let y = 62; y < 88; y += 5) r.rect(13, y, 49, 1, 0x48292b);
    r.poly([4, 62, 30, 32, 72, 56, 70, 60, 10, 66], 0x26161f); r.poly([8, 60, 30, 35, 68, 55, 12, 62], dark(c.leaf, 0.3)); for (let i = 0; i < 9; i++) r.rect(12 + i * 6, 50 + rnd(i) * 9, 1, 5, c.leaf);
    r.rect(22, 68, 11, 10, 0x26161f); r.rect(23, 69, 9, 8, e.n > 0.2 ? 0xa8dc72 : 0x3b4262); r.rect(27, 69, 1, 8, 0x26161f); r.rect(44, 66, 11, 22, 0x26161f); r.rect(45, 67, 9, 21, 0x48292b); windowLight(r, 23, 69, 9, 8, e.n);
    for (const [x, y, s] of [[74, 98, 4], [82, 100, 3], [8, 104, 5]]) { r.rect(x, y, 2, s + 1, 0xe9dcc3); r.ellipse(x + 1, y, s, s * 0.7, 0xdd4650); r.px(x - 1, y - 1, 0xf2f6ff); r.px(x + 2, y - 2, 0xf2f6ff); }
  },
  rainbow(r, c) {
    for (const [x, y, w] of [[150, 40, 30], [236, 26, 24], [292, 52, 26]]) { // islands in the sky, with waterfalls
      r.poly([x - w, y, x + w, y, x + w * 0.4, y + w * 0.7, x, y + w, x - w * 0.5, y + w * 0.6], 0x7a5a8a); r.poly([x - w, y, x - w * 0.2, y, x, y + w, x - w * 0.5, y + w * 0.6], 0x9a7aa8);
      r.ellipse(x, y, w, 4, 0x8ccf63); r.rect(x - w + 2, y - 2, w * 2 - 4, 2, 0xb8e88a); oak(r, x - w * 0.4, y - 1, 6, 0xff9ab0); oak(r, x + w * 0.4, y - 1, 5, 0xffe08a);
      r.rect(x + w * 0.1, y, 3, 34, 0xcdeffc); r.rect(x + w * 0.1 + 1, y, 1, 34, 0xffffff);
    }
    for (let i = 0; i < 14; i++) r.ellipse(100 + i * 18, HORIZON + rnd(i) * 4, 16 + rnd(i, 2) * 10, 7 + rnd(i, 3) * 6, i % 2 ? c.hill1 : c.hill2);
    for (let i = 0; i < 9; i++) r.ellipse(i * 13 - 4, 98 + rnd(i, 4) * 10, 16, 9, 0xb9c8e8); for (let i = 0; i < 9; i++) r.ellipse(i * 12 - 4, 94 + rnd(i, 4) * 8, 14, 8, 0xfdf4ff);
    [0xe9604a, 0xf29a4a, 0xf2d24a, 0x6ac06a, 0x4aa8e0, 0x9a60c8].forEach((k, i) => { for (let s = 0; s < 6; s++) r.rect(4 + s * 9 + i, 90 - s * 8 - i, 10, 2, k); });
  },
  olymp(r, c, e) {
    peak(r, 226, 26, 96, HORIZON, c.hill2, 0xf2f6ff); hills(r, [[130, 12, 44], [300, 14, 40]], HORIZON + 1, c.hill1);
    temple(r, 192, 40, 68, e); temple(r, 118, 66, 34, e); bank(r, c.bank, false);
    r.rect(6, 82, 70, 4, 0xf2f6ff); r.rect(4, 86, 76, 4, 0xb9c8e8); r.rect(2, 90, 80, 4, 0x7f93c4); // a broken colonnade on the shore
    [[10, 44], [28, 34], [46, 44], [64, 24]].forEach(([x, h]) => column(r, x, 82, h)); r.rect(6, 34, 34, 4, 0xf2f6ff); r.rect(6, 38, 34, 1, 0xb9c8e8);
    r.rect(80, 84, 8, 8, 0xd29a58); r.ellipse(84, 84, 6, 2, 0xffe08a); if (e.n > 0.1) r.poly([80, 83, 84, 74, 88, 83], 0xffab3d);
  },
  forge(r, c) {
    r.poly([130, HORIZON, 196, 24, 212, 30, 226, 22, 300, HORIZON], 0x2a1b22); r.poly([212, 30, 226, 22, 300, HORIZON, 236, HORIZON], 0x1c1018);
    r.rect(196, 24, 30, 3, 0xffab3d); r.poly([204, 26, 212, 26, 208, 50, 214, 62, 206, HORIZON, 198, HORIZON, 204, 60, 200, 46], 0xd9502e); r.poly([206, 26, 210, 26, 206, 48, 210, 62, 204, HORIZON, 201, HORIZON, 206, 60, 203, 46], 0xffd76a);
    for (let i = 0; i < 6; i++) r.ellipse(212 + i * 9, 16 - i * 3, 12 + i * 2, 6, mix(0x4a3a40, c.sky, 0.2 + i * 0.1));
    peak(r, 132, 60, 40, HORIZON, c.hill2); peak(r, 306, 56, 40, HORIZON, c.hill2); bank(r, 0x4a3a3a, false);
    r.rect(8, 50, 56, 44, 0x2a1b22); for (let y = 52; y < 92; y += 5) for (let x = 9 + (y % 2) * 4; x < 62; x += 9) r.rect(x, y, 8, 4, (x + y) % 3 ? 0x4a3038 : 0x5e3c40); // the smithy
    r.rect(4, 46, 64, 5, 0x1c1018); r.rect(16, 18, 12, 30, 0x3a2830); r.rect(14, 16, 16, 4, 0x1c1018); r.rect(16, 14, 12, 2, 0xffab3d); r.circ(44, 80, 13, 0x1c1018); r.rect(31, 80, 27, 14, 0x1c1018); r.circ(44, 81, 10, 0xd9502e); r.rect(34, 81, 21, 13, 0xd9502e); r.circ(44, 85, 6, 0xffd76a); r.rect(38, 85, 13, 9, 0xffd76a);
    r.rect(76, 88, 14, 3, 0x8a93ad); r.rect(72, 88, 6, 2, 0x8a93ad); r.rect(80, 91, 6, 5, 0x59627f); r.rect(77, 96, 12, 2, 0x59627f);
  },
  helios(r, c, e) {
    r.circ(222, 60, 26, 0xffab3d, 1 - e.n * 0.6); r.circ(222, 60, 21, 0xffe08a, 1 - e.n * 0.6); hills(r, [[140, 18, 56], [226, 12, 60], [306, 20, 48]], HORIZON + 1, c.hill1);
    for (let t = 0; t < 4; t++) { r.rect(196 - t * 9, 66 + t * 5, 54 + t * 18, 5, t % 2 ? 0xd8c088 : 0xeedaa4); r.rect(196 - t * 9, 70 + t * 5, 54 + t * 18, 1, 0xa3803f); } r.rect(212, 54, 22, 12, 0xeedaa4); r.poly([208, 55, 223, 45, 238, 55], 0xd29a58); r.rect(220, 58, 6, 8, 0x734332);
    bank(r, c.bank, false); for (let i = 0; i < 22; i++) sunflower(r, 4 + (i % 11) * 9 + (i > 10 ? 4 : 0), i > 10 ? 104 : 92, 14 + rnd(i) * 10);
  },
  underworld(r, c) {
    for (let i = 0; i < 26; i++) { const x = i * 13, h = 14 + rnd(i) * 34; r.poly([x - 7, 0, x + 7, 0, x, h], i % 2 ? c.hill1 : c.hill2); r.rect(x - 1, h - 5, 1, 4, lite(c.hill1)); }
    peak(r, 150, 52, 50, HORIZON, c.hill2); peak(r, 280, 44, 60, HORIZON, c.hill2);
    r.circ(214, 60, 22, 0xb9b0c0); r.rect(198, 68, 33, 16, 0xb9b0c0); r.circ(205, 60, 6, 0x120e1c); r.circ(223, 60, 6, 0x120e1c); r.circ(205, 60, 2, 0x6fe3ff); r.circ(223, 60, 2, 0x6fe3ff); r.poly([214, 66, 211, 72, 217, 72], 0x120e1c); r.rect(202, 75, 25, 9, 0x120e1c); for (let i = 0; i < 6; i++) r.rect(203 + i * 4, 75, 3, 3, 0xb9b0c0); // the gate
    bank(r, 0x40404c, false); [[14, 78], [34, 74], [58, 80]].forEach(([x, y], i) => { r.rect(x, y, 12, 16, 0x8a93ad); r.ellipse(x + 6, y, 6, 5, 0x8a93ad); r.rect(x + 9, y, 3, 16, 0x59627f); if (i !== 1) { r.rect(x + 5, y + 3, 2, 8, 0x3b4262); r.rect(x + 3, y + 5, 6, 2, 0x3b4262); } });
    for (const [x, y] of [[82, 88], [6, 98], [72, 100]]) { r.rect(x, y, 3, 5, 0xe9dcc3); r.rect(x + 1, y - 3, 1, 3, 0x6fe3ff); }
  },
  palace(r, c) {
    for (const x of [120, 170, 240, 290]) r.poly([x, 0, x + 16, 0, x - 10, HORIZON, x - 40, HORIZON], 0xffffff, 0.07);
    for (const [x, w, h, k] of [[218, 24, 46, 0xf4ece8], [184, 13, 30, 0xf0d4dc], [252, 13, 32, 0xf0d4dc], [286, 9, 20, 0xdce8f0]]) { r.rect(x - w, HORIZON - h, w * 2, h, k); r.rect(x + w * 0.4, HORIZON - h, w * 0.6, h, dark(k, 0.15)); r.ellipse(x, HORIZON - h, w, w * 0.8, 0xff9ab0); r.ellipse(x - w * 0.3, HORIZON - h - w * 0.2, w * 0.4, w * 0.35, 0xffd0dc); r.rect(x - 1, HORIZON - h - w * 0.8 - 6, 2, 6, 0xffe08a); r.circ(x, HORIZON - h - w * 0.8 - 6, 2, 0xffffff); for (let i = -1; i <= 1; i++) if (w > 10 || !i) { r.rect(x + i * w * 0.55 - 2, HORIZON - h + 8, 4, 8, 0x1a416e); r.px(x + i * w * 0.55 - 1, HORIZON - h + 9, 0x6fe3ff); } }
    r.circ(218, HORIZON, 9, 0x1a416e); hills(r, [[130, 8, 40], [300, 9, 40]], HORIZON + 1, c.hill1); bank(r, 0xf4e4c8, false);
    [[14, 92, 0xdd4650], [30, 88, 0xff9ab0], [56, 92, 0xffab3d], [78, 94, 0xb98cff]].forEach(([x, y, k]) => { r.rect(x, y - 24, 3, 24, k); r.line(x + 1, y - 10, x + 9, y - 20, k, 2); r.line(x + 1, y - 14, x - 7, y - 24, k, 2); r.circ(x + 9, y - 21, 2, lite(k)); r.circ(x - 7, y - 25, 2, lite(k)); r.circ(x + 1, y - 25, 2, lite(k)); });
  },
  abyss(r, c) {
    for (let i = 0; i < 7; i++) peak(r, 100 + i * 38, 40 + rnd(i) * 26, 34, HORIZON, i % 2 ? c.hill1 : c.hill2);
    [[126, 62], [188, 50], [240, 66], [296, 54], [160, 74], [270, 76]].forEach(([x, y]) => { r.circ(x, y, 5, 0x9bf0d4, 0.14); r.circ(x, y, 3, 0x9bf0d4, 0.25); r.rect(x, y, 2, 2, 0xd8fff2); });
    for (let i = 0; i < 10; i++) { const x = 104 + i * 22; for (let y = 0; y < 14; y++) r.rect(x + Math.sin(y * 0.6 + i) * 2, HORIZON - y * 2, 2, 2, 0x17403d); }
  },
  depths(r, c) {
    r.poly([90, 0, 140, 0, 118, 30, 128, 52, 104, HORIZON, 60, HORIZON], c.hill1); r.poly([320, 0, 262, 0, 284, 26, 268, 50, 292, HORIZON, 320, HORIZON], c.hill1);
    [[150, 82, 0xb98cff], [172, 84, 0x6fe3ff], [236, 83, 0xff5f7a], [258, 84, 0xb98cff], [122, 84, 0x6fe3ff], [286, 84, 0x9bf0d4]].forEach(([x, y, k], i) => { const h = 16 + rnd(i) * 18; r.circ(x, y - h * 0.5, h * 0.7, k, 0.1); r.poly([x - 4, y, x - 1, y - h, x + 3, y], k); r.poly([x + 1, y, x + 5, y - h * 0.6, x + 8, y], dark(k)); r.rect(x - 1, y - h + 3, 1, h * 0.5, 0xffffff); });
    for (let i = 0; i < 26; i++) { const a = i / 26; r.circ(196 + Math.sin(a * 5) * 16, HORIZON - a * 52, 7 * (1 - a) + 1, 0x4a2a6a); if (i % 3 === 0) r.circ(193 + Math.sin(a * 5) * 16, HORIZON - a * 52, 2 * (1 - a) + 0.5, 0xb98cff); }
  },
  owl(r, c, e) {
    hills(r, [[150, 14, 60], [250, 18, 70]], HORIZON + 1, c.hill2); // giant trees with eyes in the hollows
    [[128, 13], [186, 17], [246, 14], [302, 18]].forEach(([x, w], i) => { r.poly([x - w * 0.6, HORIZON + 2, x - w * 0.35, 10, x + w * 0.35, 10, x + w * 0.6, HORIZON + 2], 0x2b1a32); r.rect(x - w * 0.3, 10, 2, 70, 0x4a2c48); for (let k = 0; k < 5; k++) r.ellipse(x + (k - 2) * w * 0.7, 14 + rnd(k, i) * 12, w * 0.8, 10, k % 2 ? c.hill1 : dark(c.hill1, 0.15)); r.ellipse(x, 52, 6, 7, 0x0a0d1f); r.circ(x - 2, 51, 1, 0xffe08a); r.circ(x + 3, 51, 1, 0xffe08a); });
    bank(r, c.bank, false); r.rect(20, 0, 18, 96, 0x2b1a32); r.rect(20, 0, 4, 96, 0x4a2c48); for (let i = 0; i < 7; i++) r.ellipse(i * 14 - 4, 8 + rnd(i) * 8, 16, 12, i % 2 ? c.hill1 : dark(c.hill1)); // a treehouse
    r.rect(8, 48, 44, 24, 0x734332); for (let y = 52; y < 72; y += 5) r.rect(8, y, 44, 1, 0x48292b); r.poly([2, 50, 30, 32, 58, 50], 0x48292b); r.rect(4, 72, 52, 3, 0xa3683f); r.circ(20, 60, 5, 0x26161f); r.circ(20, 60, 3, 0xffe08a); r.rect(36, 56, 9, 16, 0x26161f); windowLight(r, 17, 57, 7, 7, 1); r.line(48, 75, 52, 98, 0xa3683f); r.line(54, 75, 58, 98, 0xa3683f); for (let y = 79; y < 98; y += 4) r.rect(49 + (y - 75) * 0.17, y, 7, 1, 0xa3683f);
    r.rect(70, 70, 14, 24, 0x353b7c); r.rect(72, 72, 10, 20, e.n > 0.2 ? 0xffe08a : 0x6a7391); r.rect(76, 0, 2, 70, 0x59627f);
  },
  spikes(r, c, e) {
    for (let i = 0; i < 15; i++) { const x = 98 + i * 16 + rnd(i) * 6, h = 20 + rnd(i, 2) * 40, w = 4 + h * 0.13; r.poly([x - w, HORIZON, x, HORIZON - h, x + w, HORIZON], 0x9ccbe6); r.poly([x, HORIZON - h, x + w, HORIZON, x + 1, HORIZON], 0x5d94bd); r.line(x - 1, HORIZON - h + 3, x - w * 0.5, HORIZON - 4, 0xf2f6ff); }
    r.poly([90, HORIZON + 2, 150, 80, 230, 82, 320, 79, 320, HORIZON + 2], 0xe4eefa); bank(r, 0xeef6fa, true);
    for (const [x, h] of [[8, 44], [84, 26]]) { r.poly([x - 7, 92, x, 92 - h, x + 7, 92], 0x9ccbe6); r.poly([x, 92 - h, x + 7, 92, x + 1, 92], 0x5d94bd); }
    if (e.xmas) { r.img(art.stall, 22, 38); const g = r.ctx; g.save(); g.beginPath(); g.rect(30, 40, 46, 43); g.clip(); r.img(art.santa_bust, 42, 65); g.restore(); r.img(art.lantern, 72, 76); }
  },
  null(r) {
    for (let i = 0; i < 40; i++) r.rect(rnd(i) * 320, rnd(i, 2) * 78, 3 + rnd(i, 3) * 26, 1 + (i % 3), [0xf040c8, 0x3af0e8, 0x353b7c, 0x1f285c][i % 4], 0.75);
    for (let i = 0; i < 12; i++) { const x = 96 + i * 19, h = 12 + rnd(i, 5) * 48; r.rect(x, HORIZON - h, 13, h + 2, i % 2 ? 0x1c1636 : 0x2a2150); r.rect(x, HORIZON - h, 13, 1, i % 3 ? 0x3af0e8 : 0xf040c8); r.rect(x + 14, HORIZON - h + 6, 3, 3, 0xf040c8); for (let y = HORIZON - h + 5; y < HORIZON; y += 7) if (rnd(y, i) > 0.5) r.rect(x + 3 + rnd(y, i) * 6, y, 3, 2, 0x3af0e8); }
    r.poly([0, 78, 60, 78, 60, 84, 84, 84, 84, 92, 102, 92, 102, 108, 70, 108, 70, 116, 0, 116], 0x2a2150); r.rect(0, 78, 60, 2, 0x3af0e8); r.rect(60, 84, 24, 2, 0x3af0e8); r.rect(84, 92, 18, 2, 0xf040c8);
    r.rect(22, 40, 62, 5, 0xf040c8); r.rect(22, 45, 62, 2, 0x5a1a8a); r.rect(26, 47, 3, 48, 0x353b7c); r.rect(77, 47, 3, 48, 0x353b7c); r.rect(24, 80, 58, 18, 0x15102a); r.rect(22, 78, 62, 3, 0x3af0e8); for (let x = 30; x < 80; x += 9) r.rect(x, 86, 5, 5, x % 2 ? 0x3af0e8 : 0xf040c8); r.img(art.trader, 42, 62);
  },
};

function cabin(r: Raster, x: number, y: number, e: PlaceEnv) {
  if (e.snowy) return r.img(art.cabin, x, y), windowLight(r, x + 15, y + 36, 12, 10, e.n);
  r.rect(x + 6, y + 26, 58, 32, 0x26161f); r.rect(x + 7, y + 27, 56, 30, 0x734332); for (let k = 27; k < 56; k += 5) { r.rect(x + 7, y + k, 56, 1, 0xa3683f); r.rect(x + 7, y + k + 4, 56, 1, 0x48292b); }
  r.rect(x + 49, y + 4, 9, 14, 0x6a7391); r.rect(x + 55, y + 4, 3, 14, 0x3b4262); r.rect(x + 48, y + 2, 11, 3, 0x3b4262);
  r.poly([x + 35, y + 3, x + 73, y + 27, x + 66, y + 30, x + 4, y + 30, x - 3, y + 27], 0x26161f); r.poly([x + 35, y + 5, x + 69, y + 27, x + 1, y + 27], 0x8f2740); for (let k = 0; k < 5; k++) r.rect(x + 31 - k * 6, y + 9 + k * 4, 9 + k * 12, 1, 0xdd4650);
  r.rect(x + 14, y + 35, 14, 12, 0x26161f); r.rect(x + 15, y + 36, 12, 10, e.n > 0.2 ? 0xffab3d : 0x6fb3c9); r.rect(x + 16, y + 37, 10, 6, e.n > 0.2 ? 0xffe08a : 0xb9dcea); r.rect(x + 20, y + 36, 1, 10, 0x26161f); r.rect(x + 15, y + 41, 12, 1, 0x26161f); r.rect(x + 13, y + 47, 16, 2, 0xd29a58);
  r.rect(x + 40, y + 34, 13, 24, 0x26161f); r.rect(x + 41, y + 35, 11, 22, 0x2d6791); r.rect(x + 46, y + 35, 1, 22, 0x1a416e); r.px(x + 50, y + 46, 0xffe08a); windowLight(r, x + 15, y + 36, 12, 10, e.n);
}
function deadTree(r: Raster, x: number, y: number, h: number, f: number, col: number, moss: number) {
  r.poly([x - 4, y, x + 4, y, x + f * 2 + 1, y - h, x + f * 2 - 1, y - h], col);
  for (const [k, l, s] of [[0.5, 14, f], [0.66, 11, -f], [0.82, 9, f]]) { r.line(x + f, y - h * k, x + s * l, y - h * k - 7, col, 2); r.line(x + s * l, y - h * k - 7, x + s * (l + 5), y - h * k - 5, col); for (let i = 1; i < 4; i++) r.rect(x + s * l * (i / 3), y - h * k - 5 * (i / 3), 1, 5 + (i * 3) % 6, moss); }
}
function column(r: Raster, x: number, y: number, h: number) { r.rect(x, y - h, 8, h, 0xe4eaf4); r.rect(x + 5, y - h, 3, h, 0xb9c8e8); r.rect(x + 2, y - h, 1, h, 0xffffff); r.rect(x - 1, y - h, 10, 2, 0xf2f6ff); r.rect(x - 1, y - 2, 10, 2, 0xb9c8e8); }
function temple(r: Raster, x: number, y: number, w: number, e: PlaceEnv) {
  r.poly([x - 4, y + 10, x + w / 2, y - 4, x + w + 4, y + 10], 0xf2f6ff); r.poly([x + 6, y + 9, x + w / 2, y, x + w - 6, y + 9], 0xffe08a); r.rect(x - 3, y + 10, w + 6, 3, 0xd8dfee);
  r.rect(x, y + 13, w, w * 0.4, e.n > 0.2 ? 0x8a6a3a : 0x7f93c4); for (let i = 0; i < w - 3; i += 8) { r.rect(x + i, y + 13, 4, w * 0.4, 0xf2f6ff); r.rect(x + i + 3, y + 13, 1, w * 0.4, 0xb9c8e8); } r.rect(x - 4, y + 13 + w * 0.4, w + 8, 3, 0xd8dfee);
}
function sunflower(r: Raster, x: number, y: number, h: number) { r.rect(x, y - h, 1, h, 0x4c9160); r.rect(x + 1, y - h * 0.5, 3, 1, 0x4c9160); r.rect(x - 3, y - h - 1, 7, 3, 0xffd76a); r.rect(x - 1, y - h - 3, 3, 7, 0xffd76a); r.rect(x - 2, y - h - 2, 5, 5, 0xffab3d); r.rect(x - 1, y - h - 1, 3, 3, 0x734332); }

export const paintPlace = (r: Raster, loc: string, c: Palette, e: PlaceEnv) => (PLACES[loc] ?? PLACES.shore)(r, c, e);
