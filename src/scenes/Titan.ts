import { tr } from '../systems/lang.ts';
import Phaser from 'phaser';
import { isHeld, clearHold } from '../systems/hold.ts';
import { S } from '../art/scale.ts';
import { frameCamera } from '../art/view.ts';
import { art } from '../art/raster.ts';
import { PAL, FONT_HEAD } from '../art/theme.ts';
import { W, H } from '../art/lakeArt.ts';
import { settings } from '../systems/settings.ts';
import { audio } from '../systems/audio.ts';
import { makeReelParams, makeReelState, stepReel, barNow } from '../systems/reelSim.ts';
import * as titan from '../online/titan.ts';
import type { ReelParams, ReelPhase, ReelState, ReelStats } from '../systems/reelSim.ts';

interface Boss { hp: number; maxHp: number; status: string; top?: { name: string; damage: number }[]; joined?: number; winners?: { name: string }[] }
export interface TitanResult { reason: string; winners: { name: string }[]; damage: number; strikes: number }
export interface TitanData { stats?: ReelStats; onDone?: (res: TitanResult) => void }

// The Sea Titan fight. It is the reel minigame again, but longer and meaner: every landed strike is
// worth 100 damage to a shared health bar, and the bar only moves when the SERVER believes the strike.
const TX = 330; // track left edge
const TW = 100;
const TY = 134;
const TH = 366;
const toY = (n: number) => TY + n * TH;
const MOVES = ['lightning', 'flip', 'freeze']; // the Titan changes its attack after every strike
const HEARTBEAT_EVERY = 1.7;
const POLL_EVERY = 3;
const FAIL_LIMIT = 4;

// A stand-in "fish" so the normal reel rules can be reused with Titan numbers.
const titanFish = (move: string) => ({ tier: 6, reel: { behavior: move, speedMul: 1.0 } });
const TITAN_TUNING = { fillPerSec: 0.075, drainPerSec: 0.07, barSize: 0.2, fishSpeed: 0.62, startProgress: 0.3 };

export class Titan extends Phaser.Scene {
  declare stats: ReelStats;
  declare onDone: TitanData['onDone'];
  declare moveIdx: number;
  declare strikes: number;
  declare ended: boolean;
  declare boss: Boss | null;
  declare myDamage: number;
  declare pollIn: number;
  declare failures: number;
  declare beatIn: number;
  declare stagger: number;
  declare lastStruck: ReelState['bolt'];
  declare lastFreeze: ReelPhase['phase'];
  declare lastFlip: ReelPhase['phase'];
  declare hpShown: number | null;
  declare t: number;
  declare back: Phaser.GameObjects.Graphics;
  declare titanImg: Phaser.GameObjects.Image;
  declare gfx: Phaser.GameObjects.Graphics;
  declare over: Phaser.GameObjects.Graphics;
  declare boltGfx: Phaser.GameObjects.Graphics;
  declare title: Phaser.GameObjects.Text;
  declare hpText: Phaser.GameObjects.Text;
  declare note: Phaser.GameObjects.Text;
  declare help: Phaser.GameObjects.Text;
  declare mine: Phaser.GameObjects.Text;
  declare board: Phaser.GameObjects.Text;
  declare banner: Phaser.GameObjects.Text;
  declare floaters: { x: number; y: number; text: string; life: number }[];
  declare floatText: Phaser.GameObjects.Text;
  declare beat: number;
  declare leave: Phaser.GameObjects.Text;
  declare keys: Record<'space' | 'up' | 'w' | 'esc', Phaser.Input.Keyboard.Key>;
  declare p: ReelParams;
  declare s: ReelState;

  constructor() {
    super('Titan');
  }

  init(data: TitanData) {
    this.stats = data.stats ?? {};
    this.onDone = data.onDone;
  }

  create() {
    frameCamera(this, S, { x: 0, y: 0, w: 960, h: 540 });
    clearHold(); // a finger still down from the last tap must not count as holding
    this.moveIdx = 0;
    this.strikes = 0;
    this.ended = false;
    this.boss = null;
    this.myDamage = 0;
    this.pollIn = 0;
    this.failures = 0;
    this.beatIn = 0.4;
    this.stagger = 0;
    this.lastStruck = null;
    this.lastFreeze = 'idle';
    this.lastFlip = 'idle';
    this.hpShown = null;
    this.t = 0;

    this.add.rectangle(W / 2, H / 2, W * 4, H * 4, 0x0a0d1f, 0.92);
    this.back = this.add.graphics();
    if (!this.textures.exists('titan-px') && art.titan) this.textures.addImage('titan-px', art.titan)!.setFilter(Phaser.Textures.FilterMode.NEAREST);
    this.titanImg = this.add.image(740, 540, 'titan-px').setOrigin(0.5, 1).setAlpha(0.85);
    this.gfx = this.add.graphics().setDepth(2);
    this.over = this.add.graphics().setDepth(5);
    this.boltGfx = this.add.graphics().setDepth(6);

    const style = (size: number, color: string, extra: Phaser.Types.GameObjects.Text.TextStyle = {}) => ({ fontFamily: FONT_HEAD, fontSize: `${size}px`, color, ...extra });
    this.title = this.add.text(W / 2, 14, tr('The Sea Titan'), style(30, '#ede9e0', { fontStyle: '500' })).setOrigin(0.5, 0).setDepth(8);
    this.hpText = this.add.text(W / 2, 76, '', style(18, '#ede9e0')).setOrigin(0.5, 0).setDepth(8);
    this.note = this.add.text(TX + TW / 2, TY - 20, '', style(22, '#ffffff', { stroke: '#1f3b4d', strokeThickness: 5 })).setOrigin(0.5).setDepth(8);
    this.help = this.add.text(40, 150, tr('Hold to lift the bar.\nKeep the Titan\'s eye inside it to land a strike.\n\nEvery strike is 100 damage for everyone.'), style(17, '#cfd8d3', { lineSpacing: 6, wordWrap: { width: 250 } })).setDepth(8);
    this.mine = this.add.text(40, 370, '', style(20, '#f2b84b', { lineSpacing: 6 })).setDepth(8);
    this.board = this.add.text(640, 128, '', style(18, '#ede9e0', { lineSpacing: 5, stroke: '#0a0d1f', strokeThickness: 5 })).setDepth(8);
    this.banner = this.add.text(W / 2, H / 2, '', style(46, '#f2b84b', { fontStyle: '500', stroke: '#1f3b4d', strokeThickness: 8, align: 'center', wordWrap: { width: 820 } })).setOrigin(0.5).setDepth(10);
    this.floaters = [];
    this.floatText = this.add.text(0, 0, '', style(26, '#f2b84b', { stroke: '#1f3b4d', strokeThickness: 4 })).setDepth(9).setVisible(false);
    this.beat = 0;

    this.leave = this.add.text(W - 24, 26, tr('Leave'), style(20, '#ede9e0', { backgroundColor: '#1f3b4d', padding: { x: 14, y: 8 } })).setOrigin(1, 0).setDepth(12).setInteractive({ useHandCursor: true });
    this.leave.on('pointerdown', (p: Phaser.Input.Pointer, x: number, y: number, e?: Phaser.Types.Input.EventData) => { e?.stopPropagation?.(); this.end('left'); });

    this.keys = this.input.keyboard!.addKeys({ space: 'SPACE', up: 'UP', w: 'W', esc: 'ESC' }) as Titan['keys'];
    this.keys.esc.on('down', () => this.end('left'));
    this.newAttempt();
    this.refresh();
    this.cameras.main.fadeIn(300, 0, 0, 0);
    this.events.once('shutdown', () => this.input.keyboard!.removeAllKeys?.());
  }

  shakeCam(ms: number, amount: number) {
    const k = settings.get().shake;
    if (k > 0) this.cameras.main.shake(ms, amount * k);
  }

  holding() {
    return isHeld() || this.keys.space.isDown || this.keys.up.isDown || this.keys.w.isDown;
  }

  move() { return MOVES[this.moveIdx % MOVES.length]; }

  newAttempt() {
    this.p = makeReelParams(titanFish(this.move()), { ...this.stats }, TITAN_TUNING);
    this.s = makeReelState(this.p);
    this.lastStruck = null;
  }

  async refresh() {
    const b = await titan.fetchBoss();
    if (this.ended) return;
    if (!b) {
      this.failures += 1;
      if (this.failures >= FAIL_LIMIT) this.end('offline');
      return;
    }
    this.failures = 0;
    this.boss = b;
    if (b.status !== 'active' && b.status !== 'settling') this.end(b.status);
  }

  update(_: number, delta: number) {
    if (this.ended) { this.render(0); return; }
    const dt = Math.min(delta / 1000, 0.05);
    this.t += dt;
    this.pollIn -= dt;
    if (this.pollIn <= 0) { this.pollIn = POLL_EVERY; this.refresh(); }
    this.beatIn -= dt;
    if (this.beatIn <= 0) { this.beatIn = HEARTBEAT_EVERY; audio.play('heartbeat'); this.shakeCam(260, 0.004); this.beat = 1; }
    this.beat = Math.max(0, (this.beat ?? 0) - dt * 3);

    if (this.stagger > 0) {
      this.stagger -= dt;
      if (this.stagger <= 0) { this.banner.setText(''); this.newAttempt(); }
    } else {
      stepReel(this.s, this.p, this.holding(), dt);
      if (this.s.result === 'caught') this.landStrike();
      else if (this.s.result === 'escaped') this.shakenOff();
    }
    this.render(dt);
  }

  landStrike() {
    this.strikes += 1;
    this.moveIdx += 1;
    this.stagger = 0.8;
    this.banner.setText(tr('Strike!')).setColor('#f2b84b').setScale(0.7);
    this.tweens.add({ targets: this.banner, scale: 1, duration: 200, ease: 'Back.Out' });
    this.shakeCam(320, 0.012);
    audio.play('hit');
    titan.strike(1).then((r) => {
      if (this.ended) return;
      if (r.ok) {
        this.myDamage = r.myDamage;
        this.boss = { ...(this.boss ?? {}), hp: r.hp, maxHp: r.maxHp, status: r.status };
        this.floaters.push({ x: TX + TW / 2, y: toY(this.s.fish) - 20, text: '-100', life: 1 });
        this.refresh();
      } else if (r.error === 'too_fast') {
        this.floaters.push({ x: TX + TW / 2, y: toY(0.5), text: 'too fast', life: 1 });
      } else if (r.error === 'not_active') {
        this.refresh();
      } else {
        this.failures += 1;
        if (this.failures >= FAIL_LIMIT) this.end('offline');
      }
    });
  }

  shakenOff() {
    this.stagger = 1.2;
    this.banner.setText(tr('The Titan shook you off')).setColor('#e9806a').setScale(1);
    this.shakeCam(260, 0.008);
    audio.play('lost');
  }

  render(dt: number) {
    const { s, p } = this;
    const g = this.gfx;
    const o = this.over;
    g.clear(); o.clear(); this.back.clear();
    const beat = this.beat ?? 0;

    // The Titan rises behind everything, swelling a little with each heartbeat and flinching when it is hit.
    const flinch = this.stagger > 0 ? 9 : 0;
    this.titanImg.setPosition(740 + Math.round((Math.sin(this.t * 0.6) * 12) / 3) * 3 + flinch, 552 + Math.round((Math.sin(this.t * 0.9) * 9) / 3) * 3).setScale(beat > 0.5 ? 4.05 : 4).setTint(this.stagger > 0 ? 0xff9a9a : 0xffffff);

    // health bar across the top
    const boss = this.boss;
    const hpPct = boss ? Math.max(0, boss.hp) / boss.maxHp : 1;
    if (this.hpShown == null) this.hpShown = hpPct;
    this.hpShown += (hpPct - this.hpShown) * Math.min(1, dt * 6);
    g.fillStyle(0x000000, 0.4); g.fillRoundedRect(W / 2 - 300, 60, 600, 12, 6);
    g.fillStyle(PAL.rust, 1); g.fillRoundedRect(W / 2 - 300, 60, Math.max(0, 600 * this.hpShown), 12, 6);
    this.hpText.setText(tr(boss ? `${Math.max(0, boss.hp).toLocaleString('en-US')} / ${boss.maxHp.toLocaleString('en-US')} health` : 'Finding the Titan…'));
    this.mine.setText(tr(`Your damage\n${this.myDamage.toLocaleString('en-US')}\nStrikes landed: ${this.strikes}`));
    this.board.setText(boss?.top?.length ? [tr('Top damage'), ...boss.top.map((t, i) => `${i + 1}. ${t.name}  ${t.damage.toLocaleString('en-US')}`), '', tr(`${boss.joined ?? 0} fighting`)].join('\n') : '');

    // track
    const flipOn = s.flip.phase === 'on', flipWarn = s.flip.phase === 'warn';
    const frzOn = s.freeze.phase === 'on', frzWarn = s.freeze.phase === 'warn';
    if (s.freeze.phase === 'warn' && this.lastFreeze !== 'warn') audio.play('freeze');
    if (s.flip.phase === 'warn' && this.lastFlip !== 'warn') audio.play('flip');
    this.lastFreeze = s.freeze.phase; this.lastFlip = s.flip.phase;
    g.fillStyle(0x000000, 0.3); g.fillRoundedRect(TX + 5, TY + 6, TW, TH, 10);
    g.fillStyle(flipOn ? 0x6a4fa0 : PAL.lake, 1); g.fillRoundedRect(TX, TY, TW, TH, 10);
    g.fillStyle(PAL.pond, 0.35);
    for (let i = 1; i < 8; i++) g.fillRect(TX + 8, TY + (TH / 8) * i, TW - 16, 2);

    const bh = barNow(s, p) * TH;
    const by = toY(s.bar) - bh / 2;
    g.fillStyle(frzOn ? 0xcdeffc : 0xffffff, s.inBar ? 0.95 : 0.8); g.fillRoundedRect(TX + 4, by, TW - 8, bh, 8);
    if (s.inBar) { g.lineStyle(4, PAL.reed, 1); g.strokeRoundedRect(TX + 4, by, TW - 8, bh, 8); }
    if (s.hitFlash > 0) { g.lineStyle(6, PAL.rust, s.hitFlash * 2); g.strokeRoundedRect(TX + 2, by - 2, TW - 4, bh + 4, 8); }
    if (frzWarn || frzOn) {
      o.fillStyle(0xe4f8ff, frzOn ? 0.95 : 0.4 + 0.4 * Math.abs(Math.sin(s.time * 14)));
      for (let i = 0; i < 6; i++) { const x = TX + 12 + i * 15; o.fillTriangle(x - 6, by, x + 6, by, x, by - (frzOn ? 16 : 9)); o.fillTriangle(x - 6, by + bh, x + 6, by + bh, x, by + bh + (frzOn ? 16 : 9)); }
    }
    if (flipOn || flipWarn) {
      o.fillStyle(0xd9a8ff, flipOn ? 0.9 : 0.35 + 0.4 * Math.abs(Math.sin(s.time * 14)));
      [[-34], [TW + 34]].forEach(([dx]) => { const x = TX + dx; const y = TY + TH / 2; o.fillTriangle(x, y - 40, x - 12, y - 18, x + 12, y - 18); o.fillTriangle(x, y + 40, x - 12, y + 18, x + 12, y + 18); o.fillRect(x - 3, y - 18, 6, 36); });
    }

    // progress
    const mx = TX + TW + 28;
    g.fillStyle(PAL.pond, 1); g.fillRoundedRect(mx, TY, 24, TH, 8);
    const fillH = Math.max(0, s.progress) * (TH - 8);
    g.fillStyle(s.progress < 0.2 ? PAL.rust : s.progress < 0.6 ? PAL.lantern : PAL.reed, 1);
    g.fillRoundedRect(mx + 4, TY + TH - 4 - fillH, 16, fillH, 5);
    if (p.lightning) { g.fillStyle(PAL.bone, 0.8); g.fillRect(mx - 3, TY + TH - 4 - 0.1 * (TH - 8), 30, 2); }

    // the Titan's eye, which is what you keep inside the bar
    const fy = toY(s.fish);
    g.fillStyle(0xf2b84b, s.fade); g.fillCircle(TX + TW / 2, fy, 20);
    g.fillStyle(0x0b1a24, s.fade); g.fillEllipse(TX + TW / 2, fy, 7, 28);

    this.note.setText(tr(frzOn ? 'Frozen!' : frzWarn ? 'Freezing…' : flipOn ? 'Flipped!' : flipWarn ? 'Flipping…' : p.lightning ? 'Dodge the lightning' : ''));

    // lightning
    if (s.bolt?.struck && this.lastStruck !== s.bolt) {
      this.lastStruck = s.bolt;
      audio.play('lightning');
      if (!p.immuneLightning) { this.shakeCam(280, 0.014); this.cameras.main.flash(180, 255, 250, 200); }
    }
    const bg = this.boltGfx;
    bg.clear();
    if (s.bolt) {
      const y = toY(s.bolt.y); const z = p.bolt;
      if (s.bolt.age < z.warn) {
        bg.fillStyle(0xf2e06a, 0.15 + 0.3 * Math.abs(Math.sin((s.bolt.age / z.warn) * 14)));
        bg.fillRect(TX - 110, y - z.boltHalfHeight * TH, TW + 220, z.boltHalfHeight * TH * 2);
      } else {
        bg.lineStyle(9, 0xffffff, 1); bg.beginPath(); bg.moveTo(TX - 120, y);
        for (let x = TX - 120; x < TX + TW + 120; x += 26) bg.lineTo(x + 13, y + (((x / 26) | 0) % 2 ? -22 : 22));
        bg.strokePath();
      }
    }

    // floating damage numbers
    this.floaters = this.floaters.filter((f) => f.life > 0);
    this.floaters.forEach((f) => { f.life -= dt * 1.2; f.y -= dt * 40; });
    const top = this.floaters[this.floaters.length - 1];
    this.floatText.setVisible(!!top);
    if (top) this.floatText.setText(tr(top.text)).setPosition(top.x + 40, top.y).setAlpha(Math.max(0, top.life));
  }

  end(reason: string) {
    if (this.ended) return;
    this.ended = true;
    const winners = this.boss?.winners ?? [];
    const names = winners.map((w) => w.name);
    const text = {
      defeated: names.length ? `The Sea Titan was defeated!\nFinal catch by ${names.join(' and ')}` : 'The Sea Titan was defeated!',
      escaped: 'The Sea Titan sank back into the deep.',
      offline: 'Lost the connection to the world.',
      left: 'You left the fight.',
    }[reason] ?? 'The fight is over.';
    this.banner.setText(tr(text)).setColor(reason === 'defeated' ? '#f2b84b' : '#ede9e0').setScale(0.8);
    this.tweens.add({ targets: this.banner, scale: 1, duration: 240, ease: 'Back.Out' });
    if (reason === 'defeated') audio.play('rare');
    this.time.delayedCall(reason === 'left' ? 350 : 3200, () => {
      const done = this.onDone;
      this.scene.stop();
      done?.({ reason, winners, damage: this.myDamage, strikes: this.strikes });
    });
  }
}
