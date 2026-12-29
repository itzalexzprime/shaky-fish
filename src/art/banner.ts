import { BANNER, BANNER_PALETTE, BANNER_CHARS, sceneById, BANNER_SCENES } from '../../shared/banner.ts';
import { fishById } from '../data/fish.ts';
import { Raster } from './raster.ts';
import { palette } from './lakeArt.ts';
import { paintPlace } from './places.ts';
import { fishCanvas } from './sheets.ts';
import { mix } from './theme.ts';
import type { BannerChoice } from '../../shared/types.ts';

const canvasOf = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const RGB = BANNER_PALETTE.map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));
const SPOTS: [number, number][] = [[252, 38], [192, 32], [132, 40]]; // where the fish swim, clear of the avatar on the left

// The banner as a canvas: a photo made of palette letters, or a drawn scene with up to three fish.
export function bannerCanvas({ scene, fish = [] }: Partial<BannerChoice> = {}, pixels: string | null = null) {
  const c = canvasOf(BANNER.w, BANNER.h), g = c.getContext('2d')!;
  if (pixels) {
    const img = g.createImageData(BANNER.w, BANNER.h);
    for (let i = 0; i < pixels.length; i++) { const [r, gr, b] = RGB[BANNER_CHARS.indexOf(pixels[i])] ?? RGB[0]; img.data.set([r, gr, b, 255], i * 4); }
    g.putImageData(img, 0, 0);
    return c;
  }
  const s = sceneById[scene!] ?? BANNER_SCENES[0], full = canvasOf(320, 180), r = new Raster(full.getContext('2d')!, 320, 180), p = palette(s.place, s.season, s.night);
  r.grad(0, 86, [mix(p.sky, 0x0a0d1f, 0.12), p.sky, mix(p.sky, 0xffffff, 0.12)]);
  r.grad(84, 180, [mix(p.lake1, 0xffffff, 0.1), p.lake1, p.lake2, p.lake3]);
  paintPlace(r, s.place, p, { season: s.season, n: s.night, snowy: s.season === 'winter', xmas: false });
  g.drawImage(full, 0, 36, BANNER.w, BANNER.h, 0, 0, BANNER.w, BANNER.h);
  fish.slice(0, BANNER.fish).forEach((id, i) => { if (fishById[id]) fishCanvas(id).then((f) => { if (f) g.drawImage(f, ...SPOTS[i]); }); });
  return c;
}

// A photo on a 320x78 canvas becomes palette letters. A fixed 4x4 pattern mixes neighbouring colors, so skies do not turn into stripes.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v / 15 - 0.5) * 30);
const nearest = new Map<number, number>();
function closest(r: number, g: number, b: number) {
  const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
  let best = nearest.get(key);
  if (best === undefined) {
    let d = Infinity;
    RGB.forEach(([x, y, z], i) => { const e = 2 * (x - r) ** 2 + 4 * (y - g) ** 2 + 3 * (z - b) ** 2; if (e < d) { d = e; best = i; } });
    nearest.set(key, best!);
  }
  return best!;
}
const clamp = (v: number) => Math.max(0, Math.min(255, v));
export function toPixels(canvas: HTMLCanvasElement) {
  const { data } = canvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, BANNER.w, BANNER.h);
  let out = '';
  for (let i = 0; i < BANNER.w * BANNER.h; i++) {
    const t = BAYER[(Math.floor(i / BANNER.w) % 4) * 4 + ((i % BANNER.w) % 4)];
    out += BANNER_CHARS[closest(clamp(data[i * 4] + t), clamp(data[i * 4 + 1] + t), clamp(data[i * 4 + 2] + t))];
  }
  return out;
}
