// The drawing kit for fish and rods: a small pixel buffer with shading, bodies, tails, eyes and mouths.
// Everything is drawn facing right on a 48x30 field (fish) or 40x40 (rods); pxl adds the dark outline.
const hx = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mixc = (a, b, k) => { const A = hx(a), B = hx(b); return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, "0")).join("") };
const dk = (c, k = 0.3) => mixc(c, "#0a0d1f", k), lt = (c, k = 0.35) => mixc(c, "#ffffff", k);
const INK = "#0a0d1f", WH = "#ffffff";

class Buf {
  constructor(w, h) { this.w = w; this.h = h; this.d = new Map(); this.mask = new Set() }
  p(x, y, c) { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < this.w && y < this.h) { if (c === "_") this.d.delete(y * this.w + x); else this.d.set(y * this.w + x, c) } return this }
  r(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.p(x + i, y + j, c); return this }
  l(x0, y0, x1, y1, c, w = 1) { const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))); for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n; if (w <= 1) this.p(x, y, c); else this.r(Math.round(x - (w - 1) / 2), Math.round(y - (w - 1) / 2), w, w, c) } return this }
  e(cx, cy, rx, ry, c) { for (let y = Math.ceil(cy - ry); y <= cy + ry; y++) { const k = 1 - ((y - cy) / (ry + 0.3)) ** 2; if (k <= 0) continue; const h = rx * Math.sqrt(k); for (let x = Math.ceil(cx - h - 0.2); x <= cx + h + 0.2; x++) this.p(x, y, c) } return this }
  c(cx, cy, r, c) { return this.e(cx, cy, r, r, c) }
  y(pts, c) { const ys = pts.filter((_, i) => i % 2); for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) { const xs = [], cy = y + 0.5; for (let i = 0; i < pts.length; i += 2) { const j = (i + 2) % pts.length; if ((pts[i + 1] <= cy) !== (pts[j + 1] <= cy)) xs.push(pts[i] + (cy - pts[i + 1]) / (pts[j + 1] - pts[i + 1]) * (pts[j] - pts[i])) } xs.sort((a, b) => a - b); for (let i = 0; i + 1 < xs.length; i += 2) for (let x = Math.round(xs[i]); x < Math.round(xs[i + 1]); x++) this.p(x, y, c) } return this }
  path(pts, c, w = 1) { for (let i = 0; i + 3 < pts.length; i += 2) this.l(pts[i], pts[i + 1], pts[i + 2], pts[i + 3], c, w); return this }
  on(x, y) { return this.mask.has(Math.round(y) * this.w + Math.round(x)) }
  i(x, y, c) { if (this.on(x, y)) this.p(x, y, c); return this } // only on the body
  ir(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let k = 0; k < w; k++) this.i(x + k, y + j, c); return this }
  // patterns on the body
  bars(xs, c, w = 2, lean = 0) { for (const x of xs) for (let y = 0; y < this.h; y++) for (let k = 0; k < w; k++) this.i(x + k + lean * (y - 15) / 6, y, c); return this }
  spots(pts, c, r = 0) { for (let k = 0; k < pts.length; k += 2) r ? [...Array(r * 2 + 1).keys()].forEach((a) => [...Array(r * 2 + 1).keys()].forEach((b) => { if ((a - r) ** 2 + (b - r) ** 2 <= r * r + 0.5) this.i(pts[k] + a - r, pts[k + 1] + b - r, c) })) : this.i(pts[k], pts[k + 1], c); return this }
  scales(c, x0 = 0, x1 = 48, s = 4) { for (let y = 0; y < this.h; y += 2) for (let x = x0 + (y % 4 ? s / 2 : 0); x < x1; x += s) { this.i(x, y, c); this.i(x + 1, y + 1, c) } return this }
  stripe(y, c, h = 1, wav = 0) { for (let x = 0; x < this.w; x++) for (let k = 0; k < h; k++) this.i(x, y + k + Math.sin(x / 3) * wav, c); return this }
  // a body from [x, top, bottom] points; sharp joins them with straight lines
  body(txt, m, a, { belly = 0.62, sharp = false, shade = true } = {}) {
    const P = txt.split(" ").map((t) => t.split(",").map(Number));
    for (let i = 0; i + 1 < P.length; i++) for (let x = P[i][0]; x <= P[i + 1][0]; x++) {
      let k = (x - P[i][0]) / Math.max(1, P[i + 1][0] - P[i][0]); if (!sharp) k = i === 0 ? Math.sin(k * Math.PI / 2) : i === P.length - 2 ? 1 - Math.cos(k * Math.PI / 2) : (1 - Math.cos(k * Math.PI)) / 2;
      const t = Math.round(P[i][1] + (P[i + 1][1] - P[i][1]) * k), b = Math.round(P[i][2] + (P[i + 1][2] - P[i][2]) * k);
      for (let y = t; y <= b; y++) { const f = (y - t) / Math.max(1, b - t); this.p(x, y, !shade ? m : y === t && b - t > 3 ? lt(m, 0.28) : f > belly ? (y === b && b - t > 4 ? dk(a, 0.18) : a) : f > belly - 0.13 ? dk(m, 0.16) : m); this.mask.add(y * this.w + x) }
    } return this }
  // a long body: [x, y, thickness] along the spine, tail first
  snake(txt, m, a, { belly = true, step = 0.12 } = {}) {
    const P = txt.split(" ").map((t) => t.split(",").map(Number)), at = (i) => P[Math.max(0, Math.min(P.length - 1, i))];
    for (let i = 0; i + 1 < P.length; i++) for (let k = 0; k <= 1; k += step) { const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)], f = (n) => 0.5 * (2 * p1[n] + (p2[n] - p0[n]) * k + (2 * p0[n] - 5 * p1[n] + 4 * p2[n] - p3[n]) * k * k + (3 * p1[n] - p0[n] - 3 * p2[n] + p3[n]) * k ** 3);
      const x = f(0), y = f(1), r = Math.max(0.5, p1[2] + (p2[2] - p1[2]) * k); for (let j = Math.ceil(y - r); j <= y + r; j++) { const h = Math.sqrt(Math.max(0, (r + 0.3) ** 2 - (j - y) ** 2)); for (let q = Math.ceil(x - h); q <= x + h; q++) { this.p(q, j, r > 1.4 && j < y - r + 0.9 ? lt(m, 0.25) : belly && j > y + r * 0.35 ? a : m); this.mask.add(j * this.w + q) } } }
    return this }
  tail(kind, x, y, s, c, c2 = dk(c)) {
    const t = { fork: () => this.y([x + 2, y, x - s, y - s, x - s * 0.45, y, x - s, y + s], c).l(x, y, x - s + 1, y - s + 2, c2).l(x, y, x - s + 1, y + s - 2, c2),
      fan: () => { this.y([x + 2, y - 2, x - s, y - s, x - s - 1, y, x - s, y + s + 1, x + 2, y + 2], c); for (const k of [-0.6, 0, 0.6]) this.l(x - 1, y + k, x - s + 1, y + k * s, c2) },
      moon: () => this.y([x + 2, y - 1, x - s * 0.4, y - s * 0.5, x - s, y - s * 1.35, x - s * 0.35, y, x - s, y + s * 1.35, x - s * 0.4, y + s * 0.5, x + 2, y + 2], c),
      lyre: () => { this.y([x + 2, y - 2, x - s * 0.5, y - s * 0.6, x - s * 0.4, y, x - s * 0.5, y + s * 0.6, x + 2, y + 2], c); this.path([x - s * 0.4, y - s * 0.5, x - s, y - s, x - s * 1.5, y - s * 0.9], c, 2).path([x - s * 0.4, y + s * 0.5, x - s, y + s, x - s * 1.5, y + s * 0.9], c, 2) },
      spade: () => { this.e(x - s * 0.5, y, s * 0.6, s * 0.75, c); this.l(x, y, x - s, y, c2) },
      rag: () => { this.y([x + 2, y - 1, x - s, y - s, x - s * 0.6, y - s * 0.4, x - s * 1.1, y - 1, x - s * 0.6, y + 1, x - s * 1.1, y + s * 0.5, x - s * 0.7, y + s * 0.5, x - s, y + s, x + 2, y + 2], c) },
      veil: () => { this.y([x + 2, y - 2, x - s, y - s * 0.9, x - s * 1.4, y + 1, x - s * 1.1, y + s * 1.3, x - s * 0.5, y + s * 0.9, x + 2, y + 2], c); this.path([x, y, x - s, y - s * 0.4], c2).path([x, y, x - s * 1.1, y + 1], c2).path([x, y, x - s, y + s], c2) } };
    t[kind](); return this }
  // fins: sail and hump are smooth, spikes are separate points
  fin(kind, x0, x1, y, h, c) { const dir = Math.sign(h), n = Math.abs(h);
    if (kind === "sail") for (let x = x0; x <= x1; x++) { const k = (x - x0) / (x1 - x0), v = n * Math.sin(Math.min(1, k * 1.6 + 0.15) * Math.PI / 2) * (k > 0.75 ? 1 - (k - 0.75) * 2.6 : 1); for (let j = 0; j < v; j++) this.p(x - j * 0.35, y - dir * j, (x - x0) % 3 ? c : dk(c)) }
    if (kind === "hump") for (let x = x0; x <= x1; x++) { const v = n * Math.sin((x - x0) / (x1 - x0) * Math.PI); for (let j = 0; j < v; j++) this.p(x, y - dir * j, c) }
    if (kind === "tri") this.y([x0, y + (dir > 0 ? 1 : 0), x0 + (x1 - x0) * 0.25, y - h, x1, y + (dir > 0 ? 1 : 0)], c);
    if (kind === "spikes") for (let x = x0; x <= x1; x += 4) this.l(x + 1, y, x - 1, y - h, c).p(x + 2, y - dir, c);
    if (kind === "saw") for (let x = x0; x < x1; x += 4) this.y([x, y + 1, x + 1, y - h, x + 4, y + 1], c);
    return this }
  eye(x, y, kind = "dot", c = "#ffd76a") { const e = {
      dot: () => this.r(x, y, 3, 3, WH).r(x + 1, y + 1, 2, 2, INK), big: () => this.c(x + 2, y + 2, 2.4, WH).r(x + 2, y + 1, 2, 3, INK).p(x + 2, y + 1, WH), tiny: () => this.p(x, y, INK).p(x, y - 1, WH),
      angry: () => this.r(x, y, 4, 3, WH).r(x + 2, y + 1, 2, 2, INK).l(x - 1, y - 2, x + 4, y, INK), sleepy: () => this.r(x, y, 4, 3, WH).r(x, y - 1, 4, 2, dk("#8a93ad", 0.4)).r(x + 2, y + 1, 1, 2, INK), glow: () => this.r(x - 1, y - 1, 4, 4, dk(c, 0.45)).r(x, y, 2, 2, c).p(x, y, WH),
      ring: () => this.c(x + 1, y + 1, 3, c).c(x + 1, y + 1, 1.6, INK).p(x, y, WH), owl: () => this.c(x + 2, y + 2, 4, c).c(x + 2, y + 2, 2.6, WH).c(x + 2, y + 2, 1.5, INK).p(x + 1, y + 1, WH), slit: () => this.r(x, y, 4, 3, c).r(x + 2, y, 1, 3, INK),
      blind: () => this.r(x, y, 3, 2, "#cfd6e4").p(x + 1, y, WH), x: () => this.l(x, y, x + 2, y + 2, INK).l(x + 2, y, x, y + 2, INK), happy: () => this.p(x, y + 1, INK).p(x + 1, y, INK).p(x + 2, y, INK).p(x + 3, y + 1, INK), sad: () => this.r(x, y, 3, 3, WH).r(x + 1, y + 1, 2, 2, INK).p(x - 1, y - 1, INK).p(x, y - 1, INK).p(x + 1, y - 2, INK).p(x + 2, y - 2, INK), shades: () => this.r(x - 2, y, 8, 1, INK).r(x - 1, y + 1, 3, 2, INK).r(x + 3, y + 1, 3, 2, INK).p(x, y + 1, "#6fe3ff") };
    e[kind](); return this }
  mouth(x, y, kind = "line") { const m = { line: () => this.r(x - 2, y, 3, 1, INK), smile: () => this.p(x - 3, y - 1, INK).r(x - 2, y, 3, 1, INK), frown: () => this.p(x - 3, y + 1, INK).r(x - 2, y, 3, 1, INK), o: () => this.r(x - 1, y - 1, 2, 3, "#8f2740"), lips: () => this.r(x - 1, y - 1, 3, 2, "#ff7a8a").r(x - 1, y + 1, 3, 1, "#dd4650"),
      teeth: () => { this.r(x - 7, y, 8, 3, "#5a1420"); for (let i = 0; i < 8; i += 2) this.p(x - 7 + i, y, WH).p(x - 6 + i, y + 2, WH) }, fangs: () => { this.r(x - 9, y, 10, 4, "#3a0d18"); for (let i = 0; i < 10; i += 3) this.r(x - 9 + i, y, 1, 2, WH).r(x - 8 + i, y + 2, 1, 2, WH) }, grin: () => { this.r(x - 6, y, 7, 2, WH); for (let i = 0; i < 7; i += 2) this.p(x - 6 + i, y + 1, "#b9c8e8") } };
    m[kind](); return this }
  whisk(x, y, c = INK, n = 2) { for (let i = 0; i < n; i++) this.path([x, y + i, x + 3, y + 3 + i * 2, x + 2, y + 6 + i * 2], c); return this }
  gill(x, y, h, c) { for (let j = 0; j < h; j++) this.p(x + (j === 0 || j === h - 1 ? 0 : 1), y + j, c); return this }
  crown(x, y, c = "#ffd76a") { this.r(x, y + 2, 7, 2, c).p(x, y, c).p(x, y + 1, c).p(x + 3, y - 1, c).r(x + 3, y, 1, 2, c).p(x + 6, y, c).p(x + 6, y + 1, c).p(x + 3, y + 2, "#dd4650").r(x, y + 3, 7, 1, dk(c, 0.25)); return this }
  star(x, y, c) { return this.p(x, y, WH).p(x - 1, y, c).p(x + 1, y, c).p(x, y - 1, c).p(x, y + 1, c) }
  bolt(x, y, c = "#ffe08a") { return this.path([x + 2, y, x, y + 3, x + 3, y + 3, x + 1, y + 7], c).p(x + 1, y + 1, c).p(x + 2, y + 4, c) }
  flush(c) { for (const [k, v] of this.d) c.px(k % this.w, Math.floor(k / this.w), v) }
}
globalThis.fishArt = (id, draw) => { const g = new Buf(48, 30); draw(g); sprite("fish_" + id, { w: 48, h: 30, outline: "#0a0d1f" }, (c) => g.flush(c)) };
globalThis.rodArt = (id, draw) => { const g = new Buf(38, 38); draw(g); sprite("rod_" + id, { w: 38, h: 38, outline: "#0a0d1f" }, (c) => g.flush(c)) };
