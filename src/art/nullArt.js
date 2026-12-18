// Scenery for the NULL biome, drawn with the same flat shapes as the other places.
// The look: a void sky with a dead sun, stacks of blocks that should not be floating, sliding glitch bars,
// and a Trader whose stall is the only thing that seems finished.
const MAGENTA = 0xf040c8, CYAN = 0x3af0e8, VOID = 0x0a0a14;

// The Trader's stall on the pier. contains() lets a tap on it open the shop.
export const NULL_STALL = { x: 70, y: 192, w: 130, h: 114, contains(px, py) { return px >= this.x && px <= this.x + this.w && py >= this.y && py <= this.y + this.h; } };

// A cheap repeatable hash so the same bars glitch in the same places from frame to frame.
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// Sky: a dark cut with a ghosted sun and a few bars that slide sideways in jumps.
export function drawNullSky(g, time) {
  g.fillStyle(0x15102a, 1); g.fillRect(0, 0, 960, 130);
  g.fillStyle(0x0d0b1e, 1); g.fillRect(0, 130, 960, 150);
  // the sun: a black disc with its colours slipped out of place
  g.fillStyle(MAGENTA, 0.5); g.fillCircle(224, 100, 46);
  g.fillStyle(CYAN, 0.5); g.fillCircle(212, 96, 46);
  g.fillStyle(VOID, 1); g.fillCircle(218, 98, 44);
  // bars that jump: each one holds for a moment, then lands somewhere else
  const step = Math.floor(time / 380);
  for (let i = 0; i < 9; i++) {
    const r = hash(i * 7.3 + step * (i % 3 === 0 ? 1 : 0.2));
    const y = 14 + hash(i * 3.1 + Math.floor(step / 3)) * 230;
    const x = r * 960 - 80;
    g.fillStyle(i % 2 ? MAGENTA : CYAN, 0.16 + 0.1 * hash(i + step));
    g.fillRect(x, y, 140 + hash(i * 5.7) * 260, 4 + (i % 3) * 3);
  }
}

// The far shore: broken blocks standing at different heights, a few floating loose.
export function drawNullShore(g, time) {
  const blocks = [[-20, 220, 120, 50], [90, 236, 80, 34], [210, 210, 60, 60], [520, 226, 110, 44], [650, 200, 70, 70], [770, 232, 100, 38], [880, 214, 90, 56]];
  blocks.forEach(([x, y, w, h], i) => {
    g.fillStyle(0x0b0916, 1); g.fillRect(x + 5, y + 5, w, h + 40);
    g.fillStyle(0x201a3c, 1); g.fillRect(x, y, w, h + 40);
    g.fillStyle(i % 2 ? CYAN : MAGENTA, 0.5); g.fillRect(x, y, w, 3); // the lit edge
    g.fillStyle(VOID, 0.6); g.fillRect(x + w * 0.2, y + h * 0.2, w * 0.18, h * 0.5);
  });
  // blocks that drift up and down, out of reach
  for (let i = 0; i < 6; i++) {
    const x = 300 + i * 82 + hash(i) * 30;
    const y = 120 + Math.sin(time / 1500 + i * 1.9) * 12 + (i % 3) * 22;
    g.fillStyle(i % 2 ? 0x2a2150 : 0x1a1438, 1); g.fillRect(x, y, 26 + (i % 3) * 8, 14 + (i % 2) * 8);
    g.fillStyle(i % 2 ? CYAN : MAGENTA, 0.6); g.fillRect(x, y, 26 + (i % 3) * 8, 2);
  }
}

// Sliding bars on the water. Called after the lake is painted so they sit on top of it.
export function drawNullWater(g, time) {
  const step = Math.floor(time / 260);
  for (let i = 0; i < 10; i++) {
    const y = 290 + hash(i * 2.7 + Math.floor(step / 4)) * 220;
    const x = hash(i * 9.1 + step * (i % 2 ? 0.5 : 0.25)) * 1000 - 80;
    g.fillStyle(i % 3 === 0 ? MAGENTA : CYAN, 0.1 + 0.12 * hash(i + step));
    g.fillRect(x, y, 80 + hash(i * 4.4) * 240, 3 + (i % 2) * 2);
  }
  g.fillStyle(0xffffff, 0.05);
  for (let y = 280; y < 540; y += 6) g.fillRect(0, y, 960, 1); // faint scanlines
}

// The Trader: a hooded shape with two lit eyes behind a counter. cx: the middle, top: the counter's top edge.
function drawTrader(g, cx, top, bob) {
  g.fillStyle(0x15102a, 1); g.fillRoundedRect(cx - 28, top - 62 + bob, 56, 66, { tl: 28, tr: 28, bl: 0, br: 0 });
  g.fillStyle(0x07060e, 1); g.fillEllipse(cx, top - 38 + bob, 34, 38);
  g.fillStyle(CYAN, 1); g.fillRect(cx - 12, top - 42 + bob, 8, 5); g.fillRect(cx + 4, top - 42 + bob, 8, 5);
  g.fillStyle(MAGENTA, 0.5); g.fillRect(cx - 14, top - 41 + bob, 8, 5); // the eyes are a pixel out of line
}

export function drawNullStall(g, time) {
  const x = NULL_STALL.x, w = NULL_STALL.w, roof = 196, top = 280;
  g.fillStyle(0x201a3c, 1); g.fillRect(x + 8, roof + 14, 6, 96); g.fillRect(x + w - 14, roof + 14, 6, 96);
  drawTrader(g, x + 60, top, Math.sin(time / 700) * 1.2);
  g.fillStyle(0x2a2150, 1); g.fillRect(x, top, w, 26);
  g.fillStyle(CYAN, 0.8); g.fillRect(x, top, w, 3);
  // a counter with something on it that is not quite an object
  g.fillStyle(MAGENTA, 0.9); g.fillRect(x + 28, top - 8, 14, 8);
  g.fillStyle(CYAN, 0.9); g.fillRect(x + 82, top - 5, 18, 5);
  // the sign, built from blocks so it reads as "N" in a glitchy way
  g.fillStyle(0x0b0916, 1); g.fillRect(x - 6, roof - 6, w + 12, 24);
  g.fillStyle(0x15102a, 1); g.fillRect(x - 6, roof - 6, w + 12, 4);
  const flick = Math.floor(time / 140) % 9 === 0 ? 0.35 : 1;
  g.fillStyle(MAGENTA, 0.8 * flick); g.fillRect(x + 6, roof + 1, 5, 14); g.fillRect(x + 16, roof + 1, 5, 14); g.fillRect(x + 8, roof + 3, 11, 4);
  g.fillStyle(CYAN, flick); g.fillRect(x + 4, roof + 1, 5, 14); g.fillRect(x + 14, roof + 1, 5, 14); g.fillRect(x + 6, roof + 3, 11, 4);
  g.fillStyle(CYAN, 0.9 * flick); for (let i = 0; i < 6; i++) g.fillRect(x + 34 + i * 14, roof + (i % 2 ? 3 : 8), 9, 4); // the rest of the sign is only static
}
