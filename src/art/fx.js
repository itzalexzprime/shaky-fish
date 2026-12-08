import Phaser from 'phaser';

// Small flat-paper effects shared by scenes. Everything cleans itself up.
export function splash(scene, x, y, { size = 1, depth = 7 } = {}) {
  const ring = scene.add.graphics().setDepth(depth);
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
    onComplete: () => ring.destroy(),
  });
  for (let i = 0; i < 7; i++) {
    const d = scene.add.circle(x, y, Phaser.Math.Between(2, 4) * size, 0xffffff, 0.9).setDepth(depth);
    const dx = Phaser.Math.Between(-46, 46) * size;
    scene.tweens.add({
      targets: d, x: x + dx, duration: 520, ease: 'Linear',
    });
    scene.tweens.add({
      targets: d, y: [y - Phaser.Math.Between(30, 70) * size, y + 6], alpha: { from: 0.95, to: 0 }, duration: 520, ease: 'Quad.Out',
      onComplete: () => d.destroy(),
    });
  }
}

export function confetti(scene, x, y, colors, count = 34) {
  for (let i = 0; i < count; i++) {
    const w = Phaser.Math.Between(6, 12);
    const p = scene.add.rectangle(x, y, w, w * 0.6, Phaser.Utils.Array.GetRandom(colors)).setDepth(20);
    p.setAngle(Phaser.Math.Between(0, 360));
    const vx = Phaser.Math.Between(-260, 260);
    const up = Phaser.Math.Between(120, 320);
    const life = Phaser.Math.Between(900, 1500);
    scene.tweens.add({ targets: p, x: x + vx, duration: life, ease: 'Sine.Out' });
    scene.tweens.add({ targets: p, y: [y - up, y + 260], duration: life, ease: 'Quad.InOut', onComplete: () => p.destroy() });
    scene.tweens.add({ targets: p, angle: p.angle + Phaser.Math.Between(-420, 420), alpha: { from: 1, to: 0 }, duration: life, ease: 'Quad.In' });
  }
}

export function burst(scene, x, y, color, count = 10) {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
    const d = scene.add.circle(x, y, Phaser.Math.Between(3, 6), color).setDepth(20);
    scene.tweens.add({
      targets: d, x: x + Math.cos(a) * Phaser.Math.Between(40, 90), y: y + Math.sin(a) * Phaser.Math.Between(40, 90),
      alpha: 0, scale: 0.2, duration: 420, ease: 'Cubic.Out', onComplete: () => d.destroy(),
    });
  }
}
