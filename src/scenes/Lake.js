import { boostActive } from '../systems/nyclock.js';
import { NEWYEAR } from '../../shared/newyear.js';
import Phaser from 'phaser';
import { fitCamera } from '../art/scale.js';
import { balance } from '../data/balance.js';
import { fish, fishById } from '../data/fish.js';
import { locationById } from '../data/locations.js';
import { PAL } from '../art/theme.js';
import { W, LAKE, drawLake } from '../art/lakeArt.js';
import { drawFisher } from '../art/fisher.js';
import { WeatherFx } from '../art/weatherFx.js';
import { SkinFx } from '../art/skinFx.js';
import { splash } from '../art/fx.js';
import { TrailFx } from '../art/trailFx.js';
import { conditions, conditionsHere } from '../systems/world.js';
import { rollSecret } from '../systems/secret.js';
import { pickFish, rollJunk } from '../systems/roll.js';
import { biteWait } from '../systems/bite.js';
import { currentRod, currentBoat, recordCatch, recordJunk, consumeBait, setZone, activeSkin, travelTo } from '../systems/actions.js';
import { store } from '../systems/store.js';
import { settings } from '../systems/settings.js';
import { audio } from '../systems/audio.js';
import { bus } from '../systems/bus.js';
import { showCatch, showJunk, showMasteryDone, toast } from '../ui/overlays.js';
import * as net from '../online/net.js';
import * as titan from '../online/titan.js';
import { rodContext } from '../systems/rodEffects.js';
import { fx } from '../systems/adminState.js';
import * as friendship from '../online/friendship.js';
import * as christmas from '../systems/christmas.js';
import { STALL } from '../art/spikesArt.js';
import { openFrostShop } from '../ui/frostshop.js';
import { openNullShop } from '../ui/nullshop.js';
import { NULL_STALL } from '../art/nullArt.js';
import * as nullbiome from '../systems/nullbiome.js';
import { pStart, pEnd } from '../systems/profile.js';
import { MASTERY } from '../data/mastery.js';
import { onEscape, swapFish } from '../systems/mastery.js';

const BASE_TIP = { x: LAKE.rodTip.x, y: LAKE.rodTip.y };

export class Lake extends Phaser.Scene {
  constructor() {
    super('Lake');
  }

  create() {
    fitCamera(this);
    const saved = store.get();
    this.loc = saved.location;
    this.zone = saved.zone;
    this.spot = saved.spot;
    this.bg = this.add.graphics();
    this.fxGfx = this.add.graphics().setDepth(4);
    this.darkGfx = this.add.graphics().setDepth(8);
    this.fisher = this.add.graphics().setDepth(3);
    this.rodGfx = this.add.graphics().setDepth(5);
    this.lineGfx = this.add.graphics().setDepth(6);
    this.skinFx = new SkinFx(this);
    this.trail = new TrailFx();
    this.weatherFx = new WeatherFx(this);
    this.state = 'idle'; // idle | casting | waiting | bite | minigame | result | travel
    this.menuOpen = false;
    this.swing = 0;
    this.bait = null; // bait used for the current cast
    this.lastClockSecond = -1;
    this.env = { ...conditions(), location: this.loc, zone: this.zone, boat: saved.boat };
    this.bobber = { x: BASE_TIP.x, y: BASE_TIP.y, dip: 0, landed: false, ripple: 0 };
    this.shadows = Array.from({ length: 4 }, (_, i) => ({ x: Math.random() * W, y: 360 + i * 28, v: (i % 2 ? -1 : 1) * (14 + i * 6) }));
    this.flies = Array.from({ length: 16 }, (_, i) => ({ x: 80 + ((i * 173) % 820), y: 300 + ((i * 59) % 190), p: i * 1.7, s: 0.4 + (i % 4) * 0.15 }));

    this.bang = this.add.text(0, 0, '!', { fontFamily: 'Fredoka', fontSize: '72px', color: '#f2b84b', stroke: '#1f3b4d', strokeThickness: 9, fontStyle: '500' }).setOrigin(0.5).setDepth(9).setVisible(false);
    this.cameras.main.fadeIn(500, 15, 32, 44);
    this.scheduleLeap();
    bus.emit('state', this.state);
    audio.setMood({ location: this.loc, night: this.env.night, weather: this.env.weather });

    this.spaceKey = this.input.keyboard.addKey('SPACE');
    this.spaceKey.on('down', () => this.press());
    this.input.on('pointerdown', (p) => {
      // tapping the trader's stall opens the shop instead of casting
      if (this.state === 'idle' && !this.menuOpen && this.loc === 'spikes' && this.zone === 'near' && christmas.isActive() && STALL.contains(p.worldX, p.worldY)) return openFrostShop();
      if (this.state === 'idle' && !this.menuOpen && this.loc === 'null' && this.zone === 'near' && nullbiome.isOpen() && NULL_STALL.contains(p.worldX, p.worldY)) return openNullShop();
      if (this.state === 'idle' || this.state === 'waiting') this.press();
    });

    this.offs = [
      bus.on('cast', () => this.press()),
      bus.on('menu', (open) => { this.menuOpen = open; }),
      bus.on('lab-start', (d) => this.startLab(d)),
      bus.on('titan-start', () => this.startTitan()),
      store.subscribe((s) => {
        // the save can change again while we are on the way (a background save): that must not start the same trip twice
        if (this.state === 'travel' && this.heading === `${s.location}/${s.zone}`) return;
        if (s.location !== this.loc) this.travel(s.location);
        else if (s.zone !== this.zone) this.sail(s.zone);
        else if (s.spot !== this.spot) { this.spot = s.spot; if (s.spot) toast('You arrive at the spot'); }
      }),
    ];
    this.events.once('shutdown', () => this.offs.forEach((off) => off()));
  }

  shakeCam(ms, amount) {
    const k = settings.get().shake;
    if (k > 0) this.cameras.main.shake(ms, amount * k);
  }

  // Moving to another water: fade out, swap the scenery, fade back in.
  travel(to) {
    if (this.state === 'minigame' || this.state === 'result') return;
    this.heading = `${to}/${store.get().zone}`;
    this.biteTimer?.remove();
    this.state = 'travel';
    bus.emit('state', this.state);
    audio.play('sail');
    this.cameras.main.fadeOut(280, 15, 32, 44);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.loc = to;
      this.zone = store.get().zone;
      this.spot = store.get().spot;
      this.bobber = { x: BASE_TIP.x, y: BASE_TIP.y, dip: 0, landed: false, ripple: 0 };
      this.state = 'idle';
      bus.emit('state', this.state);
      this.cameras.main.fadeIn(420, 15, 32, 44);
      toast(`Welcome to ${locationById(to).name}`);
      audio.setMood({ location: to });
    });
  }

  // Rowing out to the far zone, or back to the pier. The faster boat takes less time.
  sail(to) {
    if (this.state === 'minigame' || this.state === 'result') return;
    this.heading = `${this.loc}/${to}`;
    this.biteTimer?.remove();
    this.state = 'travel';
    bus.emit('state', this.state);
    const seconds = currentBoat()?.travelSeconds ?? 1.5;
    toast(to === 'far' ? (seconds > 2 ? 'Rowing out…' : 'Heading out…') : 'Heading back…');
    audio.play('sail');
    this.cameras.main.fadeOut(300, 15, 32, 44);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.time.delayedCall(Math.max(0.2, seconds - 0.7) * 1000, () => {
        this.zone = to;
        this.spot = store.get().spot;
        this.bobber = { x: BASE_TIP.x, y: BASE_TIP.y, dip: 0, landed: false, ripple: 0 };
        this.state = 'idle';
        bus.emit('state', this.state);
        this.cameras.main.fadeIn(420, 15, 32, 44);
      });
    });
  }

  // A fish occasionally jumps out of the water, just to keep the lake alive.
  scheduleLeap() {
    this.time.delayedCall(Phaser.Math.Between(3500, 8000), () => {
      if (this.state === 'idle' || this.state === 'waiting') this.leap();
      this.scheduleLeap();
    });
  }

  leap() {
    const pool = fish.filter((x) => x.tier <= 1 && x.loc.includes(this.loc) && !x.req && !x.zone);
    if (!pool.length) return;
    const f = Phaser.Utils.Array.GetRandom(pool);
    const w = LAKE.water;
    const x = Phaser.Math.Between(w.x1 - 60, w.x2);
    const y = Phaser.Math.Between(w.y1 - 10, w.y2);
    const dir = Math.random() < 0.5 ? 1 : -1;
    const img = this.add.image(x, y, `fish_${f.id}`).setDepth(4).setScale(0.38 * dir, 0.38).setAlpha(0.95);
    splash(this, x, y, { size: 0.7, depth: 4 });
    const t = { v: 0 };
    this.tweens.add({
      targets: t, v: 1, duration: 900, ease: 'Linear',
      onUpdate: () => {
        img.x = x + dir * t.v * 90;
        img.y = y - Math.sin(t.v * Math.PI) * 120;
        img.setRotation(dir * (-0.9 + t.v * 1.8) * 0.9);
      },
      onComplete: () => { splash(this, img.x, y, { size: 0.7, depth: 4 }); img.destroy(); },
    });
  }

  // One button for everything: cast when idle, pull the line back while waiting.
  press() {
    if (this.menuOpen) return;
    if (this.state === 'idle') this.cast();
    else if (this.state === 'waiting') this.reelBackIn();
  }

  cast() {
    this.state = 'casting';
    bus.emit('state', this.state);
    this.bait = consumeBait(); // uses up one bait if one is selected
    audio.play('cast');
    const w = LAKE.water;
    const tx = Phaser.Math.Between(w.x1, w.x2);
    const ty = Phaser.Math.Between(w.y1, w.y2);
    this.bobber = { x: BASE_TIP.x, y: BASE_TIP.y, dip: 0, landed: false, ripple: 0 };
    // wind up, then whip forward and let go
    this.tweens.add({ targets: this, swing: -1, duration: 200, ease: 'Sine.Out' });
    this.tweens.add({ targets: this, swing: 1, duration: 170, delay: 200, ease: 'Cubic.In' });
    this.tweens.add({ targets: this, swing: 0, duration: 420, delay: 370, ease: 'Back.Out' });
    this.time.delayedCall(370, () => {
      const from = { x: BASE_TIP.x + 24, y: BASE_TIP.y + 30 };
      const t = { v: 0 };
      this.tweens.add({
        targets: t, v: 1, duration: 700, ease: 'Sine.Out',
        onUpdate: () => {
          this.bobber.x = Phaser.Math.Linear(from.x, tx, t.v);
          this.bobber.y = Phaser.Math.Linear(from.y, ty, t.v) - Math.sin(t.v * Math.PI) * 130;
        },
        onComplete: () => {
          if (this.state !== 'casting') return;
          this.bobber.x = tx; this.bobber.y = ty; this.bobber.landed = true; this.bobber.ripple = 1;
          splash(this, tx, ty, { snow: store.get().cosmetics.splash === 'snowsplash' });
          audio.play('splash');
          this.state = 'waiting';
          bus.emit('state', this.state);
          this.scheduleBite();
        },
      });
    });
  }

  scheduleBite() {
    const wait = biteWait(currentRod(), this.bait);
    this.biteTimer = this.time.delayedCall(wait * 1000, () => this.onBite());
  }

  reelBackIn() {
    this.biteTimer?.remove();
    this.state = 'idle';
    this.bobber = { x: BASE_TIP.x, y: BASE_TIP.y, dip: 0, landed: false, ripple: 0 };
    bus.emit('state', this.state);
  }

  // What pickFish needs to roll another fish right now (the Null Rod swap).
  swapContext(rod) {
    const c = conditionsHere(this.loc);
    const ctx = rodContext(rod, c, this.loc);
    return { luck: ctx.luck + (this.bait?.luck ?? 0), location: this.loc, zone: this.zone, rareBoost: ctx.rareBoost, exoticBoost: ctx.exoticBoost, conditions: c, revealHidden: !!rod.effects.revealHidden };
  }

  rollHooked() {
    const rod = currentRod();
    const c = conditionsHere(this.loc);
    const ctx = rodContext(rod, c, this.loc);
    const secret = rollSecret(Math.random, fx().secretOdds ?? undefined);
    if (secret) return secret;
    return pickFish({
      luck: ctx.luck + (this.bait?.luck ?? 0), location: this.loc, zone: this.zone, rareBoost: ctx.rareBoost, exoticBoost: ctx.exoticBoost,
      conditions: c, revealHidden: !!rod.effects.revealHidden,
    });
  }

  onBite() {
    this.state = 'bite';
    bus.emit('state', this.state);
    this.bobber.dip = 1;
    splash(this, this.bobber.x, this.bobber.y, { size: 0.6 });
    audio.play('bite');
    this.bang.setPosition(this.bobber.x, this.bobber.y - 76).setVisible(true).setScale(0.3).setAngle(-12);
    this.tweens.add({ targets: this.bang, scale: 1, angle: 0, duration: 260, ease: 'Back.Out' });
    this.tweens.add({ targets: this.bang, y: this.bobber.y - 84, duration: 160, yoyo: true, repeat: 3, delay: 260 });
    this.shakeCam(260, 0.004);
    const junk = rollJunk();
    this.time.delayedCall(850, async () => {
      this.bang.setVisible(false);
      if (junk) return this.pullJunk(junk);
      // At a spot where a global fish is, the SERVER decides whether this cast hooks it.
      const hook = this.zone === 'far' && this.spot && net.globalAt(this.spot) ? await net.requestHook(this.spot) : null;
      if (this.state !== 'bite') return;
      if (hook && fishById[hook.speciesId]) this.hooked(fishById[hook.speciesId], hook);
      else this.hooked(this.rollHooked());
    });
  }

  // Junk and treasure come up with a plain tug: no shake or reel.
  pullJunk(result) {
    this.state = 'result';
    bus.emit('state', this.state);
    splash(this, this.bobber.x, this.bobber.y, { size: 1 });
    const done = recordJunk(result);
    audio.play(result.kind === 'treasure' ? 'rare' : 'lost');
    showJunk(done).then(() => this.reelBackIn());
  }

  reelStats(rod) {
    const e = rod.effects;
    return {
      control: rod.control, haste: rod.haste, slowDrift: !!e.slowDrift, deepFreeze: !!e.deepFreeze,
      wobble: !!e.wobble, gust: e.gust ?? 0, grip: !!e.grip, immuneLightning: !!e.immuneLightning, intensity: settings.get().shake,
      barMult: fx().barMult * (boostActive() ? NEWYEAR.barMult : 1) * (e.hugeBar ?? 1), fishSpeedMult: fx().fishSpeedMult,
      slowStart: e.slowStart ?? 0, fireworks: !!e.fireworks,
      hasteCap: e.mastered ? MASTERY.hasteCapMastered : MASTERY.hasteCap,
    };
  }

  hooked(f, hook = null) {
    this.state = 'minigame';
    bus.emit('state', this.state);
    bus.emit('minigame', true);
    const rod = currentRod();
    const skip = rod.lure + fx().lureAdd >= balance.shake.skipAtLure || rod.effects.skipShake;
    // The Null Rod can swap the fish mid-reel, except for server-hooked fish and secret ones.
    const canSwap = !!rod.effects.nullSwap && !hook && !f.secret;
    const reel = () => this.scene.launch('Reel', { fish: f, stats: this.reelStats(rod), canSwap, swap: (cur) => swapFish(cur, this.swapContext(rod)), onDone: (ok, final) => this.afterReel(final ?? f, rod, ok, hook) });
    if (skip) return reel();
    this.scene.launch('Shake', { tier: f.tier, onDone: (ok) => { if (ok) reel(); else { if (hook) net.cancelHook(hook.token); this.finishHook('The fish shook free'); } } });
  }

  async afterReel(f, rod, ok, hook = null) {
    if (!ok) { if (hook) net.cancelHook(hook.token); return this.finishHook('The fish got away'); }
    // A global fish only counts once the server confirms it (it checks timing, the counter and limits).
    let globalLeft = null;
    if (hook) {
      this.state = 'result';
      bus.emit('state', this.state);
      bus.emit('minigame', false);
      const claim = await net.claimCatch(hook.token);
      if (!claim.ok) return this.finishHook(net.claimMessages[claim.error] ?? 'The fish slipped away.', { played: true });
      globalLeft = { left: claim.left, plural: f.name + 's' };
    }
    const main = recordCatch(f, rod, { fromGlobal: !!hook, bait: this.bait });
    if (!hook && this.loc !== 'null') friendship.maybeSendCopy(main.item, f, rod); // NULL fish never travel // Friendship Rod: sometimes a copy goes to the linked friend
    if (main.item.mutations.includes('agonoic')) net.reportAgonoic(f.id);
    if (f.secret) net.reportSecret(f.id);
    const bonuses = [];
    if (fx().doubleCatch && !f.secret) bonuses.push({ f, ...recordCatch(f, rod, { bait: this.bait, duplicate: true }) }); // Double Trouble: every catch counts twice
    if (rod.effects.bonusFish && this.loc !== 'null' && Math.random() < balance.economy.bonusFishChance) {
      const c = conditionsHere(this.loc);
      const bf = pickFish({ luck: rodContext(rod, c, this.loc).luck, location: this.loc, zone: this.zone, conditions: c, maxTier: 1 });
      bonuses.push({ f: bf, ...recordCatch(bf, rod, { bonus: true, bait: this.bait }) });
    }
    this.state = 'result';
    bus.emit('state', this.state);
    bus.emit('minigame', false);
    splash(this, this.bobber.x, this.bobber.y, { size: 1.2 });
    audio.play(f.tier >= 3 ? 'rare' : 'catch');
    if (main.leveledUp) setTimeout(() => audio.play('level'), 700);
    bus.emit('caught', { f, ...main, rod: rod.id });
    showCatch({ f, ...main, globalLeft }, bonuses)
      .then(() => (main.mastery?.completed ? showMasteryDone(rod, main.mastery.buff) : null))
      .then(() => this.reelBackIn());
  }

  // played: the player reeled it in and only the server said no (a lost connection, someone was faster), so the streak stays
  finishHook(msg, { played = false } = {}) {
    if (!played) onEscape(); // a fish that got away breaks the streak
    bus.emit('minigame', false);
    audio.play('lost');
    this.reelBackIn();
    toast(msg);
  }

  // Reel lab: practise the reel with custom numbers. Nothing is saved.
  startLab(d) {
    if (this.state !== 'idle') return;
    this.state = 'minigame';
    bus.emit('state', this.state);
    bus.emit('minigame', true);
    this.scene.launch('Reel', {
      fish: fishById[d.fishId], stats: { ...d.stats, intensity: settings.get().shake }, overrides: d.overrides,
      onDone: (ok) => { this.state = 'idle'; bus.emit('state', this.state); bus.emit('minigame', false); bus.emit('lab-result', ok); },
    });
  }

  // The Sea Titan fight takes over the screen like any other minigame; it only starts from an idle line.
  startTitan() {
    if (this.state !== 'idle') return toast('Reel in your line first');
    this.state = 'minigame';
    bus.emit('state', this.state);
    bus.emit('minigame', true);
    this.scene.launch('Titan', {
      stats: { ...this.reelStats(currentRod()), fireworks: false, slowStart: 0 }, // the Titan has its own attacks
      onDone: (res) => {
        this.state = 'idle'; bus.emit('state', this.state); bus.emit('minigame', false);
        if (res.strikes > 0) titan.recordFight();
        titan.loadMe(true);
        net.refreshSoon();
        if (res.reason === 'defeated') toast('The Sea Titan was defeated! Open the World tab for your reward.');
        else if (res.reason === 'escaped') toast('The Sea Titan sank back into the deep.');
        else if (res.reason === 'offline') toast('Lost the connection to the world.');
      },
    });
  }

  // The Abyss and the Depths are dark. A lantern lights a small circle round the bobber; a Glow rod lights a wider one.
  drawDarkness(time) {
    const g = this.darkGfx;
    g.clear();
    if (!locationById(this.loc).dark) return;
    const glow = currentRod().effects.revealHidden ? 1.7 : 1;
    const b = this.bobber ?? BASE_TIP;
    g.fillStyle(0x010610, 0.86);
    g.fillRect(0, 0, W, 540);
    g.setBlendMode(Phaser.BlendModes.ADD);
    const pulse = 1 + Math.sin(time / 500) * 0.03;
    for (let i = 5; i >= 1; i--) {
      g.fillStyle(0x6a9ac8, 0.085);
      g.fillCircle(b.x, b.y, (30 + i * 20) * glow * pulse);
    }
  }

  // Owl's Land only exists at night: at sunrise the elevator brings you back to the shore.
  checkDaybreak() {
    const loc = locationById(this.loc);
    if (!loc.requires?.night || this.env.night) return;
    if (this.state !== 'idle') return;
    travelTo('shore');
    toast("The sun came up and the elevator took you home");
  }

  // Frozen Spikes closes with the event: whoever is there goes back to the start, keeping everything.
  checkEventOver() {
    if (!locationById(this.loc).eventOnly || christmas.isActive()) return;
    if (this.state !== 'idle' && this.state !== 'waiting') return; // a fish on the line is finished first
    if (this.state === 'waiting') this.reelBackIn();
    travelTo('shore');
    toast('The Christmas Event is over, so Frozen Spikes has closed. You are back at Shaky Shore with everything you got');
  }

  // The NULL never stays: when it closes, whoever is in it goes back to Shaky Shore. What is left in the bag has already become N$.
  checkNullOver() {
    if (locationById(this.loc).biome !== 'null' || nullbiome.isOpen()) return;
    if (this.state !== 'idle' && this.state !== 'waiting') return; // a fish on the line is finished first
    if (this.state === 'waiting') this.reelBackIn();
    nullbiome.settleNullFish();
    travelTo('shore');
    toast('The NULL has closed. You are back at Shaky Shore. Your N$ is safe until it opens again');
  }

  // A rowboat cannot stay out in a storm.
  checkStorm() {
    const boat = currentBoat();
    if (this.zone !== 'far' || !boat || boat.stormSafe || this.env.weather !== 'storm') return;
    if (this.state !== 'idle' && this.state !== 'waiting') return;
    if (this.state === 'waiting') this.reelBackIn();
    setZone('near');
    toast('A storm drove you back to shore');
  }

  update(time, delta) {
    const dt = delta / 1000;
    const saved = store.get();
    let tp = pStart();
    this.env = { ...conditionsHere(this.loc), location: this.loc, zone: this.zone, boat: saved.boat };
    pEnd('lake.conditions', tp);
    if (locationById(this.loc).deep || locationById(this.loc).biome) this.env = { ...this.env, weather: 'clear', night: false, nightness: 0, season: 'summer' };
    const c = this.env;
    tp = pStart();
    drawLake(this.bg, time, c);
    pEnd('lake.drawLake', tp);
    tp = pStart();
    this.drawDarkness(time);
    pEnd('lake.darkness', tp);

    const sec = Math.floor(c.ms / 1000);
    if (sec !== this.lastClockSecond) {
      this.lastClockSecond = sec;
      christmas.tick();
      nullbiome.tick();
      bus.emit('clock', c);
      audio.setMood({ night: c.night, weather: c.weather });
      this.checkStorm();
      this.checkDaybreak();
      this.checkEventOver();
      this.checkNullOver();
    }

    tp = pStart();
    // swimming fish shadows under the water
    this.bg.fillStyle(0x0b1a24, 0.22);
    this.shadows.forEach((s) => {
      s.x += s.v * dt;
      if (s.x > W + 60) s.x = -60;
      if (s.x < -60) s.x = W + 60;
      const dir = Math.sign(s.v);
      this.bg.fillEllipse(s.x, s.y, 46, 16);
      this.bg.fillTriangle(s.x - dir * 22, s.y, s.x - dir * 36, s.y - 9, s.x - dir * 36, s.y + 9);
    });

    // fireflies fade in with the night (not in the cold or the rain)
    const g = this.fxGfx;
    g.clear();
    if (c.nightness > 0.1 && c.weather !== 'rain' && c.weather !== 'storm' && c.weather !== 'snow') {
      this.flies.forEach((f) => {
        const x = f.x + Math.sin(time / 1400 * f.s + f.p) * 34;
        const y = f.y + Math.cos(time / 1100 * f.s + f.p * 2) * 18;
        const blink = 0.35 + 0.65 * Math.max(0, Math.sin(time / 520 + f.p * 3));
        g.fillStyle(0xf2e06a, 0.2 * blink * c.nightness); g.fillCircle(x, y, 9);
        g.fillStyle(0xfff3a0, blink * c.nightness); g.fillCircle(x, y, 2.6);
      });
    }

    pEnd('lake.shadows+flies', tp);
    tp = pStart();
    // where the rod tip is right now (it whips during a cast and shudders on a bite)
    const bend = this.state === 'bite' ? Math.sin(time / 35) * 5 : 0;
    const tip = { x: BASE_TIP.x - this.swing * 26, y: BASE_TIP.y + bend + this.swing * 34 };
    const { grip } = drawFisher(this.fisher, time, c, { ...this.poseFor(time), tip });
    pEnd('lake.fisher', tp);
    tp = pStart();
    this.drawRodAndLine(time, dt, tip, grip);
    pEnd('lake.rod+line', tp);
    tp = pStart();
    this.weatherFx.update(time, dt, c, settings.get().shake);
    pEnd('lake.weatherFx', tp);
  }

  // How the angler holds themselves: leaning into the cast, bracing on a bite, reeling.
  poseFor(time) {
    switch (this.state) {
      case 'casting': return { lean: this.swing * 0.7, mood: 'focus' };
      case 'waiting': return { lean: 0.15, mood: 'smile' };
      case 'bite': return { lean: -0.9 + Math.sin(time / 40) * 0.15, mood: 'shock' };
      case 'minigame': return { lean: -0.55 + Math.sin(time / 110) * 0.12, mood: 'focus' };
      case 'result': return { lean: 0.25, mood: 'grin' };
      default: return { lean: 0, mood: 'smile' };
    }
  }

  drawRodAndLine(time, dt, tip, grip) {
    const rod = currentRod();
    const skin = activeSkin();
    const r = this.rodGfx;
    r.clear();
    r.lineStyle(5, skin?.shaft ?? rod.look.shaft, 1); r.beginPath(); r.moveTo(grip.x - 8, grip.y + 5); r.lineTo(tip.x, tip.y); r.strokePath();
    r.fillStyle(skin?.tip ?? rod.look.tip, 1); r.fillCircle(tip.x, tip.y, 5);
    this.skinFx.update(dt, tip, skin);

    const l = this.lineGfx;
    l.clear();
    const b = this.bobber;
    if (this.state === 'idle' || this.state === 'travel') { b.x = tip.x; b.y = tip.y; }
    const flying = this.state === 'casting' && !b.landed;
    const bob = b.landed ? Math.sin(time / 380) * 2 + (this.state === 'bite' ? Math.sin(time / 40) * 7 + 6 : 0) : 0;
    const by = b.y + bob;
    if (!(this.state === 'casting' && this.swing !== 0 && b.x === BASE_TIP.x && b.y === BASE_TIP.y)) {
      l.lineStyle(2, 0xede9e0, 0.9);
      l.beginPath(); l.moveTo(tip.x, tip.y);
      const sag = b.landed ? 26 : flying ? 4 : 8;
      const mx = (tip.x + b.x) / 2, my = (tip.y + by) / 2 + sag;
      for (let i = 1; i <= 16; i++) {
        const t = i / 16;
        l.lineTo((1 - t) * (1 - t) * tip.x + 2 * (1 - t) * t * mx + t * t * b.x, (1 - t) * (1 - t) * tip.y + 2 * (1 - t) * t * my + t * t * by);
      }
      l.strokePath();
    }
    if (b.landed && b.ripple > 0) {
      b.ripple = Math.max(0, b.ripple - 0.012);
      l.lineStyle(3, 0xffffff, b.ripple * 0.7); l.strokeEllipse(b.x, b.y + 4, 70 * (1.2 - b.ripple), 20 * (1.2 - b.ripple));
    }
    if (b.landed && (this.state === 'waiting' || this.state === 'bite')) {
      const k = (time % 2400) / 2400;
      l.lineStyle(2, 0xffffff, (1 - k) * 0.35); l.strokeEllipse(b.x, b.y + 5, 26 + k * 60, 8 + k * 16);
    }
    if (this.state !== 'idle' && this.state !== 'travel') this.trail.draw(l, time, store.get().cosmetics.trail, b, flying);
    l.fillStyle(0x0b1a24, 0.3); l.fillCircle(b.x + 2, by + 3, 9);
    l.fillStyle(PAL.rust, 1); l.fillCircle(b.x, by, 9);
    l.fillStyle(0xffffff, 1); l.fillRect(b.x - 9, by - 2, 18, 4);
  }
}
