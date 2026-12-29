// Makes everything else drawn with Phaser's Graphics (the minigames, splashes, sparks) land on the same 3-pixel grid as the lake:
// circles, triangles and slanted lines are built from blocks instead of smooth curves.
import type PhaserNs from 'phaser';

type Graphics = PhaserNs.GameObjects.Graphics;
interface Point { x: number; y: number }
interface PxGraphics extends Graphics {
  pixelated?: boolean;
  pxPath?: [number, number, boolean][];
  pxLine?: { w: number; c: number; a: number };
  pxFill?: { c: number; a: number };
}

const Q = 3;
const snap = (v: number) => Math.round(v / Q) * Q;

export function pixelGraphics(Phaser: typeof PhaserNs) {
  const G = Phaser.GameObjects.Graphics.prototype as PxGraphics;
  if (G.pixelated) return;
  G.pixelated = true;
  const { fillStyle, lineStyle, fillRect, clear } = G;
  const rows = (g: Graphics, y0: number, y1: number, span: (y: number) => number[] | null) => { for (let y = snap(y0); y < y1; y += Q) { const s = span(y + Q / 2); if (s) { const l = snap(s[0]), r = snap(s[1]); if (r > l) fillRect.call(g, l, y, r - l, Q); } } };
  const poly = (g: Graphics, pts: Point[]) => rows(g, Math.min(...pts.map((p) => p.y)), Math.max(...pts.map((p) => p.y)), (y) => {
    const xs: number[] = [];
    pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; if ((p.y <= y) !== (q.y <= y)) xs.push(p.x + ((y - p.y) / (q.y - p.y)) * (q.x - p.x)); });
    return xs.length > 1 ? [Math.min(...xs), Math.max(...xs)] : null;
  });
  // strokes are drawn as filled blocks in the line's colour, then the fill colour is put back
  const stroke = (g: PxGraphics, draw: (width: number) => void) => { const L = g.pxLine ?? { w: Q, c: 0xffffff, a: 1 }, F = g.pxFill; fillStyle.call(g, L.c, L.a); draw(Math.max(Q, snap(L.w))); if (F) fillStyle.call(g, F.c, F.a); };
  const block = (g: Graphics, x: number, y: number, w: number) => fillRect.call(g, snap(x - w / 2), snap(y - w / 2), w, w);
  const segment = (g: Graphics, x0: number, y0: number, x1: number, y1: number, w: number) => { const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) / Q)); let last = ''; for (let i = 0; i <= n; i++) { const x = snap(x0 + ((x1 - x0) * i) / n), y = snap(y0 + ((y1 - y0) * i) / n); if (`${x},${y}` !== last) block(g, x, y, w); last = `${x},${y}`; } };

  Object.assign<PxGraphics, ThisType<PxGraphics>>(G, {
    clear() { this.pxPath = []; return clear.call(this); },
    fillStyle(c: number, a = 1) { this.pxFill = { c, a }; return fillStyle.call(this, c, a); },
    lineStyle(w: number, c: number, a = 1) { this.pxLine = { w, c, a }; return lineStyle.call(this, w, c, a); },
    fillRoundedRect(x: number, y: number, w: number, h: number) { const X = snap(x), Y = snap(y), W = snap(w), H = snap(h); if (W <= Q * 2 || H <= Q * 2) return fillRect.call(this, X, Y, Math.max(0, W), Math.max(0, H)); fillRect.call(this, X + Q, Y, W - Q * 2, H); fillRect.call(this, X, Y + Q, Q, H - Q * 2); return fillRect.call(this, X + W - Q, Y + Q, Q, H - Q * 2); },
    strokeRoundedRect(x: number, y: number, w: number, h: number) { const X = snap(x), Y = snap(y), W = snap(w), H = snap(h); stroke(this, (t) => { fillRect.call(this, X + Q, Y, W - Q * 2, t); fillRect.call(this, X + Q, Y + H - t, W - Q * 2, t); fillRect.call(this, X, Y + Q, t, H - Q * 2); fillRect.call(this, X + W - t, Y + Q, t, H - Q * 2); }); return this; },
    fillEllipse(x: number, y: number, w: number, h: number) { rows(this, y - h / 2, y + h / 2, (cy) => { const k = 1 - ((cy - y) / (h / 2)) ** 2; if (k <= 0) return null; const half = (w / 2) * Math.sqrt(k); return [x - half, x + half]; }); return this; },
    fillCircle(x: number, y: number, r: number) { return this.fillEllipse(x, y, r * 2, r * 2); },
    fillTriangle(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number) { poly(this, [{ x: x0, y: y0 }, { x: x1, y: y1 }, { x: x2, y: y2 }]); return this; },
    fillPoints(pts: Point[]) { poly(this, pts); return this; },
    strokeEllipse(x: number, y: number, w: number, h: number) { stroke(this, (t) => { const n = Math.max(12, Math.ceil((w + h) / Q)); let last = ''; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, bx = snap(x + (Math.cos(a) * w) / 2), by = snap(y + (Math.sin(a) * h) / 2); if (`${bx},${by}` !== last) block(this, bx, by, t); last = `${bx},${by}`; } }); return this; },
    strokeCircle(x: number, y: number, r: number) { return this.strokeEllipse(x, y, r * 2, r * 2); },
    beginPath() { this.pxPath = []; return this; },
    moveTo(x: number, y: number) { (this.pxPath ??= []).push([x, y, true]); return this; },
    lineTo(x: number, y: number) { (this.pxPath ??= []).push([x, y, false]); return this; },
    closePath() { const first = this.pxPath?.[0]; if (first) this.pxPath!.push([first[0], first[1], false]); return this; },
    fillPath() { if (this.pxPath?.length! > 2) poly(this, this.pxPath!.map(([x, y]) => ({ x, y }))); return this; },
    strokePath() { stroke(this, (t) => { const p = this.pxPath ?? []; for (let i = 1; i < p.length; i++) if (!p[i][2]) segment(this, p[i - 1][0], p[i - 1][1], p[i][0], p[i][1], t); }); return this; },
    lineBetween(x0: number, y0: number, x1: number, y1: number) { stroke(this, (t) => segment(this, x0, y0, x1, y1, t)); return this; },
  });
}
