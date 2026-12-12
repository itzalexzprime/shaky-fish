import { mix } from './theme.js';

// Scenery for Frozen Spikes, drawn with the same flat shapes as the other places.

// The trader's stall on the pier. contains() lets a tap on it open the shop.
export const STALL = { x: 70, y: 192, w: 130, h: 114, contains(px, py) { return px >= this.x && px <= this.x + this.w && py >= this.y && py <= this.y + this.h; } };

// Three slow ribbons in the night sky.
export function drawAurora(g, time, night) {
  const ribbons = [[0x6fe0a8, 46, 0], [0x7fc8f0, 82, 2.1], [0xc89cf0, 112, 4.3]];
  for (const [color, baseY, phase] of ribbons) {
    const top = [], bottom = [];
    for (let x = -20; x <= 980; x += 50) {
      const y = baseY + Math.sin(x / 130 + time / 2600 + phase) * 22 + Math.sin(x / 57 + time / 1700) * 6;
      const depth = 30 + Math.sin(x / 90 + time / 3100 + phase) * 16;
      top.push({ x, y });
      bottom.unshift({ x, y: y + depth });
    }
    g.fillStyle(color, 0.2 * night);
    g.fillPoints([...top, ...bottom], true);
  }
}

// Santa, from the waist up behind the counter. cx: his middle, top: the counter's top edge.
function drawSanta(g, cx, top, bob) {
  const red = 0xc8303a, dark = 0x9c222c, white = 0xfdfaf4, skin = 0xf0c9a0;
  const hy = top - 30 + bob; // the middle of his face
  // coat and arms, with white trim
  g.fillStyle(red, 1); g.fillRoundedRect(cx - 24, top - 22, 48, 26, { tl: 16, tr: 16, bl: 0, br: 0 });
  g.fillStyle(dark, 1); g.fillEllipse(cx - 24, top - 8, 14, 22); g.fillEllipse(cx + 24, top - 8, 14, 22);
  g.fillStyle(white, 1); g.fillRect(cx - 3, top - 8, 6, 10);
  // face
  g.fillStyle(skin, 1); g.fillCircle(cx, hy, 13); g.fillCircle(cx - 13, hy + 1, 3.5); g.fillCircle(cx + 13, hy + 1, 3.5);
  // fluffy beard and hair
  g.fillStyle(white, 1);
  [[-14, 8, 6], [14, 8, 6], [-9, 14, 8], [9, 14, 8], [0, 18, 9], [-14, -2, 4], [14, -2, 4]].forEach(([dx, dy, r]) => g.fillCircle(cx + dx, hy + dy, r));
  g.fillEllipse(cx - 6, hy + 7, 13, 7); g.fillEllipse(cx + 6, hy + 7, 13, 7); // moustache
  g.fillStyle(0xb5402f, 1); g.fillEllipse(cx, hy + 11, 6, 3); // a smile under it
  // eyes, brows, rosy cheeks and nose
  g.fillStyle(0x1b2b36, 1); g.fillCircle(cx - 5, hy - 2, 1.8); g.fillCircle(cx + 5, hy - 2, 1.8);
  g.fillStyle(white, 1); g.fillEllipse(cx - 5.5, hy - 6, 7, 2.5); g.fillEllipse(cx + 5.5, hy - 6, 7, 2.5);
  g.fillStyle(0xe8807a, 0.55); g.fillCircle(cx - 8, hy + 3, 3); g.fillCircle(cx + 8, hy + 3, 3);
  g.fillStyle(0xe58a78, 1); g.fillCircle(cx, hy + 2.5, 3.2);
  // hat, flopping to the right with a pompom
  g.fillStyle(red, 1);
  g.fillPoints([{ x: cx - 13, y: hy - 10 }, { x: cx - 7, y: hy - 23 }, { x: cx + 5, y: hy - 27 }, { x: cx + 17, y: hy - 21 }, { x: cx + 23, y: hy - 9 }, { x: cx + 14, y: hy - 16 }, { x: cx + 13, y: hy - 10 }], true);
  g.fillStyle(white, 1); g.fillRoundedRect(cx - 15, hy - 14, 30, 7, 3.5); g.fillCircle(cx + 23, hy - 8, 4.5);
}

const spike = (g, x, baseY, h, w, color) => {
  g.fillStyle(color, 1);
  g.fillTriangle(x - w, baseY, x, baseY - h, x + w, baseY);
  g.fillStyle(0xffffff, 0.55);
  g.fillTriangle(x - w * 0.55, baseY, x, baseY - h, x - w * 0.1, baseY);
};

// Snowy hills and a ring of tall spikes on the far shore.
export function drawSpikeShore(g, c, night) {
  g.fillStyle(c.hill2, 1);
  g.fillTriangle(240, 262, 470, 160, 720, 262);
  g.fillTriangle(600, 262, 830, 140, 1040, 262);
  g.fillStyle(c.hill1, 1);
  g.fillTriangle(-80, 270, 150, 180, 400, 270);
  g.fillTriangle(520, 270, 690, 205, 900, 270);
  const ice = mix(0xdff4ff, 0x4a6a9a, night * 0.7);
  [[40, 58, 12], [70, 98, 16], [104, 46, 10], [330, 70, 13], [356, 112, 17], [392, 52, 11], [600, 60, 11], [760, 126, 18], [794, 74, 12], [900, 104, 16], [932, 56, 11]]
    .forEach(([x, h, w]) => spike(g, x, 264, h, w, ice));
}

// The frozen surface: cracks in the ice and a few spikes standing in the lake, clear of where the line lands.
export function drawSpikes(g, c, night) {
  g.lineStyle(2, 0xffffff, 0.35);
  [[470, 300, 520, 330, 505, 372], [520, 330, 580, 322], [900, 300, 862, 332, 912, 356], [430, 420, 486, 446, 470, 478]].forEach((pts) => {
    g.beginPath(); g.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
    g.strokePath();
  });
  const ice = mix(0xeaf8ff, 0x5a7aaa, night * 0.6);
  [[500, 340, 46, 10], [516, 346, 30, 8], [916, 330, 62, 13], [940, 340, 36, 9], [905, 470, 50, 12], [28, 470, 72, 15], [56, 480, 40, 10]].forEach(([x, y, h, w]) => {
    g.fillStyle(0xffffff, 0.8); g.fillEllipse(x, y, w * 3, w * 0.8);
    spike(g, x, y, h, w, ice);
  });
  // snow drifts on the near bank
  g.fillStyle(mix(0xffffff, c.bank, night), 1);
  [[120, 500, 190], [360, 516, 230], [640, 498, 200], [860, 512, 220]].forEach(([x, y, w]) => g.fillEllipse(x, y, w, 34));
}

export function drawStall(g, time, night) {
  const x = STALL.x, w = STALL.w, roof = 196, top = 280; // the awning's top edge and the counter's top edge
  g.fillStyle(0x5e4636, 1); g.fillRect(x + 8, roof + 14, 6, 96); g.fillRect(x + w - 14, roof + 14, 6, 96);
  drawSanta(g, x + 60, top, Math.sin(time / 700) * 1.2);
  // counter, then his mittens resting on it
  g.fillStyle(0x8a6a52, 1); g.fillRect(x, top, w, 26);
  g.fillStyle(0x6b4a36, 1); g.fillRect(x, top, w, 5);
  g.fillStyle(0xfdfaf4, 1); g.fillRoundedRect(x + 29, top - 6, 13, 6, 3); g.fillRoundedRect(x + 78, top - 6, 13, 6, 3);
  g.fillStyle(0x2f6a45, 1); g.fillCircle(x + 35, top + 1, 5.5); g.fillCircle(x + 85, top + 1, 5.5);
  // striped awning, high enough to leave his hat clear
  const stripe = (w + 12) / 6;
  for (let i = 0; i < 6; i++) {
    g.fillStyle(i % 2 ? 0xf4efe6 : 0xb5402f, 1);
    g.fillRect(x - 6 + i * stripe, roof, stripe, 12);
    g.fillCircle(x - 6 + (i + 0.5) * stripe, roof + 12, stripe / 4);
  }
  g.fillStyle(0xffffff, 0.96); g.fillRoundedRect(x - 8, roof - 5, w + 16, 8, 4); // snow on the roof
  // a lantern that warms up at night
  g.fillStyle(0xf2b84b, 0.25 + 0.3 * night); g.fillCircle(x + w - 22, top - 12, 13);
  g.fillStyle(0xf2b84b, 1); g.fillRect(x + w - 26, top - 18, 8, 11);
}
