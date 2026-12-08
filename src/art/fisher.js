import { LAKE } from './lakeArt.js';

// The angler on the pier (or in the boat). Cut paper: flat shapes, one hard offset shadow.
// Sunglasses, a scarf that catches the wind, a tackle box. The outfit follows the weather,
// the cold and the night, and the body leans with what the player is doing.

const SKIN = 0xf0c9a0;
const SKIN_D = 0xd8a67c;
const DARK = 0x1b2b36;

export function outfitFor(env) {
  if (env.weather === 'rain' || env.weather === 'storm') {
    return { kind: 'rain', coat: 0xf2b84b, coatD: 0xd99a2e, vest: 0xe6a63a, trousers: 0x2a3b4a, boots: 0x2a3b4a, hat: 0xf2b84b, hatBand: 0x2a3b4a, scarf: null, mitt: 0x2a3b4a };
  }
  if (env.season === 'winter' || env.weather === 'snow' || env.location === 'frost') {
    return { kind: 'winter', coat: 0xdfe9f0, coatD: 0xb3c6d4, vest: 0x4f9fd0, trousers: 0x35506a, boots: 0x4a3326, hat: 0xc8553d, hatBand: 0xede9e0, scarf: 0xf2b84b, mitt: 0x35506a };
  }
  return { kind: 'day', coat: 0xf4efe6, coatD: 0xd6cebd, vest: 0x3f7f8c, trousers: 0x2a3b4a, boots: 0x4a3326, hat: 0xc9b27a, hatBand: 0xc8553d, scarf: 0xc8553d, mitt: SKIN };
}

// Two-bone arm: where the elbow goes so a shoulder can reach a hand.
function elbow(s, h, l1 = 22, l2 = 24) {
  const dx = h.x - s.x, dy = h.y - s.y;
  const d = Math.min(l1 + l2 - 0.5, Math.max(Math.abs(l1 - l2) + 0.5, Math.hypot(dx, dy)));
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const k = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const px = s.x + (dx / (Math.hypot(dx, dy) || 1)) * a, py = s.y + (dy / (Math.hypot(dx, dy) || 1)) * a;
  const nx = -dy / (Math.hypot(dx, dy) || 1), ny = dx / (Math.hypot(dx, dy) || 1);
  const e1 = { x: px + nx * k, y: py + ny * k }, e2 = { x: px - nx * k, y: py - ny * k };
  return e1.y > e2.y ? e1 : e2; // elbows point down
}

// pose: { lean: -1..1 (back..forward), mood: 'smile' | 'shock' | 'focus' | 'grin', tip: {x,y} rod tip }
// returns where the rod is held, so the rod can start in the hands.
export function drawFisher(g, time, env, pose = {}) {
  g.clear();
  const o = outfitFor(env);
  const sit = env.zone === 'far';
  const lean = pose.lean ?? 0;
  const mood = pose.mood ?? 'smile';
  const wind = env.weather === 'storm' ? 1 : env.weather === 'rain' ? 0.55 : 0.2;
  const night = env.nightness ?? 0;
  const tip = pose.tip ?? LAKE.rodTip;

  const x0 = sit ? 350 : 366;
  const y0 = sit ? 322 + Math.sin(time / 650) * 2.5 : LAKE.pierY;
  const breathe = Math.sin(time / 700);
  const hipY = y0 - (sit ? 14 : 38);
  const L = lean * 8;
  const topY = hipY - 32 + breathe * 0.6;
  const shoulder = { x: x0 + 3 + L, y: topY + 5 };
  const grip = { x: x0 + 22 + L * 0.5, y: hipY - 8 };
  const hand = { x: grip.x + (tip.x - grip.x) * 0.2, y: grip.y + (tip.y - grip.y) * 0.2 };
  const hx = x0 + 3 + L * 1.2, hy = topY - 16 + breathe;
  const elbowRear = elbow(shoulder, grip);
  const elbowFront = elbow(shoulder, hand);

  const pass = (sh) => {
    const ox = sh ? 4 : 0, oy = sh ? 5 : 0;
    const fill = (c, a = 1) => g.fillStyle(sh ? 0x0b1a24 : c, sh ? 0.22 : a);
    const rect = (c, x, y, w, h, r = 0, a = 1) => { fill(c, a); if (r) g.fillRoundedRect(x + ox, y + oy, w, h, r); else g.fillRect(x + ox, y + oy, w, h); };
    const poly = (c, pts, a = 1) => { fill(c, a); g.fillPoints(pts.map(([x, y]) => ({ x: x + ox, y: y + oy })), true); };
    const circ = (c, x, y, r, a = 1) => { fill(c, a); g.fillCircle(x + ox, y + oy, r); };
    const ell = (c, x, y, w, h, a = 1) => { fill(c, a); g.fillEllipse(x + ox, y + oy, w, h); };
    const tri = (c, a1, b1, c1) => { fill(c); g.fillTriangle(a1[0] + ox, a1[1] + oy, b1[0] + ox, b1[1] + oy, c1[0] + ox, c1[1] + oy); };
    const line = (c, w, pts, a = 1) => {
      g.lineStyle(w, sh ? 0x0b1a24 : c, sh ? 0.22 : a);
      g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x + ox, y + oy) : g.moveTo(x + ox, y + oy))); g.strokePath();
    };

    // tackle box behind the legs
    rect(0xf2b84b, x0 - 46, y0 - (sit ? 10 : 16), 24, sit ? 10 : 16, 3);
    rect(DARK, x0 - 46, y0 - (sit ? 6 : 10), 24, 2, 0, 0.5);
    rect(DARK, x0 - 38, y0 - (sit ? 14 : 20), 8, 4, 2);

    // legs and boots
    if (sit) {
      rect(o.trousers, x0 - 6, hipY - 2, 34, 11, 4);
      rect(o.trousers, x0 + 20, hipY + 4, 10, 20, 3);
      rect(o.boots, x0 + 18, hipY + 22, 19, 8, 2);
    } else {
      rect(o.trousers, x0 - 12, hipY, 10, 31, 2);
      rect(o.trousers, x0 + 4, hipY, 10, 31, 2);
      rect(o.boots, x0 - 15, y0 - 8, 14, 8, 2);
      rect(o.boots, x0 + 3, y0 - 8, 18, 8, 2);
    }

    // rear arm, darker sleeve, behind the body
    line(o.coatD, 9, [[shoulder.x, shoulder.y], [elbowRear.x, elbowRear.y], [grip.x, grip.y]]);
    circ(o.mitt === SKIN ? SKIN_D : o.mitt, grip.x, grip.y, 4.5);

    // torso: coat, vest panels, belt
    poly(o.coat, [[x0 - 15, hipY], [x0 + 17, hipY], [x0 + 16 + L, topY], [x0 - 16 + L, topY]]);
    poly(o.vest, [[x0 - 15, hipY], [x0 - 3, hipY], [x0 - 3 + L * 0.9, topY + 2], [x0 - 16 + L, topY + 2]]);
    poly(o.vest, [[x0 + 5, hipY], [x0 + 17, hipY], [x0 + 16 + L, topY + 2], [x0 + 5 + L * 0.9, topY + 2]]);
    if (o.kind === 'day') rect(0xf2b84b, x0 + 7, hipY - 14, 9, 7, 1.5);
    if (o.kind === 'winter') [10, 20].forEach((d) => rect(o.coatD, x0 - 15, hipY - d, 32, 2, 0, 0.9));
    if (o.kind === 'rain') [8, 18, 28].forEach((d) => circ(DARK, x0 + 1, hipY - d, 1.8));
    rect(DARK, x0 - 15, hipY - 4, 32, 4);

    // scarf, or a collar when it is wet
    if (o.scarf != null) {
      rect(o.scarf, x0 - 13 + L, topY - 4, 28, 9, 4);
      line(o.scarf, 7, [
        [x0 - 10 + L, topY + 2],
        [x0 - 22 + L - wind * 10 + Math.sin(time / 260) * 3, topY + 10 + Math.sin(time / 300 + 1) * 2],
        [x0 - 34 + L - wind * 18 + Math.sin(time / 200) * 4, topY + 14 + Math.sin(time / 240) * 3],
      ]);
    } else rect(o.coatD, x0 - 13 + L, topY - 3, 28, 8, 4);

    // front arm holding the rod a little above the grip
    line(o.coat, 9, [[shoulder.x, shoulder.y], [elbowFront.x, elbowFront.y], [hand.x, hand.y]]);
    circ(o.mitt, hand.x, hand.y, 4.5);

    // head
    rect(SKIN_D, hx - 4, hy + 10, 8, 8);
    circ(SKIN, hx, hy, 13);
    circ(SKIN_D, hx - 11, hy + 2, 3.5);
    tri(SKIN_D, [hx + 11, hy - 1], [hx + 17, hy + 4], [hx + 11, hy + 5]);
    // sunglasses with a glint
    rect(DARK, hx - 1, hy - 5, 16, 7, 3);
    line(DARK, 2, [[hx - 1, hy - 2], [hx - 11, hy]]);
    poly(0xffffff, [[hx + 2, hy - 4], [hx + 5, hy - 4], [hx + 3, hy + 1], [hx, hy + 1]], 0.75);
    // mouth follows the mood
    if (mood === 'shock') circ(DARK, hx + 8, hy + 9, 2.6);
    else if (mood === 'focus') line(DARK, 2, [[hx + 4, hy + 9], [hx + 11, hy + 9]]);
    else if (mood === 'grin') ell(DARK, hx + 8, hy + 9, 10, 6);
    else line(DARK, 2, [[hx + 4, hy + 8], [hx + 8, hy + 10], [hx + 12, hy + 8]]);

    // hat
    if (o.kind === 'winter') {
      ell(o.hat, hx, hy - 12, 29, 23);
      rect(o.hat, hx - 14, hy - 12, 28, 6, 3);
      [-8, 0, 8].forEach((d) => rect(o.hatBand, hx + d - 1.5, hy - 12, 3, 6, 0, 0.9));
      circ(o.hatBand, hx - 1 + Math.sin(time / 300) * wind * 3, hy - 26, 5.5);
    } else if (o.kind === 'rain') {
      ell(o.hat, hx, hy - 12, 29, 21);
      ell(o.hat, hx + 9, hy - 6, 30, 7);
      poly(o.hat, [[hx - 8, hy - 8], [hx - 21, hy + 11 + Math.sin(time / 250) * wind * 2], [hx - 5, hy + 4]]);
      rect(o.hatBand, hx - 13, hy - 11, 26, 3);
    } else {
      rect(o.hat, hx - 12, hy - 25, 24, 17, 5);
      ell(o.hat, hx + 1, hy - 9, 42, 9);
      rect(o.hatBand, hx - 12, hy - 13, 24, 4);
    }
    if (night > 0.4) { rect(DARK, hx - 13, hy - 11, 26, 3, 0, 0.8); circ(0xfff3a0, hx + 13, hy - 13, 3.4); }
  };

  pass(true);
  pass(false);

  // headlamp beam over the water at night
  if (night > 0.4) {
    g.fillStyle(0xfff3a0, 0.16 * night);
    g.fillTriangle(hx + 13, hy - 13, hx + 140, hy + 60, hx + 120, hy + 120);
    g.fillStyle(0xfff3a0, 0.1 * night);
    g.fillEllipse(hx + 132, hy + 92, 70, 26);
  }
  return { grip, hand };
}
