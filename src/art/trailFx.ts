import type Phaser from 'phaser';
import { cosmeticById } from '../data/cosmetics.ts';
import type { Cosmetic } from '../data/cosmetics.ts';

// Bobber trails (a cosmetic). A short fixed-length memory of where the bobber was, drawn as little shapes;
// once it floats, a few of them circle it slowly. Nothing is created per frame.
const POINTS = 14;

export class TrailFx {
  declare points: { x: number; y: number; a: number }[];
  declare head: number;

  constructor() {
    this.points = Array.from({ length: POINTS }, () => ({ x: 0, y: 0, a: 0 }));
    this.head = 0;
  }

  draw(g: Phaser.GameObjects.Graphics, time: number, id: string | null, bobber: { x: number; y: number; landed: boolean }, flying: boolean) {
    const look = cosmeticById[id!];
    if (!look) return;
    if (flying) {
      const p = this.points[this.head];
      p.x = bobber.x; p.y = bobber.y; p.a = 1;
      this.head = (this.head + 1) % POINTS;
    }
    for (let i = 0; i < POINTS; i++) {
      const p = this.points[i];
      if (p.a <= 0) continue;
      p.a -= 0.04;
      this.mark(g, look, p.x, p.y, Math.max(0, p.a), i);
    }
    if (bobber.landed) {
      for (let i = 0; i < 4; i++) {
        const t = time / 900 + (i * Math.PI) / 2;
        this.mark(g, look, bobber.x + Math.cos(t) * 30, bobber.y + Math.sin(t) * 10, 0.75, i);
      }
    }
  }

  mark(g: Phaser.GameObjects.Graphics, look: Cosmetic, x: number, y: number, alpha: number, i: number) {
    const color = look.colors![i % look.colors!.length];
    if (look.id === 'snowflakes') { // a six-armed flake
      g.lineStyle(1.5, color, alpha);
      g.beginPath();
      for (let k = 0; k < 3; k++) {
        const a = (k * Math.PI) / 3;
        g.moveTo(x - Math.cos(a) * 5, y - Math.sin(a) * 5); g.lineTo(x + Math.cos(a) * 5, y + Math.sin(a) * 5);
      }
      g.strokePath();
      return;
    }
    g.fillStyle(color, alpha);
    g.fillCircle(x, y, 3.2);
  }
}
