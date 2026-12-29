// A small painter for real pixels. Everything lands on whole pixels, with no smoothing, on a plain 2D canvas.
// Colours are 0xRRGGBB numbers.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((n) => (n + 0.5) / 16);
const cssCache = new Map<number, string>();
const css = (c: number, a = 1) => {
  const key = c * 256 + Math.round(a * 255);
  let v = cssCache.get(key);
  if (!v) { v = `rgba(${c >> 16},${(c >> 8) & 255},${c & 255},${a})`; if (cssCache.size > 4000) cssCache.clear(); cssCache.set(key, v); }
  return v;
};

export class Raster {
  declare ctx: CanvasRenderingContext2D;
  declare w: number;
  declare h: number;

  constructor(ctx: CanvasRenderingContext2D, w: number, h: number) { this.ctx = ctx; this.w = w; this.h = h; ctx.imageSmoothingEnabled = false; }

  clear() { this.ctx.clearRect(0, 0, this.w, this.h); }
  rect(x: number, y: number, w: number, h: number, c: number, a = 1) { this.ctx.fillStyle = css(c, a); this.ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
  px(x: number, y: number, c: number, a = 1) { this.rect(x, y, 1, 1, c, a); }
  img(image: HTMLImageElement | undefined, x: number, y: number, flip = false) {
    if (!image) return;
    if (!flip) return void this.ctx.drawImage(image, Math.round(x), Math.round(y));
    this.ctx.save(); this.ctx.translate(Math.round(x) + image.width, Math.round(y)); this.ctx.scale(-1, 1); this.ctx.drawImage(image, 0, 0); this.ctx.restore();
  }
  // a piece of an image: rows from..to of it
  part(image: HTMLImageElement | undefined, from: number, to: number, x: number, y: number) { if (image && to > from) this.ctx.drawImage(image, 0, from, image.width, to - from, Math.round(x), Math.round(y), image.width, to - from); }

  // covers `density` of the area with c, in an even pattern
  dither(x: number, y: number, w: number, h: number, c: number, density: number) {
    if (density <= 0) return;
    if (density >= 1) return this.rect(x, y, w, h, c);
    const x0 = Math.max(0, Math.round(x)), y0 = Math.max(0, Math.round(y)), x1 = Math.min(this.w, Math.round(x + w)), y1 = Math.min(this.h, Math.round(y + h));
    this.ctx.fillStyle = css(c);
    for (let py = y0; py < y1; py++) for (let px = x0; px < x1; px++) if (BAYER[(py & 3) * 4 + (px & 3)] < density) this.ctx.fillRect(px, py, 1, 1);
  }
  // bands of colour from top to bottom with dithered seams
  grad(y0: number, y1: number, colors: number[]) {
    const band = (y1 - y0) / colors.length;
    colors.forEach((c, i) => this.rect(0, y0 + band * i, this.w, band + 1, c));
    for (let i = 1; i < colors.length; i++) {
      const at = Math.round(y0 + band * i), soft = Math.min(8, Math.round(band * 0.6));
      for (let k = 0; k < soft; k++) this.dither(0, at - soft + k, this.w, 1, colors[i], ((k + 1) / (soft + 1)) * 0.75);
    }
  }
  poly(pts: number[], c: number, a = 1) {
    let y0 = Infinity, y1 = -Infinity;
    for (let i = 1; i < pts.length; i += 2) { y0 = Math.min(y0, pts[i]); y1 = Math.max(y1, pts[i]); }
    this.ctx.fillStyle = css(c, a);
    for (let y = Math.max(0, Math.floor(y0)); y < Math.min(this.h, Math.ceil(y1)); y++) {
      const xs: number[] = [], cy = y + 0.5;
      for (let i = 0; i < pts.length; i += 2) {
        const j = (i + 2) % pts.length, ay = pts[i + 1], by = pts[j + 1];
        if ((ay <= cy) !== (by <= cy)) xs.push(pts[i] + ((cy - ay) / (by - ay)) * (pts[j] - pts[i]));
      }
      xs.sort((m, n) => m - n);
      for (let i = 0; i + 1 < xs.length; i += 2) { const l = Math.round(xs[i]), r = Math.round(xs[i + 1]); if (r > l) this.ctx.fillRect(l, y, r - l, 1); }
    }
  }
  ellipse(cx: number, cy: number, rx: number, ry: number, c: number, a = 1) {
    this.ctx.fillStyle = css(c, a);
    for (let y = Math.ceil(cy - ry); y <= cy + ry; y++) { const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - ((y - cy) / ry) ** 2))); if (half > 0) this.ctx.fillRect(Math.round(cx) - half, y, half * 2, 1); }
  }
  circ(cx: number, cy: number, r: number, c: number, a = 1) { // round without a one-pixel tip at the top and bottom
    this.ctx.fillStyle = css(c, a);
    const R = Math.round(r), x = Math.round(cx), y = Math.round(cy);
    for (let d = -R; d <= R; d++) { const half = Math.floor(Math.sqrt((R + 0.5) ** 2 - d * d) - (Math.abs(d) === R && R > 3 ? 0.6 : 0)); this.ctx.fillRect(x - half, y + d, half * 2 + 1, 1); }
  }
  line(x0: number, y0: number, x1: number, y1: number, c: number, width = 1, a = 1) {
    let x = Math.round(x0), y = Math.round(y0); const tx = Math.round(x1), ty = Math.round(y1);
    const dx = Math.abs(tx - x), dy = -Math.abs(ty - y), sx = x < tx ? 1 : -1, sy = y < ty ? 1 : -1; let err = dx + dy;
    const o = Math.floor(width / 2); this.ctx.fillStyle = css(c, a);
    for (let guard = 0; guard < 2000; guard++) {
      this.ctx.fillRect(x - o, y - o, width, width);
      if (x === tx && y === ty) break;
      const e = 2 * err; if (e >= dy) { err += dy; x += sx; } if (e <= dx) { err += dx; y += sy; }
    }
  }
}

// ---- the drawn pieces ----
const files = import.meta.glob<string>('./px/*.png', { eager: true, query: '?url', import: 'default' });
export const art: Record<string, HTMLImageElement | undefined> = {}; // name -> image, filled by loadArt()
export const artUrl = Object.fromEntries(Object.entries(files).map(([p, url]) => [p.slice(5, -4), url]));
export const loadArt = () => Promise.all(Object.entries(artUrl).map(([name, url]) => new Promise<void>((done) => {
  const i = new Image();
  i.onload = () => { art[name] = i; done(); };
  i.onerror = done as () => void; // a missing piece is simply not drawn
  i.src = url;
})));
