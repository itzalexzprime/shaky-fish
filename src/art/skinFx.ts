import type Phaser from 'phaser';
import type { Skin } from '../data/achievements.ts';

interface Bit { x: number; y: number; vx: number; vy: number; life: number; color: number; size: number; star?: boolean }

// A little trail of particles at the rod tip for rod skins. Flat shapes, short lived.
export class SkinFx {
  declare g: Phaser.GameObjects.Graphics;
  declare bits: Bit[];
  declare clock: number;

  constructor(scene: Phaser.Scene) {
    this.g = scene.add.graphics().setDepth(7);
    this.bits = [];
    this.clock = 0;
  }

  update(dt: number, tip: { x: number; y: number }, skin: Skin | null | undefined) {
    const g = this.g;
    g.clear();
    if (!skin) { this.bits.length = 0; return; }
    this.clock += dt;
    while (this.clock > 0.05) {
      this.clock -= 0.05;
      const c = skin.particles[Math.floor(Math.random() * skin.particles.length)];
      const base = { x: tip.x + (Math.random() - 0.5) * 8, y: tip.y + (Math.random() - 0.5) * 8, life: 1, color: c, size: 2 + Math.random() * 2.5 };
      if (skin.kind === 'rise') this.bits.push({ ...base, vx: (Math.random() - 0.5) * 14, vy: -22 - Math.random() * 18 });
      else if (skin.kind === 'fall') this.bits.push({ ...base, vx: (Math.random() - 0.5) * 16, vy: 14 + Math.random() * 16 });
      else if (skin.kind === 'spark') { const a = Math.random() * Math.PI * 2; this.bits.push({ ...base, vx: Math.cos(a) * 46, vy: Math.sin(a) * 46, life: 0.6 }); }
      else this.bits.push({ ...base, x: tip.x + (Math.random() - 0.5) * 46, y: tip.y + (Math.random() - 0.5) * 46, vx: 0, vy: 0, star: true });
    }
    this.bits = this.bits.filter((b) => b.life > 0);
    for (const b of this.bits) {
      b.life -= dt * (b.star ? 1.1 : 1.4);
      b.x += b.vx * dt; b.y += b.vy * dt;
      g.fillStyle(b.color, Math.max(0, b.life));
      if (b.star) { const s = b.size * (1 + Math.sin(b.life * 14) * 0.4); g.fillTriangle(b.x - s, b.y, b.x + s, b.y, b.x, b.y - s * 2); g.fillTriangle(b.x - s, b.y, b.x + s, b.y, b.x, b.y + s * 2); }
      else g.fillCircle(b.x, b.y, b.size * Math.max(0.4, b.life));
    }
  }
}
