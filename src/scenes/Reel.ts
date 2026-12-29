import { tr } from '../systems/lang.ts';
import Phaser from 'phaser';
import { isHeld, clearHold } from '../systems/hold.ts';
import { tierLabel } from '../data/fish.ts';
import { S } from '../art/scale.ts';
import { frameCamera } from '../art/view.ts';
import { PAL, FONT_HEAD } from '../art/theme.ts';
import { W, H } from '../art/lakeArt.ts';
import { balance } from '../data/balance.ts';
import { confetti } from '../art/fx.ts';
import { settings } from '../systems/settings.ts';
import { audio } from '../systems/audio.ts';
import { makeReelParams, makeReelState, stepReel, barNow, swapReel, FIREWORK } from '../systems/reelSim.ts';
import type { ReelOverrides, ReelParams, ReelPhase, ReelState, ReelStats, Rocket } from '../systems/reelSim.ts';
import type { Fish } from '../../shared/types.ts';

export interface ReelData {
  fish: Fish; stats?: ReelStats; overrides?: ReelOverrides; canSwap?: boolean;
  swap?: (current: Fish) => Fish | null; onDone?: (ok: boolean, final?: Fish) => void;
}

const TX = W / 2 - 50; // track left edge
const TW = 100;
const TY = 56;
const TH = 430;
const toY = (n: number) => TY + n * TH;

export class Reel extends Phaser.Scene {
  declare fishDef: Fish;
  declare stats: ReelStats;
  declare overrides: ReelOverrides;
  declare onDone: ReelData['onDone'];
  declare canSwap: boolean;
  declare swapFn: ReelData['swap'];
  declare swapUsed: boolean;
  declare p: ReelParams;
  declare s: ReelState;
  declare ended: boolean;
  declare bubbles: { x: number; y: number; r: number; life: number }[];
  declare bubbleClock: number;
  declare lastStruck: ReelState['bolt'];
  declare lastBlocked: number;
  declare lastFreeze: ReelPhase['phase'];
  declare lastFlip: ReelPhase['phase'];
  declare lastChill: ReelPhase['phase'] | undefined;
  declare gfx: Phaser.GameObjects.Graphics;
  declare fishImg: Phaser.GameObjects.Image;
  declare over: Phaser.GameObjects.Graphics;
  declare boltGfx: Phaser.GameObjects.Graphics;
  declare titleLine: Phaser.GameObjects.Text;
  declare warnings: Record<string, [string, string]>;
  declare warnY: number;
  declare warnLine: Phaser.GameObjects.Text | null;
  declare note: Phaser.GameObjects.Text;
  declare banner: Phaser.GameObjects.Text;
  declare keys: Record<'space' | 'up' | 'w' | 'n', Phaser.Input.Keyboard.Key>;
  declare swapBg: Phaser.GameObjects.Rectangle;
  declare swapLabel: Phaser.GameObjects.Text;

  constructor() {
    super('Reel');
  }

  init(data: ReelData) {
    this.fishDef = data.fish;
    this.stats = data.stats ?? {};
    this.overrides = data.overrides ?? {};
    this.onDone = data.onDone;
    this.canSwap = !!data.canSwap; // the Null Rod: one swap per reel
    this.swapFn = data.swap;
    this.swapUsed = false;
  }

  create() {
    frameCamera(this, S, { x: 30, y: 24, w: 900, h: 480 });
    clearHold(); // a finger still down from the last tap must not count as holding
    this.p = makeReelParams(this.fishDef, this.stats, this.overrides);
    this.s = makeReelState(this.p);
    this.ended = false;
    this.bubbles = [];
    this.bubbleClock = 0;
    this.lastStruck = null;
    this.lastBlocked = 0;
    this.lastFreeze = 'idle';
    this.lastFlip = 'idle';

    this.add.rectangle(W / 2, H / 2, W * 4, H * 4, 0x0a0d1f, 0.6);
    this.gfx = this.add.graphics();
    this.fishImg = this.add.image(TX + TW / 2, toY(0.5), `fish_${this.fishDef.id}`).setScale(2);
    this.over = this.add.graphics().setDepth(5);
    this.boltGfx = this.add.graphics().setDepth(6);

    const tierName = tierLabel(this.fishDef);
    // one column of text, each line placed under the one before it
    let y = 64;
    const line = (t: string, size: number, color: string, gap = 12, extra: Phaser.Types.GameObjects.Text.TextStyle = {}) => {
      const o = this.add.text(56, y, tr(t), { fontFamily: FONT_HEAD, fontSize: `${Math.max(20, size)}px`, color, wordWrap: { width: 340 }, lineSpacing: 4, ...extra });
      y += o.height + gap;
      return o;
    };
    this.titleLine = line(`${tierName} fish on the line`, 26, '#ede9e0', 20, { fontStyle: '500' });
    line('Hold to lift the bar. Let go to drop it.', 18, '#a8dc72');
    line('Keep the fish inside the white bar.', 18, '#f2f6ff', 20);
    const warnings: Record<string, [string, string]> = {
      lightning: ['Dodge the lightning!', '#f2e06a'],
      freeze: ['Watch for the freeze!', '#9fe4ff'],
      flip: ['Controls can flip!', '#d9a8ff'],
      chill: ['Its breath chills your bar!', '#9fe4ff'],
    };
    this.warnings = warnings;
    this.warnY = y;
    const w = warnings[this.p.behavior!];
    this.warnLine = w ? line(w[0], 22, w[1], 12, { fontStyle: '500' }) : null;
    if (this.p.fireworks) line('Dodge the red lines! A hit drops you to 15%.', 22, '#ff6b76', 12, { fontStyle: '500' });
    if (this.p.wobble) line('The bar wobbles.', 18, '#d9a8ff');
    if (this.p.deepFreeze) line('Deep Freeze: the fish starts frozen.', 18, '#9fe4ff');
    if (this.p.immuneLightning) line('Conduction: lightning cannot hurt you.', 18, '#f2e06a');

    this.note = this.add.text(TX + TW / 2, TY - 22, '', { fontFamily: FONT_HEAD, fontSize: '24px', color: '#ffffff', stroke: '#1f3b4d', strokeThickness: 5 }).setOrigin(0.5).setDepth(8);
    this.banner = this.add.text(W / 2, H / 2, '', { fontFamily: FONT_HEAD, fontSize: '64px', color: '#f2b84b', fontStyle: '500', stroke: '#1f3b4d', strokeThickness: 8 }).setOrigin(0.5).setDepth(10);

    this.keys = this.input.keyboard!.addKeys({ space: 'SPACE', up: 'UP', w: 'W', n: 'N' }) as Reel['keys'];
    if (this.canSwap) this.makeSwapButton();
    this.cameras.main.fadeIn(150, 0, 0, 0);
    this.events.once('shutdown', () => this.input.keyboard!.removeAllKeys?.());
  }

  // The Null Rod: a button (or the N key) swaps the fish once per reel.
  makeSwapButton() {
    const bx = W - 190, by = H - 76; // tall enough for a thumb: about 44 px on a phone held sideways
    this.swapBg = this.add.rectangle(bx, by, 270, 68, 0x1b1f3a, 0.94).setStrokeStyle(3, 0x9fe4ff).setDepth(9).setInteractive({ useHandCursor: true });
    this.swapLabel = this.add.text(bx, by, tr('NULL: swap fish (N)'), { fontFamily: FONT_HEAD, fontSize: '22px', color: '#9fe4ff' }).setOrigin(0.5).setDepth(10);
    this.swapBg.on('pointerdown', () => this.useSwap());
    this.keys.n.on('down', () => this.useSwap());
  }

  useSwap() {
    if (this.ended || this.swapUsed || !this.canSwap) return;
    const next = this.swapFn?.(this.fishDef);
    if (!next) { this.swapLabel.setText(tr('Nothing answered')); return; }
    this.swapUsed = true;
    this.fishDef = next;
    const r = swapReel(this.s, this.stats, next, this.overrides);
    this.p = r.p;
    this.s = r.s;
    this.fishImg.setTexture(`fish_${next.id}`);
    this.titleLine.setText(tr(`${tierLabel(next)} fish on the line`));
    this.warnLine?.destroy();
    const w = this.warnings[this.p.behavior!];
    this.warnLine = w ? this.add.text(56, this.warnY, tr(w[0]), { fontFamily: FONT_HEAD, fontSize: '22px', color: w[1], fontStyle: '500' }) : null;
    this.swapBg.setAlpha(0.45).disableInteractive();
    this.swapLabel.setText(tr('NULL used')).setAlpha(0.6);
    this.cameras.main.flash(220, 160, 230, 255);
    this.shakeCam(200, 0.006);
    audio.play('flip');
  }

  shakeCam(ms: number, amount: number) {
    const k = settings.get().shake;
    if (k > 0) this.cameras.main.shake(ms, amount * k);
  }

  holding() {
    return isHeld() || this.keys.space.isDown || this.keys.up.isDown || this.keys.w.isDown;
  }

  update(_: number, delta: number) {
    if (this.ended) return;
    const dt = Math.min(delta / 1000, 0.05);
    stepReel(this.s, this.p, this.holding(), dt);
    this.render();
    if (this.s.result) this.finish(this.s.result === 'caught');
  }

  render() {
    const { s, p } = this;
    const g = this.gfx;
    g.clear();
    const o = this.over;
    o.clear();

    if (s.freeze.phase === 'warn' && this.lastFreeze !== 'warn') audio.play('freeze');
    if (s.flip.phase === 'warn' && this.lastFlip !== 'warn') audio.play('flip');
    this.lastFreeze = s.freeze.phase; this.lastFlip = s.flip.phase;
    const flipOn = s.flip.phase === 'on', flipWarn = s.flip.phase === 'warn';
    // a chill looks like a freeze (ice on the bar), but the bar still moves, only weakly
    const chillOn = s.chill.phase === 'on';
    const frzOn = s.freeze.phase === 'on' || chillOn, frzWarn = s.freeze.phase === 'warn' || s.chill.phase === 'warn';
    if (s.chill.phase === 'warn' && this.lastChill !== 'warn') audio.play('freeze');
    this.lastChill = s.chill.phase;

    // track
    g.fillStyle(0x000000, 0.3); g.fillRoundedRect(TX + 5, TY + 6, TW, TH, 10);
    g.fillStyle(flipOn ? 0x6a4fa0 : PAL.lake, 1); g.fillRoundedRect(TX, TY, TW, TH, 10);
    g.fillStyle(PAL.pond, 0.35);
    for (let i = 1; i < 8; i++) g.fillRect(TX + 8, TY + (TH / 8) * i, TW - 16, 2);

    // bar
    const bh = barNow(s, p) * TH;
    const by = toY(s.bar) - bh / 2;
    g.fillStyle(0x000000, 0.28); g.fillRoundedRect(TX + 6, by + 5, TW - 8, bh, 8);
    g.fillStyle(frzOn ? 0xcdeffc : 0xffffff, s.inBar ? 0.95 : 0.8); g.fillRoundedRect(TX + 4, by, TW - 8, bh, 8);
    if (s.inBar) { const pulse = 0.65 + 0.35 * Math.sin(s.time * 10); g.lineStyle(4, PAL.reed, 1); g.strokeRoundedRect(TX + 4, by, TW - 8, bh, 8); g.lineStyle(8, PAL.reed, 0.25 * pulse); g.strokeRoundedRect(TX, by - 4, TW, bh + 8, 11); }
    if (s.hitFlash > 0) { g.lineStyle(6, PAL.rust, s.hitFlash * 2); g.strokeRoundedRect(TX + 2, by - 2, TW - 4, bh + 4, 8); }

    // freeze: crystals on the bar while it is about to freeze and while frozen
    if (frzWarn || frzOn) {
      const a = frzOn ? 0.95 : 0.4 + 0.4 * Math.abs(Math.sin(s.time * 14));
      o.fillStyle(0xe4f8ff, a);
      for (let i = 0; i < 6; i++) {
        const x = TX + 12 + i * 15;
        o.fillTriangle(x - 6, by, x + 6, by, x, by - (frzOn ? 16 : 9));
        o.fillTriangle(x - 6, by + bh, x + 6, by + bh, x, by + bh + (frzOn ? 16 : 9));
      }
      if (frzOn) { o.lineStyle(4, 0x9fe4ff, 1); o.strokeRoundedRect(TX + 4, by, TW - 8, bh, 8); }
    }

    // progress meter
    const mx = TX + TW + 28;
    g.fillStyle(0x000000, 0.3); g.fillRoundedRect(mx + 4, TY + 5, 24, TH, 8);
    g.fillStyle(PAL.pond, 1); g.fillRoundedRect(mx, TY, 24, TH, 8);
    const fillH = Math.max(0, s.progress) * (TH - 8);
    g.fillStyle(s.progress < 0.2 ? PAL.rust : s.progress < 0.6 ? PAL.lantern : PAL.reed, 1);
    g.fillRoundedRect(mx + 4, TY + TH - 4 - fillH, 16, fillH, 5);
    if (p.fireworks) { g.fillStyle(0xdd4650, 1); g.fillRect(mx - 5, TY + TH - 4 - FIREWORK.hitProgress * (TH - 8), 34, 3); } // where a hit takes you
    if (p.lightning) { g.fillStyle(PAL.bone, 0.8); g.fillRect(mx - 3, TY + TH - 4 - 0.1 * (TH - 8), 30, 2); }

    // bubble trail behind the fish
    this.bubbleClock += 1;
    if (this.bubbleClock % 4 === 0 && s.fade > 0.5) this.bubbles.push({ x: TX + TW / 2 + (Math.random() - 0.5) * 30, y: toY(s.fish) + 8, r: 2 + Math.random() * 3, life: 1 });
    this.bubbles = this.bubbles.filter((b) => b.life > 0);
    this.bubbles.forEach((b) => {
      b.life -= 0.025; b.y -= 0.9; b.x += Math.sin(b.life * 14) * 0.5;
      g.lineStyle(1.5, 0xffffff, b.life * 0.6); g.strokeCircle(b.x, b.y, b.r);
    });

    // fish
    const fy = toY(s.fish);
    this.fishImg.setPosition(TX + TW / 2, fy);
    this.fishImg.setAlpha(s.fade);
    this.fishImg.setAngle(s.fishFrozen > 0 ? 0 : Math.sin(s.time * 9) * 6 + s.fishV * 14);
    if (s.fishFrozen > 0) {
      o.fillStyle(0xcdeffc, 0.55); o.fillRoundedRect(TX + TW / 2 - 52, fy - 34, 104, 68, 10);
      o.lineStyle(3, 0xffffff, 0.9); o.strokeRoundedRect(TX + TW / 2 - 52, fy - 34, 104, 68, 10);
    }

    // flipped controls: tinted track, arrows that swap direction
    if (flipOn || flipWarn) {
      const a = flipOn ? 0.9 : 0.35 + 0.4 * Math.abs(Math.sin(s.time * 14));
      o.fillStyle(0xd9a8ff, a);
      [[-34, -1], [TW + 34, 1]].forEach(([dx]) => {
        const x = TX + dx; const y = TY + TH / 2;
        o.fillTriangle(x, y - 40, x - 12, y - 18, x + 12, y - 18);
        o.fillTriangle(x, y + 40, x - 12, y + 18, x + 12, y + 18);
        o.fillRect(x - 3, y - 18, 6, 36);
      });
    }
    this.note.setText(tr(chillOn ? 'Chilled!' : frzOn ? 'Frozen!' : frzWarn ? 'Freezing…' : flipOn ? 'Flipped!' : flipWarn ? 'Flipping…' : s.fishFrozen > 0 && p.deepFreeze ? 'Fish frozen' : ''));
    this.note.setColor(frzOn || frzWarn ? '#bfefff' : flipOn || flipWarn ? '#e6c8ff' : '#ffffff');

    // lightning
    if (s.bolt?.struck && this.lastStruck !== s.bolt) {
      this.lastStruck = s.bolt;
      audio.play('lightning');
      if (!p.immuneLightning) { this.shakeCam(260, 0.012); this.cameras.main.flash(180, 255, 250, 200); }
    }
    if (s.blocked > 0) {
      const k = s.blocked / 0.5;
      o.lineStyle(6, 0xf2e06a, k); o.strokeRoundedRect(TX - 6, by - 6, TW + 4, bh + 12, 12);
      o.fillStyle(0xf2e06a, k * 0.25); o.fillRoundedRect(TX - 6, by - 6, TW + 4, bh + 12, 12);
    }
    const b = this.boltGfx;
    b.clear();
    this.drawRockets(b);
    if (s.bolt) {
      const y = toY(s.bolt.y);
      const z = p.bolt;
      if (s.bolt.age < z.warn) {
        const k = s.bolt.age / z.warn;
        b.fillStyle(0xf2e06a, 0.15 + 0.3 * Math.abs(Math.sin(k * 14)));
        b.fillRect(TX - 150, y - z.boltHalfHeight * TH, TW + 300, z.boltHalfHeight * TH * 2);
        b.fillStyle(0xf2e06a, 1);
        b.fillTriangle(TX - 150, y - 12, TX - 120, y, TX - 150, y + 12);
        b.fillTriangle(TX + TW + 150, y - 12, TX + TW + 120, y, TX + TW + 150, y + 12);
      } else {
        b.lineStyle(9, 0xffffff, 1);
        b.beginPath(); b.moveTo(TX - 160, y);
        for (let x = TX - 160; x < TX + TW + 160; x += 26) b.lineTo(x + 13, y + (((x / 26) | 0) % 2 ? -22 : 22));
        b.strokePath();
        b.lineStyle(4, 0xf2e06a, 1); b.strokePath();
      }
    }
  }

  // A dashed red line shows the path, then the firework flies along it and bursts on the far side. Drawn in 3-pixel blocks.
  drawRockets(g: Phaser.GameObjects.Graphics) {
    const Q = 3, colors = [0xff5f7a, 0xffd76a, 0x6fe3ff, 0xb98cff];
    const x0 = TX - 130, x1 = TX + TW + 130; // clear of the text on the left
    for (const r of this.s.rockets as (Rocket & { launched?: boolean; felt?: boolean })[]) {
      const y = Math.round(toY(r.y) / Q) * Q;
      const color = colors[Math.floor(r.y * 97) % 4];
      const from = r.from > 0 ? x0 : x1, to = r.from > 0 ? x1 : x0;
      const block = (x: number, dy: number, w: number, h: number, c: number) => { g.fillStyle(c, 1); g.fillRect(x, y + dy, w, h); };
      if (r.age < FIREWORK.warn) {
        const step = Math.floor(this.s.time * 14) % 2 ? 0 : Q * 2;
        for (let x = x0 + step; x < x1; x += Q * 6) { block(x - Q, -Q * 1.5, Q * 5, Q * 3, 0x0a0d1f); block(x, -Q / 2, Q * 3, Q, 0xff3b4a); }
        block(r.from > 0 ? x0 - Q * 11 : x1 + Q, -Q * 2, Q * 10, Q * 4, 0x0a0d1f);
        block(r.from > 0 ? x0 - Q * 10 : x1 + Q * 2, -Q, Q * 8, Q * 2, color);
        continue;
      }
      const k = (r.age - FIREWORK.warn) / FIREWORK.fly;
      if (r.launched !== true) { r.launched = true; audio.play('cast'); }
      if (k <= 1) {
        const x = Math.round((from + (to - from) * k) / Q) * Q;
        for (let i = 1; i < 12; i++) block(x - r.from * i * Q * 3, ((i * 7) % 3 - 1) * Q, Q * 2, Q, i < 5 ? 0xffd76a : 0xffab3d);
        block(x - Q * 5, -Q * 2, Q * 10, Q * 4, 0x0a0d1f);
        block(x - Q * 4, -Q, Q * 8, Q * 2, color);
      } else {
        const t = (r.age - FIREWORK.warn - FIREWORK.fly) / 0.5;
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * Math.PI * 2, d = (12 + 38 * (1 - (1 - t) ** 3)) * (i % 2 ? 1 : 0.7);
          if (t > 0.6 && i % 3 === 0) continue;
          g.fillStyle(i % 4 ? color : 0xffffff, 1);
          g.fillRect(Math.round((to + Math.cos(a) * d) / Q) * Q, Math.round((y + Math.sin(a) * d + t * t * 14) / Q) * Q, Q, Q);
        }
      }
      if (r.hit && !r.felt) { r.felt = true; audio.play('lightning'); this.shakeCam(240, 0.01); }
    }
  }

  finish(success: boolean) {
    this.ended = true;
    this.banner.setText(tr(success ? 'Caught!' : 'It got away'));
    this.banner.setColor(success ? '#f2b84b' : '#e9806a');
    if (success) confetti(this, W / 2, H / 2 - 40, [0xf2b84b, 0x9bb86b, 0xede9e0, 0x3f7f8c, 0xe9806a]);
    else this.shakeCam(220, 0.006);
    this.tweens.add({ targets: this.banner, scale: { from: 0.6, to: 1 }, duration: 220, ease: 'Back.Out' });
    this.time.delayedCall(success ? 650 : 900, () => {
      const done = this.onDone;
      this.scene.stop();
      done?.(success, this.fishDef);
    });
  }
}
