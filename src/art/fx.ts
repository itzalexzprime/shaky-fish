import Phaser from 'phaser';
import { quality } from '../systems/power.ts';

// Small flat-paper effects shared by scenes. Objects are pooled (reused instead of created and destroyed for every splash
// and burst), the number alive at once is capped, and Battery Saver halves the particle counts.
const MAX_LIVE = 160;
type Rect = Phaser.GameObjects.Rectangle;
type Graphics = Phaser.GameObjects.Graphics;
interface Items { circles: Rect; rects: Rect; rings: Graphics; flakes: Graphics }
type Kind = keyof Items;
type Pool = { [K in Kind]: Items[K][] } & { live: number };
const pools = new WeakMap<Phaser.Scene, Pool>();

function poolOf(scene: Phaser.Scene) {
  let p = pools.get(scene);
  if (!p) {
    p = { circles: [], rects: [], rings: [], flakes: [], live: 0 };
    pools.set(scene, p);
    scene.events.once('shutdown', () => pools.delete(scene));
  }
  return p;
}

const take = <K extends Kind>(scene: Phaser.Scene, kind: K, make: () => Items[K]) => {
  const p = poolOf(scene);
  const o = (p[kind] as Items[K][]).pop() ?? make();
  p.live += 1;
  return o.setActive(true).setVisible(true).setAlpha(1).setScale(1).setAngle(0) as Items[K];
};
const give = <K extends Kind>(scene: Phaser.Scene, kind: K, o: Items[K]) => {
  const p = poolOf(scene);
  o.setActive(false).setVisible(false);
  (p[kind] as Items[K][]).push(o);
  p.live = Math.max(0, p.live - 1);
};
const room = (scene: Phaser.Scene, n: number) => poolOf(scene).live + n <= MAX_LIVE;
const circle = (scene: Phaser.Scene, x: number, y: number, r: number, color: number, alpha: number, depth: number) => take(scene, 'circles', () => scene.add.rectangle(0, 0, 2, 2, 0xffffff)).setPosition(x, y).setSize(Math.max(3, Math.round((r * 2) / 3) * 3), Math.max(3, Math.round((r * 2) / 3) * 3)).setFillStyle(color, alpha).setDepth(depth);
const rect = (scene: Phaser.Scene, x: number, y: number, w: number, h: number, color: number, depth: number) => take(scene, 'rects', () => scene.add.rectangle(0, 0, 1, 1, 0xffffff)).setPosition(x, y).setSize(w, h).setFillStyle(color).setDepth(depth);

// The "Snowflake Splash" cast effect: the drops are six-armed flakes that drift down slowly instead.
function flakeBurst(scene: Phaser.Scene, x: number, y: number, size: number, depth: number) {
  const n = Math.max(3, Math.round(9 * quality()));
  if (!room(scene, n)) return;
  for (let i = 0; i < n; i++) {
    const f = take(scene, 'flakes', () => {
      const g = scene.add.graphics();
      g.lineStyle(2, 0xffffff, 1);
      for (let k = 0; k < 3; k++) { const a = (k * Math.PI) / 3; g.lineBetween(-Math.cos(a) * 6, -Math.sin(a) * 6, Math.cos(a) * 6, Math.sin(a) * 6); }
      return g;
    }).setPosition(x, y).setDepth(depth).setScale(size * (0.7 + Math.random() * 0.6));
    scene.tweens.add({ targets: f, x: x + Phaser.Math.Between(-60, 60) * size, angle: Phaser.Math.Between(-180, 180), duration: 900, ease: 'Sine.Out' });
    scene.tweens.add({ targets: f, y: [y - Phaser.Math.Between(34, 74) * size, y + 4], alpha: { from: 1, to: 0 }, duration: 900, ease: 'Sine.InOut', onComplete: () => give(scene, 'flakes', f) });
  }
}

export function splash(scene: Phaser.Scene, x: number, y: number, { size = 1, depth = 7, snow = false } = {}) {
  const ring = take(scene, 'rings', () => scene.add.graphics()).setDepth(depth);
  ring.clear();
  const t = { v: 0 };
  scene.tweens.add({
    targets: t, v: 1, duration: 650, ease: 'Cubic.Out',
    onUpdate: () => {
      ring.clear();
      ring.lineStyle(3, 0xffffff, (1 - t.v) * 0.85);
      ring.strokeEllipse(x, y + 4, (24 + t.v * 80) * size, (8 + t.v * 24) * size);
      ring.lineStyle(2, 0xffffff, (1 - t.v) * 0.5);
      ring.strokeEllipse(x, y + 4, (10 + t.v * 46) * size, (4 + t.v * 14) * size);
    },
    onComplete: () => { ring.clear(); give(scene, 'rings', ring); },
  });
  if (snow) return flakeBurst(scene, x, y, size, depth);
  const drops = Math.max(2, Math.round(7 * quality()));
  if (!room(scene, drops)) return;
  for (let i = 0; i < drops; i++) {
    const d = circle(scene, x, y, Phaser.Math.Between(2, 4) * size, 0xffffff, 0.9, depth);
    const dx = Phaser.Math.Between(-46, 46) * size;
    scene.tweens.add({ targets: d, x: x + dx, duration: 520, ease: 'Linear' });
    scene.tweens.add({
      targets: d, y: [y - Phaser.Math.Between(30, 70) * size, y + 6], alpha: { from: 0.95, to: 0 }, duration: 520, ease: 'Quad.Out',
      onComplete: () => give(scene, 'circles', d),
    });
  }
}

export function confetti(scene: Phaser.Scene, x: number, y: number, colors: number[], count = 34) {
  const n = Math.min(Math.round(count * quality()), Math.max(0, MAX_LIVE - poolOf(scene).live));
  for (let i = 0; i < n; i++) {
    const w = Phaser.Math.Between(6, 12);
    const p = rect(scene, x, y, w, w * 0.6, Phaser.Utils.Array.GetRandom(colors), 20);
    p.setAngle(Phaser.Math.Between(0, 360));
    const vx = Phaser.Math.Between(-260, 260);
    const up = Phaser.Math.Between(120, 320);
    const life = Phaser.Math.Between(900, 1500);
    scene.tweens.add({ targets: p, x: x + vx, duration: life, ease: 'Sine.Out' });
    scene.tweens.add({ targets: p, y: [y - up, y + 260], duration: life, ease: 'Quad.InOut', onComplete: () => give(scene, 'rects', p) });
    scene.tweens.add({ targets: p, angle: p.angle + Phaser.Math.Between(-420, 420), alpha: { from: 1, to: 0 }, duration: life, ease: 'Quad.In' });
  }
}

export function burst(scene: Phaser.Scene, x: number, y: number, color: number, count = 10) {
  const n = Math.min(Math.max(2, Math.round(count * quality())), Math.max(0, MAX_LIVE - poolOf(scene).live));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
    const d = circle(scene, x, y, Phaser.Math.Between(3, 6), color, 1, 20);
    scene.tweens.add({
      targets: d, x: x + Math.cos(a) * Phaser.Math.Between(40, 90), y: y + Math.sin(a) * Phaser.Math.Between(40, 90),
      alpha: 0, scale: 0.2, duration: 420, ease: 'Cubic.Out', onComplete: () => give(scene, 'circles', d),
    });
  }
}
