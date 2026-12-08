// Placeholder fish drawn from shapes. Facing right, centred on (0,0) after translate.
export const FISH_W = 200;
export const FISH_H = 120;

export function drawFish(g, look) {
  const { shape, color, accent, extras = [], scale = 1, alpha = 1 } = look;
  g.translateCanvas(FISH_W / 2, FISH_H / 2);
  g.scaleCanvas(scale, scale);
  const dark = 0x1f3b4d;
  const fill = (c, a = 1) => g.fillStyle(c, a * alpha);

  const tail = (x, w, h) => { fill(color); g.fillTriangle(x, 0, x - w, -h, x - w, h); };
  const eye = (x, y, r = 4) => { fill(0xffffff); g.fillCircle(x, y, r + 1.5); fill(dark); g.fillCircle(x + 1, y, r - 1); };

  switch (shape) {
    case 'round':
      tail(-34, 26, 22);
      fill(color); g.fillEllipse(0, 0, 84, 70);
      fill(accent, 0.8); g.fillEllipse(4, 14, 56, 30);
      fill(color); g.fillTriangle(-16, -34, 12, -34, 0, -52);
      eye(22, -8, 5);
      break;
    case 'long': {
      for (let i = 0; i < 18; i++) {
        const x = 70 - i * 8.5;
        const y = Math.sin(i * 0.55) * 8;
        const r = i < 3 ? 8 + i * 2 : i > 12 ? Math.max(3, 14 - (i - 12) * 2) : 14;
        fill(i % 2 ? color : color);
        g.fillCircle(x, y, r);
      }
      fill(accent, 0.7);
      for (let i = 1; i < 14; i++) g.fillCircle(70 - i * 8.5, Math.sin(i * 0.55) * 8 + 6, 6);
      eye(66, -4, 4);
      break;
    }
    case 'ray':
      fill(color); g.fillTriangle(70, 0, -40, -52, -40, 52);
      g.fillTriangle(-30, -10, -90, 0, -30, 10);
      fill(accent, 0.7); g.fillTriangle(40, 0, -20, -26, -20, 26);
      eye(46, -8, 4);
      break;
    case 'jelly':
      fill(color); g.fillEllipse(0, -8, 90, 70);
      fill(color); g.fillRect(-45, -8, 90, 30);
      fill(accent, 0.8); g.fillEllipse(-14, -22, 30, 18);
      g.lineStyle(5, color, alpha);
      for (let i = -3; i <= 3; i++) {
        g.beginPath(); g.moveTo(i * 12, 20);
        g.lineTo(i * 12 + 6, 36); g.lineTo(i * 12 - 4, 50); g.lineTo(i * 12 + 4, 62);
        g.strokePath();
      }
      eye(-12, -4, 3); eye(14, -4, 3);
      break;
    case 'crab':
      fill(color);
      g.fillEllipse(0, 6, 76, 52);
      g.fillCircle(-50, -26, 14); g.fillCircle(50, -26, 14);
      g.lineStyle(6, color, alpha);
      for (const s of [-1, 1]) {
        g.beginPath(); g.moveTo(s * 30, -6); g.lineTo(s * 46, -20); g.strokePath();
        for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(s * 28, 14 + i * 8); g.lineTo(s * 56, 24 + i * 10); g.strokePath(); }
      }
      fill(accent, 0.8); g.fillEllipse(0, 12, 46, 24);
      eye(-12, -10, 4); eye(12, -10, 4);
      break;
    case 'turtle':
      fill(accent); g.fillEllipse(58, 0, 34, 28); g.fillEllipse(-46, 6, 24, 12);
      g.fillEllipse(24, 34, 36, 16); g.fillEllipse(-24, 34, 30, 14);
      fill(color); g.fillEllipse(0, -2, 100, 70);
      fill(accent, 0.55); g.fillEllipse(0, -2, 60, 38);
      fill(color, 0.9); g.fillCircle(0, -2, 10);
      eye(64, -4, 3);
      break;
    case 'puffer':
      fill(color);
      for (let a = 0; a < 12; a++) {
        const t = (a / 12) * Math.PI * 2;
        g.fillTriangle(Math.cos(t - 0.12) * 40, Math.sin(t - 0.12) * 40, Math.cos(t + 0.12) * 40, Math.sin(t + 0.12) * 40, Math.cos(t) * 54, Math.sin(t) * 54);
      }
      g.fillCircle(0, 0, 42);
      fill(accent, 0.85); g.fillEllipse(4, 16, 50, 26);
      eye(18, -8, 5);
      break;
    case 'shark':
      tail(-62, 30, 30);
      fill(color); g.fillEllipse(0, 0, 130, 46);
      fill(color); g.fillTriangle(-6, -22, 18, -22, 0, -48);
      fill(accent, 0.85); g.fillEllipse(8, 11, 100, 20);
      if (extras.includes('hammer')) { fill(color); g.fillRoundedRect(46, -26, 22, 52, 8); eye(60, -18, 3); eye(60, 18, 3); }
      else eye(48, -6, 4);
      break;
    case 'angler':
      tail(-40, 24, 22);
      fill(color); g.fillEllipse(0, 0, 90, 78);
      fill(accent, 0.25); g.fillEllipse(-8, 8, 60, 40);
      fill(0xffffff); g.fillTriangle(30, 14, 40, 14, 35, 26); g.fillTriangle(18, 18, 28, 18, 23, 30);
      g.lineStyle(3, color, alpha);
      g.beginPath(); g.moveTo(10, -36); g.lineTo(30, -62); g.lineTo(56, -52); g.strokePath();
      fill(accent); g.fillCircle(56, -52, 8); fill(0xffffff, 0.7); g.fillCircle(54, -54, 3);
      eye(22, -8, 5);
      break;
    default:
      tail(-44, 34, 26);
      fill(color); g.fillEllipse(0, 0, 112, 52);
      fill(accent, 0.85); g.fillEllipse(6, 12, 90, 24);
      fill(color); g.fillTriangle(-12, -24, 22, -24, 6, -44);
      eye(36, -6, 5);
  }

  // Extras layered on top.
  if (extras.includes('stripes') || extras.includes('stripe')) {
    g.lineStyle(5, dark, 0.35 * alpha);
    const n = extras.includes('stripes') ? 4 : 1;
    for (let i = 0; i < n; i++) { const x = -22 + i * 16; g.beginPath(); g.moveTo(x, -22); g.lineTo(x - 4, 20); g.strokePath(); }
  }
  if (extras.includes('spots')) {
    fill(dark, 0.35);
    [[-20, -6], [-4, 4], [10, -10], [22, 6], [-30, 8]].forEach(([x, y]) => g.fillCircle(x, y, 3.5));
  }
  if (extras.includes('patches')) {
    fill(0xe9806a, 0.9); g.fillEllipse(-14, -8, 28, 18); g.fillEllipse(14, 6, 22, 14);
  }
  if (extras.includes('whiskers')) {
    g.lineStyle(3, dark, 0.7 * alpha);
    g.beginPath(); g.moveTo(52, 4); g.lineTo(72, 14); g.moveTo(52, 8); g.lineTo(70, 24); g.strokePath();
  }
  if (extras.includes('sword')) {
    fill(0xdde5ec); g.fillTriangle(54, -2, 54, 3, 98, 0);
  }
  if (extras.includes('plates')) {
    fill(0xfff0b8, 0.9);
    for (let i = 0; i < 6; i++) g.fillTriangle(50 - i * 14, -16, 40 - i * 14, -16, 45 - i * 14, -24);
  }
  if (extras.includes('ice')) {
    fill(0xe4f8ff, 0.95);
    [[-20, -22], [-4, -24], [12, -22]].forEach(([x, y]) => g.fillTriangle(x - 7, y, x + 7, y, x, y - 15));
  }
  if (extras.includes('glow')) {
    fill(0xbfffff, 0.9); g.fillCircle(-4, 2, 3); g.fillCircle(10, 6, 3); g.fillCircle(-18, 4, 3);
    fill(0xbfffff, 0.2); g.fillCircle(0, 0, 54);
  }
  if (extras.includes('bolt')) {
    fill(0x1f3b4d, 0.9);
    g.fillPoints([{ x: -2, y: -22 }, { x: 12, y: -22 }, { x: 4, y: -4 }, { x: 16, y: -4 }, { x: -6, y: 24 }, { x: -2, y: 4 }, { x: -12, y: 4 }], true);
  }
}
