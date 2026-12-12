import { W, H } from './lakeArt.js';
import { quality } from '../systems/power.js';
import { locationById, locations } from '../data/locations.js';

// Weather and season particles drawn over the whole scene. Flat shapes only.
// intensity (0..1) is the player's "shake intensity" setting; it scales lightning flashes.
const rand = (a, b) => a + Math.random() * (b - a);
const SNOWFALL = 150; // flakes in ordinary snow; a place may ask for more (locations.js `snowflakes`)
const POOL = Math.max(SNOWFALL, ...locations.map((l) => l.snowflakes ?? 0));

export class WeatherFx {
  constructor(scene) {
    this.scene = scene;
    this.g = scene.add.graphics().setDepth(8);
    // Battery Saver halves every particle count (quality() is 1 normally)
    const q = quality();
    this.q = q;
    this.rain = Array.from({ length: Math.round(220 * q) }, () => ({ x: rand(0, W), y: rand(0, H), v: rand(0.8, 1.2) }));
    // Snowflakes are pooled sprites sharing one texture, so hundreds of them cost a single draw call
    if (!scene.textures.exists('flake')) {
      const dot = scene.make.graphics({ x: 0, y: 0, add: false });
      dot.fillStyle(0xffffff, 1); dot.fillCircle(8, 8, 8);
      dot.generateTexture('flake', 16, 16);
      dot.destroy();
    }
    this.snow = Array.from({ length: Math.round(POOL * q) }, () => {
      const f = { x: rand(0, W), y: rand(0, H), v: rand(0.5, 1.2), r: rand(1.5, 3.6), p: rand(0, 6) };
      return { ...f, img: scene.add.image(f.x, f.y, 'flake').setDepth(8).setScale(f.r / 8).setAlpha(0.92).setVisible(false) };
    });
    this.shown = 0;
    this.leaves = Array.from({ length: Math.round(26 * q) }, () => ({ x: rand(0, W), y: rand(-H, H), v: rand(0.5, 1.1), p: rand(0, 6), s: rand(4, 8) }));
    this.ripples = [];
    this.flash = 0;
    this.bolt = null;
    this.nextBolt = rand(2, 6);
    this.dark = 0;
  }

  update(time, dt, env, intensity = 1) {
    const g = this.g;
    g.clear();
    const { weather, season, location, nightness } = env;
    const night = nightness;

    // a dark wash for heavy weather
    const targetDark = weather === 'storm' ? 0.3 : weather === 'rain' ? 0.14 : weather === 'fog' ? 0.08 : weather === 'snow' ? 0.05 : 0;
    this.dark += (targetDark - this.dark) * Math.min(1, dt * 1.2);
    if (this.dark > 0.005) { g.fillStyle(0x0b1a24, this.dark); g.fillRect(0, 0, W, H); }

    if (weather === 'rain' || weather === 'storm') this.drawRain(g, dt, weather === 'storm');
    const falling = locationById(location).snowflakes ?? (weather === 'snow' ? SNOWFALL : 0); // it never stops snowing in some places
    this.drawSnow(time, dt, Math.min(this.snow.length, Math.round(falling * this.q)));
    if (weather === 'fog' || location === 'murk') this.drawFog(g, time, weather === 'fog' ? 1 : 0.4, night);
    if (weather === 'storm') this.drawLightning(g, dt, intensity);

    // seasonal drifting bits
    if (!falling) {
      if (season === 'autumn' && location !== 'frost') this.drawLeaves(g, time, dt, [0xd9722e, 0xc8553d, 0xe5a52c]);
      if (season === 'spring' && location === 'shore') this.drawLeaves(g, time, dt, [0xf0a8c0, 0xf8d0dc], 0.6);
    }
  }

  drawRain(g, dt, storm) {
    const n = Math.round((storm ? 220 : 130) * this.q);
    const slant = storm ? 0.45 : 0.18;
    g.lineStyle(2, 0xdfeaf2, storm ? 0.55 : 0.45);
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const d = this.rain[i];
      d.y += (storm ? 1100 : 760) * d.v * dt;
      d.x -= (storm ? 500 : 170) * d.v * dt;
      if (d.y > H) {
        // a drop hitting the water leaves a ring
        if (d.x > 0 && d.x < W && this.ripples.length < 24 && Math.random() < 0.15) this.ripples.push({ x: d.x, y: rand(300, 480), t: 0 });
        d.y = rand(-40, 0); d.x = rand(0, W + 200);
      }
      if (d.x < -20) d.x = W + rand(0, 40);
      g.moveTo(d.x, d.y); g.lineTo(d.x + slant * 22, d.y - 22);
    }
    g.strokePath();
    this.ripples = this.ripples.filter((r) => (r.t += dt) < 0.7);
    this.ripples.forEach((r) => {
      g.lineStyle(2, 0xffffff, (1 - r.t / 0.7) * 0.5);
      g.strokeEllipse(r.x, r.y, 8 + r.t * 40, 3 + r.t * 12);
    });
  }

  drawSnow(time, dt, count) {
    for (let i = count; i < this.shown; i++) this.snow[i].img.setVisible(false);
    for (let i = this.shown; i < count; i++) this.snow[i].img.setVisible(true);
    this.shown = count;
    for (let i = 0; i < count; i++) {
      const f = this.snow[i];
      f.y += 46 * f.v * dt + f.r * 2 * dt;
      f.x += Math.sin(time / 900 + f.p) * 18 * dt - 6 * dt;
      if (f.y > H + 6) { f.y = -6; f.x = rand(0, W); }
      if (f.x < -6) f.x = W + 6;
      f.img.setPosition(f.x, f.y);
    }
  }

  drawFog(g, time, amount, night) {
    const col = night > 0.5 ? 0x8fa0b0 : 0xe6ecee;
    for (let i = 0; i < Math.round(4 * this.q); i++) { // fewer fog layers in Battery Saver
      const y = 262 + i * 62;
      const x = Math.sin(time / (5200 + i * 900) + i * 2) * 60;
      g.fillStyle(col, (0.1 + i * 0.03) * amount * 1.6);
      g.fillEllipse(W / 2 + x, y, W * 1.5, 70 + i * 8);
    }
    if (amount >= 1) { g.fillStyle(col, 0.16); g.fillRect(0, 0, W, H); }
  }

  drawLightning(g, dt, intensity) {
    this.nextBolt -= dt;
    if (this.nextBolt <= 0) {
      this.nextBolt = rand(3.5, 8);
      const x = rand(120, W - 120);
      const pts = [{ x, y: 0 }];
      for (let y = 40; y < 290; y += 40) pts.push({ x: x + rand(-34, 34), y });
      this.bolt = { pts, life: 0.35 };
      this.flash = 0.6 * intensity;
    }
    if (this.flash > 0) { g.fillStyle(0xfff6d8, this.flash); g.fillRect(0, 0, W, H); this.flash = Math.max(0, this.flash - dt * 2.4); }
    if (this.bolt) {
      this.bolt.life -= dt;
      if (this.bolt.life <= 0) this.bolt = null;
      else {
        g.lineStyle(7, 0xfff6d8, 0.95); g.beginPath();
        this.bolt.pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
        g.strokePath();
        g.lineStyle(3, 0xf2e06a, 1); g.strokePath();
      }
    }
  }

  drawLeaves(g, time, dt, colors, speed = 1) {
    this.leaves.forEach((l, i) => {
      l.y += 38 * l.v * speed * dt;
      l.x += Math.sin(time / 700 + l.p) * 22 * dt + 10 * dt;
      if (l.y > H + 10) { l.y = rand(-60, -10); l.x = rand(0, W); }
      if (l.x > W + 10) l.x = -10;
      const a = time / 400 + l.p;
      g.fillStyle(colors[i % colors.length], 0.95);
      const w = l.s * Math.abs(Math.cos(a)) + 2;
      g.fillTriangle(l.x - w, l.y, l.x + w, l.y, l.x, l.y - l.s);
      g.fillTriangle(l.x - w, l.y, l.x + w, l.y, l.x, l.y + l.s);
    });
  }
}
