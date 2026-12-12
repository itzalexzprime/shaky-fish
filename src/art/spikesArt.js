import { mix } from './theme.js';

// Scenery for Frozen Spikes, drawn with the same flat shapes as the other places.

// The trader's stall on the pier. contains() lets a tap on it open the shop.
export const STALL = { x: 70, y: 214, w: 130, h: 92, contains(px, py) { return px >= this.x && px <= this.x + this.w && py >= this.y && py <= this.y + this.h; } };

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
  const { x, y, w } = STALL;
  g.fillStyle(0x5e4636, 1); g.fillRect(x + 8, y + 22, 6, 70); g.fillRect(x + w - 14, y + 22, 6, 70);
  // the trader: fur-trimmed hat and white beard
  const bob = Math.sin(time / 700) * 1.5;
  g.fillStyle(0xf0c9a0, 1); g.fillCircle(x + 64, y + 44 + bob, 11);
  g.fillStyle(0xf4efe6, 1); g.fillTriangle(x + 53, y + 46 + bob, x + 75, y + 46 + bob, x + 64, y + 68 + bob);
  g.fillStyle(0xc8303a, 1); g.fillTriangle(x + 52, y + 38 + bob, x + 64, y + 20 + bob, x + 80, y + 40 + bob);
  g.fillStyle(0xf4efe6, 1); g.fillRect(x + 52, y + 35 + bob, 25, 5);
  g.fillStyle(0x1b2b36, 1); g.fillCircle(x + 60, y + 43 + bob, 1.6); g.fillCircle(x + 69, y + 43 + bob, 1.6);
  // counter and striped awning
  g.fillStyle(0x8a6a52, 1); g.fillRect(x, y + 66, w, 26);
  g.fillStyle(0x6b4a36, 1); g.fillRect(x, y + 66, w, 5);
  for (let i = 0; i < 6; i++) {
    g.fillStyle(i % 2 ? 0xf4efe6 : 0xb5402f, 1);
    g.fillRect(x - 6 + i * ((w + 12) / 6), y + 8, (w + 12) / 6, 16);
    g.fillCircle(x - 6 + (i + 0.5) * ((w + 12) / 6), y + 24, (w + 12) / 12);
  }
  // a lantern that warms up at night
  g.fillStyle(0xf2b84b, 0.25 + 0.3 * night); g.fillCircle(x + w - 24, y + 52, 13);
  g.fillStyle(0xf2b84b, 1); g.fillRect(x + w - 28, y + 46, 8, 11);
}
