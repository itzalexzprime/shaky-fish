import Phaser from 'phaser';
import { fitCamera } from '../art/scale.js';
import { balance } from '../data/balance.js';
import { PAL, FONT_HEAD } from '../art/theme.js';
import { W, H } from '../art/lakeArt.js';
import { burst } from '../art/fx.js';
import { settings } from '../systems/settings.js';
import { audio } from '../systems/audio.js';

// Tap the paper discs before their ring closes.
export class Shake extends Phaser.Scene {
  constructor() {
    super('Shake');
  }

  init(data) {
    this.fishTier = data.tier;
    this.onDone = data.onDone;
  }

  create() {
    fitCamera(this);
    const cfg = balance.shake;
    this.need = cfg.hitsBase + cfg.hitsPerTier * this.fishTier;
    this.life = Math.max(cfg.minLifetime, cfg.lifetime + cfg.lifetimePerTier * this.fishTier);
    this.hits = 0;
    this.misses = 0;
    this.finished = false;
    this.last = null;

    this.add.rectangle(W / 2, H / 2, W, H, PAL.pond, 0.55);
    this.add.text(W / 2, 46, 'Shake it!', { fontFamily: FONT_HEAD, fontSize: '40px', color: '#f2b84b', fontStyle: '500' }).setOrigin(0.5);
    this.add.text(W / 2, 86, 'Tap each disc before its ring closes', { fontFamily: FONT_HEAD, fontSize: '20px', color: '#ede9e0' }).setOrigin(0.5);
    this.pips = this.add.graphics();
    this.drawPips();
    this.target = null;
    this.input.addPointer(2);
    this.input.on('pointerdown', (p) => {
      const t = this.target;
      if (!t || this.finished) return;
      const w = this.cameras.main.getWorldPoint(p.x, p.y);
      if (Phaser.Math.Distance.Between(w.x, w.y, t.x, t.y) <= t.r) t.tap();
    });
    this.cameras.main.fadeIn(150, 0, 0, 0);
    this.time.delayedCall(350, () => this.spawn());
  }

  drawPips() {
    const g = this.pips;
    g.clear();
    const gap = 26;
    const x0 = W / 2 - ((this.need - 1) * gap) / 2;
    for (let i = 0; i < this.need; i++) {
      g.fillStyle(i < this.hits ? PAL.reed : PAL.bone, i < this.hits ? 1 : 0.35);
      g.fillCircle(x0 + i * gap, H - 36, 8);
    }
    for (let i = 0; i < balance.shake.missesAllowed; i++) {
      g.fillStyle(PAL.rust, i < this.misses ? 1 : 0.25);
      g.fillCircle(W - 40 - i * 24, 36, 7);
    }
  }

  pickSpot() {
    const r = balance.shake.buttonRadius;
    for (let tries = 0; tries < 20; tries++) {
      const x = Phaser.Math.Between(110, W - 110);
      const y = Phaser.Math.Between(140, H - 90);
      if (!this.last || Phaser.Math.Distance.Between(x, y, this.last.x, this.last.y) > r * 3) return { x, y };
    }
    return { x: W / 2, y: H / 2 };
  }

  spawn() {
    if (this.finished) return;
    const r = balance.shake.buttonRadius;
    const { x, y } = this.pickSpot();
    this.last = { x, y };
    const ring = this.add.graphics();
    const shadow = this.add.circle(x + 4, y + 6, r, 0x000000, 0.3);
    const disc = this.add.circle(x, y, r, PAL.lantern).setStrokeStyle(4, PAL.bone);
    const label = this.add.text(x, y, '!', { fontFamily: FONT_HEAD, fontSize: '40px', color: '#1f3b4d', fontStyle: '500' }).setOrigin(0.5);
    const state = { t: 0, done: false };
    [disc, label, shadow].forEach((o) => o.setScale(0));
    this.tweens.add({ targets: [disc, label, shadow], scale: 1, duration: 260, ease: 'Back.Out' });

    const cleanup = () => { ring.destroy(); shadow.destroy(); disc.destroy(); label.destroy(); };
    const tick = this.time.addEvent({
      delay: 16, loop: true,
      callback: () => {
        state.t += 0.016;
        const k = Math.min(1, state.t / this.life);
        ring.clear();
        ring.lineStyle(5, PAL.bone, 0.9);
        ring.strokeCircle(x, y, r + (1 - k) * r * 1.4);
        if (k >= 1 && !state.done) { state.done = true; state.release(); tick.remove(); cleanup(); this.miss(); }
      },
    });
    // Hit-tested by the scene (see create), not by the disc: a disc scaling up from 0 has no hit area yet, which ate early taps
    this.target = { x, y, r: r * 1.4, tap: () => {
      if (state.done) return;
      state.done = true;
      this.target = null;
      tick.remove();
      burst(this, x, y, PAL.lantern, 10);
      this.tweens.add({ targets: [disc, label, shadow], scale: 1.5, alpha: 0, duration: 160, ease: 'Cubic.Out', onComplete: cleanup });
      ring.destroy();
      this.hit();
    } };
    const cur = this.target;
    state.release = () => { if (this.target === cur) this.target = null; };
  }

  hit() {
    audio.play('hit');
    this.hits += 1;
    this.drawPips();
    if (this.hits >= this.need) return this.finish(true);
    this.time.delayedCall(180, () => this.spawn());
  }

  miss() {
    audio.play('miss');
    this.misses += 1;
    if (settings.get().shake > 0) this.cameras.main.shake(120, 0.004 * settings.get().shake);
    this.drawPips();
    if (this.misses >= balance.shake.missesAllowed) return this.finish(false);
    this.time.delayedCall(120, () => this.spawn());
  }

  finish(success) {
    if (this.finished) return;
    this.finished = true;
    this.time.delayedCall(250, () => {
      const done = this.onDone;
      this.scene.stop();
      done?.(success);
    });
  }
}
