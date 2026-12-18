import { mix } from './theme.js';
import { boatById } from '../data/boats.js';
import { drawAurora, drawSpikeShore, drawSpikes, drawStall } from './spikesArt.js';
import { drawNullSky, drawNullShore, drawNullWater, drawNullStall } from './nullArt.js';

export const W = 960;
export const H = 540;

// Where things sit on the water. Other scenes read these.
export const LAKE = {
  horizon: 250,
  pierY: 306,
  pierEnd: 410,
  rodBase: { x: 398, y: 288 },
  rodTip: { x: 478, y: 214 },
  water: { x1: 540, x2: 880, y1: 345, y2: 440 },
};

// ---------- palettes: one per place, bent by season and by night ----------
const DAY = {
  shore: { sky: 0xe9e4d4, hill1: 0x9bb86b, hill2: 0x7c9c5a, lake1: 0x3f7f8c, lake2: 0x2e6577, lake3: 0x1f3b4d, bank: 0x9bb86b, pier: 0x6b4a36, pierDark: 0x4a3326, cloud: 0xffffff, leaf: 0x5f9a3e },
  frost: { sky: 0xe3edf2, hill1: 0xcfdde4, hill2: 0xa9bccb, lake1: 0x6fb0c8, lake2: 0x4f8fae, lake3: 0x2e5f7e, bank: 0xe3ecef, pier: 0x8a6a52, pierDark: 0x5e4636, cloud: 0xf6f9fb, leaf: 0x3f6a5a },
  murk: { sky: 0xc5cbab, hill1: 0x6b7a4a, hill2: 0x55663c, lake1: 0x56764a, lake2: 0x3f5d3d, lake3: 0x2a4030, bank: 0x58673a, pier: 0x5a4a38, pierDark: 0x3d3226, cloud: 0xaab09a, leaf: 0x4f6a35 },
  // v4a
  rainbow: { sky: 0xf3e8f8, hill1: 0xf8d8e8, hill2: 0xd8e8f8, lake1: 0x9fd0f0, lake2: 0x7ab0e0, lake3: 0x5a86c0, bank: 0xfdf4ff, pier: 0xd8c8b0, pierDark: 0xa89880, cloud: 0xffffff, leaf: 0xf0a8c0 },
  olymp: { sky: 0xe0ecf8, hill1: 0xe8e4dc, hill2: 0xc8c4bc, lake1: 0x4a90c0, lake2: 0x3470a0, lake3: 0x24507a, bank: 0xeee8de, pier: 0xd8d0c0, pierDark: 0xa89f8c, cloud: 0xf4f6fa, leaf: 0x8a9a4a },
  forge: { sky: 0xe8c8b0, hill1: 0x6a4a40, hill2: 0x4a3028, lake1: 0xd8643a, lake2: 0xa8442a, lake3: 0x6a2a1c, bank: 0x5a403a, pier: 0x3a2a26, pierDark: 0x241a18, cloud: 0xb89888, leaf: 0xe8a040 },
  helios: { sky: 0xfdf0c0, hill1: 0xd8c860, hill2: 0xb8a840, lake1: 0x60b8a0, lake2: 0x409880, lake3: 0x2a6a5a, bank: 0xe8d880, pier: 0xb89a50, pierDark: 0x806a30, cloud: 0xfffbe8, leaf: 0xf0b030 },
  underworld: { sky: 0x9a98a8, hill1: 0x4a4a5a, hill2: 0x34343f, lake1: 0x4a6a78, lake2: 0x34505e, lake3: 0x223441, bank: 0x40404c, pier: 0x4a4036, pierDark: 0x2e2822, cloud: 0x7a7888, leaf: 0x6a8a9a },
  palace: { sky: 0xd0f0f0, hill1: 0xf0e4e0, hill2: 0xc8dce0, lake1: 0x3fc0c8, lake2: 0x2a98b0, lake3: 0x1a6a88, bank: 0xf4ece8, pier: 0xe8dcd0, pierDark: 0xb0a498, cloud: 0xf0fcfc, leaf: 0xe88aa0 },
  abyss: { sky: 0x0a2a4a, hill1: 0x14385a, hill2: 0x0c2a46, lake1: 0x0f3a62, lake2: 0x0a2a4c, lake3: 0x061c36, bank: 0x1a4a6a, pier: 0x4a5a68, pierDark: 0x2a3a48, cloud: 0x1a4a70, leaf: 0x3ac8b0 },
  depths: { sky: 0x08142a, hill1: 0x12203c, hill2: 0x0a1630, lake1: 0x0c2040, lake2: 0x081832, lake3: 0x040e22, bank: 0x2a1a3a, pier: 0x3a3a52, pierDark: 0x20203a, cloud: 0x14284a, leaf: 0xe8508a },
  spikes: { sky: 0xcfe0ee, hill1: 0xdce9f2, hill2: 0xa8c0d8, lake1: 0x8fc4dc, lake2: 0x6aa4c4, lake3: 0x45789c, bank: 0xeef6fa, pier: 0x8a6a52, pierDark: 0x5e4636, cloud: 0xe8eef4, leaf: 0x3f6a5a },
  null: { sky: 0x15102a, hill1: 0x201a3c, hill2: 0x15102a, lake1: 0x1a1a4a, lake2: 0x12123a, lake3: 0x0a0a24, bank: 0x1c1636, pier: 0x2a2150, pierDark: 0x15102a, cloud: 0x2a2150, leaf: 0x3af0e8 },
  owl: { sky: 0x2a2a5a, hill1: 0x3a3a6e, hill2: 0x2a2a58, lake1: 0x3a4a8a, lake2: 0x2a3a74, lake3: 0x1a2658, bank: 0x4a4a7e, pier: 0x6a5a7a, pierDark: 0x3e3454, cloud: 0x5a5a90, leaf: 0xf2e06a },
};
const SEASON = {
  shore: {
    spring: { hill1: 0xa5cf72, hill2: 0x84b05f, bank: 0xa5cf72, leaf: 0xf0a8c0 },
    summer: { hill1: 0x93bf5c, hill2: 0x74a14c, bank: 0x8fbd58, leaf: 0x5f9a3e },
    autumn: { hill1: 0xd08a3c, hill2: 0xb06a2c, bank: 0xc78a42, leaf: 0xd9722e },
    winter: { hill1: 0xeef3f4, hill2: 0xd5dfe3, bank: 0xe3ecef, leaf: 0xffffff },
  },
  frost: {
    spring: { hill1: 0xb4cdd0, hill2: 0x8fb0b8, bank: 0xcfe0e6 },
    summer: { hill1: 0x9cc2b4, hill2: 0x7ca69a, bank: 0xc2dad4 },
    autumn: { hill1: 0xc3c9b4, hill2: 0xa0ad9f, bank: 0xd3dcd6 },
    winter: {},
  },
  murk: {
    spring: { hill1: 0x7a9a4c, hill2: 0x5f8040, bank: 0x6a8a42, leaf: 0x7aa03c },
    summer: { hill1: 0x5a7a3a, hill2: 0x486632, bank: 0x4f6e34, leaf: 0x4f6a35 },
    autumn: { hill1: 0x8a7440, hill2: 0x6a5a34, bank: 0x80683a, leaf: 0xa8742e },
    winter: { hill1: 0x7c8878, hill2: 0x66726a, bank: 0x8a9488, leaf: 0x8a9488 },
  },
};
const NIGHT_SKY = { shore: 0x1b2748, frost: 0x16294a, murk: 0x131d22, rainbow: 0x2a2858, olymp: 0x1a2650, forge: 0x2a1614, helios: 0x2a2240, underworld: 0x0e0e18, palace: 0x0e3048, abyss: 0x041428, depths: 0x040a18, owl: 0x14143a, spikes: 0x0c1c3a, null: 0x15102a };
const NIGHT_TINT = { shore: 0x16223f, frost: 0x12254a, murk: 0x0f1a1d, rainbow: 0x241f50, olymp: 0x16204a, forge: 0x24100e, helios: 0x221c38, underworld: 0x0a0a12, palace: 0x0a2840, abyss: 0x03101e, depths: 0x030814, owl: 0x10102e, spikes: 0x10224a, null: 0x15102a };

export function palette(location, season, nightness) {
  const day = { ...DAY[location], ...(SEASON[location]?.[season] ?? {}) };
  const out = {};
  for (const k of Object.keys(day)) {
    const night = k === 'sky' ? NIGHT_SKY[location] : mix(day[k], NIGHT_TINT[location], k === 'cloud' ? 0.6 : 0.72);
    out[k] = mix(day[k], night, nightness);
  }
  return out;
}

// Flat shape with a hard offset shadow, like cut paper.
function paper(g, color, draw, dx = 4, dy = 5) {
  g.fillStyle(0x0b1a24, 0.22);
  draw(dx, dy);
  g.fillStyle(color, 1);
  draw(0, 0);
}

function wavePath(g, baseY, amp, len, phase, oy = 0) {
  g.beginPath();
  g.moveTo(-10, H + 10);
  g.lineTo(-10, baseY + oy);
  for (let x = -10; x <= W + 10; x += 12) g.lineTo(x, baseY + oy + Math.sin(x / len + phase) * amp);
  g.lineTo(W + 10, H + 10);
  g.closePath();
}

const STARS = Array.from({ length: 46 }, (_, i) => ({ x: (i * 211) % W, y: 8 + ((i * 97) % 200), r: 1 + (i % 3) * 0.7 }));

function pine(g, x, y, h, color, snow) {
  const w = h * 0.42;
  g.fillStyle(0x3a2a22, 1); g.fillRect(x - 3, y - h * 0.15, 6, h * 0.18);
  g.fillStyle(color, 1);
  for (let i = 0; i < 3; i++) {
    const top = y - h + i * h * 0.26;
    const wid = w * (0.55 + i * 0.28);
    g.fillTriangle(x, top, x - wid, top + h * 0.42, x + wid, top + h * 0.42);
  }
  if (snow) {
    g.fillStyle(0xffffff, 0.95);
    for (let i = 0; i < 3; i++) {
      const top = y - h + i * h * 0.26;
      const wid = w * (0.55 + i * 0.28);
      g.fillTriangle(x, top, x - wid * 0.55, top + h * 0.2, x + wid * 0.55, top + h * 0.2);
    }
  }
}

function deadTree(g, x, y, h, color, mossColor, time) {
  g.fillStyle(color, 1);
  g.fillTriangle(x - 7, y, x + 7, y, x + 2, y - h);
  const branches = [[-0.55, 38, -1], [-0.7, 30, 1], [-0.35, 26, -1]];
  g.lineStyle(4, color, 1);
  branches.forEach(([k, len, side]) => {
    const by = y + h * k;
    g.beginPath(); g.moveTo(x, by); g.lineTo(x + side * len, by - 16); g.lineTo(x + side * (len + 14), by - 12); g.strokePath();
    g.fillStyle(mossColor, 0.8);
    for (let i = 0; i < 3; i++) g.fillRect(x + side * (len * (0.4 + i * 0.28)), by - 14 + i * 2, 3, 20 + Math.sin(time / 900 + x + i) * 3 + i * 6);
  });
}

// ---------- the scene ----------
// env: { location, season, nightness, weather }
// Captain Brine's submarine: a small yellow deck the angler stands on.
function drawSubmarine(g, time) {
  const py = LAKE.pierY, bob = Math.sin(time / 900) * 1.5;
  g.fillStyle(0x020a14, 0.35); g.fillEllipse(190, py + 60 + bob, 420, 40);
  g.fillStyle(0xb88a1c, 1); g.fillRoundedRect(-30, py + 4 + bob, 430, 62, 28);
  g.fillStyle(0xf2b84b, 1); g.fillRoundedRect(-30, py + bob, 430, 52, 26);
  g.fillStyle(0xf2b84b, 1); g.fillRoundedRect(250, py - 40 + bob, 74, 46, 10);
  g.fillStyle(0xb88a1c, 1); g.fillRect(284, py - 56 + bob, 6, 18); g.fillRect(284, py - 56 + bob, 22, 5);
  g.fillStyle(0x2a3a48, 1); for (const x of [60, 130, 200]) g.fillCircle(x, py + 28 + bob, 12);
  g.fillStyle(0x9bd8f0, 0.9); for (const x of [60, 130, 200]) g.fillCircle(x, py + 28 + bob, 8);
  g.fillStyle(0x9bd8f0, 0.9); g.fillCircle(287, py - 17 + bob, 9);
  g.fillStyle(0xb88a1c, 1); g.fillRect(-10, py - 2 + bob, 200, 4);
}

export function drawLake(g, time, env) {
  const { location: loc, season, nightness: n, weather } = env;
  const deepWater = loc === 'abyss' || loc === 'depths';
  const c = palette(loc, season, n);
  g.clear();

  g.fillStyle(c.sky, 1);
  g.fillRect(0, 0, W, LAKE.horizon + 20);
  if (loc === 'null') drawNullSky(g, time);

  if (n > 0.05) {
    g.fillStyle(0xede9e0, n * (loc === 'murk' ? 0.5 : 1));
    STARS.forEach((s, i) => g.fillCircle(s.x, s.y, s.r * (0.8 + 0.2 * Math.sin(time / 600 + i))));
  }

  if (loc === 'spikes' && n > 0.05) drawAurora(g, time, n);

  // sun and moon, dimmer when it is overcast
  const cover = deepWater || loc === 'null' ? 0 : weather === 'clear' || weather === 'rainbow' ? 1 : weather === 'fog' ? 0.45 : 0.3;
  const sunPos = loc === 'frost' ? [700, 118, 36] : loc === 'murk' ? [480, 104, 40] : [220, 94, 44];
  const moonPos = loc === 'frost' ? [250, 86, 32] : loc === 'murk' ? [480, 96, 34] : [720, 80, 34];
  const sunA = (1 - n) * cover;
  if (sunA > 0.02) {
    g.fillStyle(0x0b1a24, 0.12 * sunA); g.fillCircle(sunPos[0] + 4, sunPos[1] + 4, sunPos[2]);
    g.fillStyle(loc === 'murk' ? 0xe8e0a0 : 0xf2b84b, sunA); g.fillCircle(sunPos[0], sunPos[1], sunPos[2]);
  }
  if (n * cover > 0.02) {
    const a = n * cover;
    g.fillStyle(0x0b1a24, 0.25 * a); g.fillCircle(moonPos[0] + 4, moonPos[1] + 4, moonPos[2]);
    g.fillStyle(0xede9e0, a); g.fillCircle(moonPos[0], moonPos[1], moonPos[2]);
    g.fillStyle(0xcfc9b8, a); g.fillCircle(moonPos[0] - 10, moonPos[1] - 6, 6); g.fillCircle(moonPos[0] + 10, moonPos[1] + 12, 8);
  }

  // a rainbow arcs over the water while the weather is Rainbow
  if (weather === 'rainbow') {
    const bands = [0xe9604a, 0xf29a4a, 0xf2d24a, 0x6ac06a, 0x4aa8e0, 0x4a68d0, 0x9a60c8];
    bands.forEach((col, i) => { g.lineStyle(9, col, 0.8 * (1 - n * 0.4)); g.beginPath(); g.arc(480, 300, 330 - i * 9, Math.PI, Math.PI * 2, false); g.strokePath(); });
  }

  // clouds, thicker in bad weather
  const heavy = weather === 'storm' ? 0x59647a : weather === 'rain' ? 0x8e99a6 : weather === 'fog' ? 0xc8cdd0 : c.cloud;
  const cloudCol = mix(c.cloud, heavy, weather === 'clear' || weather === 'snow' || weather === 'rainbow' ? 0 : 1 - n * 0.4);
  const count = deepWater || loc === 'null' ? 0 : weather === 'clear' || weather === 'rainbow' ? 3 : 6;
  const drift = (time / (weather === 'storm' ? 40 : 90)) % (W + 300);
  for (let i = 0; i < count; i++) {
    const x = ((((i * 0.37) % 1) * (W + 300) + drift) % (W + 300)) - 150;
    const y = 44 + ((i * 53) % 110);
    const s = 1 - (i % 3) * 0.2;
    paper(g, cloudCol, (dx, dy) => {
      g.fillEllipse(x + dx, y + dy, 130 * s, 36 * s);
      g.fillEllipse(x - 28 * s + dx, y - 12 * s + dy, 70 * s, 34 * s);
      g.fillEllipse(x + 24 * s + dx, y - 16 * s + dy, 64 * s, 36 * s);
    }, 3, 4);
  }

  // night events: a red sky and moon for the Blood Moon, shooting stars for a Meteor Shower
  if (env.event?.id === 'bloodmoon' && n > 0.05) {
    g.fillStyle(0x8a0a1a, 0.34 * n); g.fillRect(0, 0, W, LAKE.horizon + 20);
    g.fillStyle(0xc81c28, 0.9 * n); g.fillCircle(moonPos[0], moonPos[1], moonPos[2] + 4);
    g.fillStyle(0xe85a4a, 0.5 * n); g.fillCircle(moonPos[0] - 8, moonPos[1] - 6, moonPos[2] * 0.6);
  }
  if (env.event?.id === 'meteor' && n > 0.05) {
    for (let i = 0; i < 6; i++) {
      const p = (time / 2200 + i * 0.37) % 1;
      const x = 80 + ((i * 163) % (W - 160)) - p * 160, y = 14 + p * 190;
      g.lineStyle(3, 0xfff2c0, (1 - p) * n); g.beginPath(); g.moveTo(x, y); g.lineTo(x + 46, y - 30); g.strokePath();
      g.fillStyle(0xffffff, (1 - p) * n); g.fillCircle(x, y, 3);
    }
  }

  // hills / mountains
  if (loc === 'spikes') {
    drawSpikeShore(g, c, n);
  } else if (loc === 'null') {
    drawNullShore(g, time);
  } else if (loc === 'frost') {
    paper(g, c.hill2, (dx, dy) => {
      g.fillTriangle(380 + dx, 262 + dy, 560 + dx, 120 + dy, 760 + dx, 262 + dy);
      g.fillTriangle(640 + dx, 262 + dy, 820 + dx, 150 + dy, 1020 + dx, 262 + dy);
    });
    g.fillStyle(0xffffff, 0.95);
    g.fillTriangle(560, 120, 520, 160, 600, 160); g.fillTriangle(820, 150, 788, 182, 852, 182);
    paper(g, c.hill1, (dx, dy) => {
      g.fillTriangle(-60 + dx, 270 + dy, 170 + dx, 160 + dy, 420 + dx, 270 + dy);
      g.fillTriangle(560 + dx, 270 + dy, 700 + dx, 205 + dy, 900 + dx, 270 + dy);
    });
    g.fillStyle(0xffffff, 0.95); g.fillTriangle(170, 160, 138, 190, 202, 190);
    const snowy = season === 'winter' || weather === 'snow';
    [[60, 262, 56], [100, 266, 70], [140, 262, 50], [610, 262, 46], [650, 266, 60], [700, 262, 44], [250, 266, 52]].forEach(([x, y, h]) => pine(g, x, y, h, c.leaf, snowy));
  } else if (loc === 'murk') {
    paper(g, c.hill2, (dx, dy) => {
      g.fillTriangle(260 + dx, 262 + dy, 460 + dx, 190 + dy, 700 + dx, 262 + dy);
      g.fillTriangle(620 + dx, 262 + dy, 840 + dx, 176 + dy, 1060 + dx, 262 + dy);
    });
    paper(g, c.hill1, (dx, dy) => {
      g.fillTriangle(-80 + dx, 270 + dy, 120 + dx, 200 + dy, 340 + dx, 270 + dy);
      g.fillTriangle(480 + dx, 270 + dy, 680 + dx, 222 + dy, 900 + dx, 270 + dy);
    });
    [[90, 262, 110], [330, 266, 90], [600, 264, 100], [860, 266, 120]].forEach(([x, y, h]) => deadTree(g, x, y, h, mix(c.hill2, 0x1a1a14, 0.55), c.leaf, time));
  } else if (deepWater) {
    // sea floor rocks, and a few glowing vents or lamps
    paper(g, c.hill2, (dx, dy) => {
      g.fillTriangle(240 + dx, 262 + dy, 380 + dx, 150 + dy, 520 + dx, 262 + dy);
      g.fillTriangle(560 + dx, 262 + dy, 740 + dx, 130 + dy, 960 + dx, 262 + dy);
    });
    paper(g, c.hill1, (dx, dy) => {
      g.fillTriangle(-60 + dx, 270 + dy, 120 + dx, 190 + dy, 330 + dx, 270 + dy);
      g.fillTriangle(660 + dx, 270 + dy, 880 + dx, 210 + dy, 1100 + dx, 270 + dy);
    });
    [[150, 236], [430, 250], [790, 226], [880, 244]].forEach(([x, y], i) => {
      const pulse = 0.55 + 0.35 * Math.sin(time / 600 + i * 1.7);
      g.fillStyle(c.leaf, 0.22 * pulse); g.fillCircle(x, y, 20);
      g.fillStyle(c.leaf, 0.9 * pulse); g.fillCircle(x, y, 6);
    });
  } else {
    paper(g, c.hill2, (dx, dy) => {
      g.fillTriangle(560 + dx, 260 + dy, 780 + dx, 160 + dy, 1000 + dx, 260 + dy);
      g.fillTriangle(300 + dx, 260 + dy, 470 + dx, 190 + dy, 640 + dx, 260 + dy);
    });
    paper(g, c.hill1, (dx, dy) => {
      g.fillTriangle(-60 + dx, 270 + dy, 160 + dx, 175 + dy, 400 + dx, 270 + dy);
      g.fillTriangle(640 + dx, 270 + dy, 860 + dx, 200 + dy, 1100 + dx, 270 + dy);
    });
    // trees on the hills, bare in winter
    [[120, 232], [168, 218], [214, 240], [740, 226], [790, 214], [836, 236], [888, 244]].forEach(([x, y], i) => {
      g.fillStyle(0x5a4030, 1); g.fillRect(x - 2, y, 4, 18);
      g.fillStyle(season === 'winter' ? 0xffffff : c.leaf, season === 'winter' ? 0.9 : 1); g.fillCircle(x, y - 2, 11 + (i % 3) * 2);
    });
  }

  // water in three paper strips
  [[LAKE.horizon, c.lake1, 3, 60, 0], [326, c.lake2, 4, 70, 1.7], [410, c.lake3, 5, 80, 3.1]].forEach(([y, col, amp, len, ph], i) => {
    g.fillStyle(0x0b1a24, 0.25);
    wavePath(g, y, amp, len, time / 900 + ph, -4);
    g.fillPath();
    g.fillStyle(col, 1);
    wavePath(g, y, amp, len, time / 900 + ph + i, 0);
    g.fillPath();
  });

  g.fillStyle(0xffffff, 0.16 + 0.1 * n);
  for (let i = 0; i < 9; i++) {
    const gx = (i * 137 + time / 40) % (W + 60);
    g.fillRect(gx - 20, 280 + ((i * 53) % 150), 26 + (i % 3) * 10, 3);
  }
  if (loc === 'null') drawNullWater(g, time);

  if (loc === 'frost') {
    // drifting ice floes
    for (let i = 0; i < 4; i++) {
      const x = ((i * 290 + time / 70) % (W + 200)) - 100;
      const y = 300 + i * 34;
      paper(g, mix(0xf2fbff, c.lake1, n * 0.4), (dx, dy) => {
        g.fillPoints([{ x: x - 40 + dx, y: y + dy }, { x: x - 22 + dx, y: y - 9 + dy }, { x: x + 30 + dx, y: y - 6 + dy }, { x: x + 44 + dx, y: y + 4 + dy }, { x: x + 10 + dx, y: y + 10 + dy }], true);
      }, 3, 4);
    }
  } else if (loc === 'murk') {
    // lily pads
    [[600, 372], [680, 400], [760, 366], [830, 420], [560, 424], [900, 380]].forEach(([x, y], i) => {
      const bob = Math.sin(time / 800 + i) * 1.5;
      g.fillStyle(0x0b1a24, 0.25); g.fillEllipse(x + 3, y + 4 + bob, 40, 14);
      g.fillStyle(mix(0x6a9a3a, c.lake3, n * 0.6), 1); g.fillEllipse(x, y + bob, 40, 14);
      g.fillStyle(c.lake2, 1); g.fillTriangle(x, y + bob, x + 8, y - 6 + bob, x + 14, y + bob);
      if (i % 2 === 0) { g.fillStyle(0xf4b8d0, 1); g.fillCircle(x - 8, y - 5 + bob, 4); }
    });
  }

  if (loc === 'spikes') drawSpikes(g, c, n); // behind the pier or boat

  if (env.zone === 'far') drawBoat(g, time, c, env);
  else if (deepWater) drawSubmarine(g, time);
  else {
    // pier: planks, rail and posts
    const py = LAKE.pierY;
    g.fillStyle(0x0b1a24, 0.28); g.fillRect(-5, py + 6, LAKE.pierEnd + 14, 16);
    g.fillStyle(c.pierDark, 1);
    for (const px of [30, 130, 230, 330, 396]) g.fillRect(px, py + 14, 12, 82);
    g.fillStyle(c.pier, 1); g.fillRect(-10, py, LAKE.pierEnd + 10, 16);
    g.fillStyle(c.pierDark, 0.7);
    for (let x = 22; x < LAKE.pierEnd; x += 46) g.fillRect(x, py, 3, 16);
    g.fillStyle(c.pierDark, 1); g.fillRect(-10, py - 38, 6, 38); g.fillRect(120, py - 38, 6, 38); g.fillRect(250, py - 38, 6, 38);
    g.fillRect(-10, py - 38, 270, 5);
    if (season === 'winter' || loc === 'frost' || weather === 'snow') {
      g.fillStyle(0xffffff, 0.95);
      g.fillRect(-10, py - 3, LAKE.pierEnd + 10, 4); g.fillRect(-10, py - 43, 270, 5);
    }
    if (loc === 'spikes') drawStall(g, time, n);
    if (loc === 'null') drawNullStall(g, time);

  }

  // foreground bank
  paper(g, c.bank, (dx, dy) => g.fillEllipse(520 + dx, 560 + dy, 1300, 150), 0, -4);
  if (loc === 'spikes' || loc === 'null') return; // snow on the ground, no reeds
  const reed = mix(c.bank, 0x1f3b4d, 0.35);
  g.fillStyle(reed, 1);
  const tall = loc === 'murk' ? 1.5 : 1;
  [[620, 470, 30], [650, 480, 40], [700, 490, 26], [60, 500, 34], [90, 490, 44], [840, 484, 32], [880, 474, 44], [910, 488, 28]].forEach(([x, y, h]) => {
    const sway = Math.sin(time / 700 + x) * 3;
    g.fillTriangle(x - 5, y + 40, x + 5, y + 40, x + sway, y - h * tall);
    g.fillTriangle(x + 8, y + 40, x + 17, y + 40, x + 20 + sway, y - h * 0.7 * tall);
    if (loc === 'murk') { g.fillStyle(0x4a3322, 1); g.fillRect(x - 2 + sway, y - h * tall + 6, 6, 16); g.fillStyle(reed, 1); }
  });
  if (loc === 'frost') {
    g.fillStyle(0xffffff, 0.95);
    [[600, 478, 70], [770, 490, 90], [30, 486, 80]].forEach(([x, y, w]) => g.fillEllipse(x, y, w, 12));
  }
}


// Far zone: no pier, just a little boat on open water with the shore far behind it.
function drawBoat(g, time, c, env) {
  const boat = boatById(env.boat) ?? { hull: 0x8a5a3c, trim: 0xc8553d, id: 'rowboat' };
  const runner = boat.id === 'runner';
  // distant shore
  g.fillStyle(mix(c.bank, c.lake1, 0.45), 1);
  g.fillEllipse(130, 266, 340, 24);
  g.fillStyle(c.pierDark, 0.8);
  [60, 82, 104].forEach((x) => g.fillRect(x, 264, 3, 10));
  g.fillRect(52, 262, 60, 3);

  const bob = Math.sin(time / 650) * 2.5;
  const tilt = Math.sin(time / 900) * 1.5;
  const x0 = runner ? 250 : 280, x1 = runner ? 468 : 452;
  const top = 320 + bob;
  // wake rings
  g.lineStyle(2, 0xffffff, 0.35);
  g.strokeEllipse((x0 + x1) / 2, 354, x1 - x0 + 40 + Math.sin(time / 500) * 6, 14);
  g.strokeEllipse((x0 + x1) / 2, 358, x1 - x0 + 90, 20);
  // shadow, hull, trim
  g.fillStyle(0x0b1a24, 0.28);
  g.fillPoints([{ x: x0 + 5, y: top + 6 + tilt }, { x: x1 + 5, y: top + 6 - tilt }, { x: x1 - 22, y: top + 40 }, { x: x0 + 28, y: top + 40 }], true);
  g.fillStyle(boat.hull, 1);
  g.fillPoints([{ x: x0, y: top + tilt }, { x: x1, y: top - tilt }, { x: x1 - 26, y: top + 34 }, { x: x0 + 24, y: top + 34 }], true);
  g.fillStyle(boat.trim, 1);
  g.fillPoints([{ x: x0, y: top + tilt }, { x: x1, y: top - tilt }, { x: x1 - 3, y: top - tilt + 7 }, { x: x0 + 3, y: top + tilt + 7 }], true);
  g.fillStyle(0x000000, 0.18);
  g.fillRect(x0 + 40, top + 14, x1 - x0 - 80, 5);
  if (runner) {
    // little cabin and a flag
    g.fillStyle(0xede9e0, 1); g.fillRect(x0 + 40, top - 28, 58, 28);
    g.fillStyle(boat.trim, 1); g.fillRect(x0 + 40, top - 32, 58, 6);
    g.fillStyle(0x3f7f8c, 1); g.fillRect(x0 + 52, top - 20, 14, 12); g.fillRect(x0 + 74, top - 20, 14, 12);
    g.fillStyle(0x4a3326, 1); g.fillRect(x0 + 66, top - 56, 3, 26);
    g.fillStyle(boat.trim, 1); g.fillTriangle(x0 + 69, top - 56, x0 + 69, top - 44, x0 + 90 + Math.sin(time / 200) * 3, top - 50);
  } else {
    // oars
    g.lineStyle(4, 0x4a3326, 1);
    g.beginPath(); g.moveTo(x0 + 70, top - 2); g.lineTo(x0 + 30, top + 34); g.moveTo(x0 + 110, top - 2); g.lineTo(x0 + 70, top + 36); g.strokePath();
  }
}
