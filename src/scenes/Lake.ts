import { boostActive } from '../systems/nyclock.ts';
import { NEWYEAR } from '../../shared/newyear.ts';
import Phaser from 'phaser';
import { fitCamera } from '../art/scale.ts';
import { balance } from '../data/balance.ts';
import { fish, fishById } from '../data/fish.ts';
import { locationById } from '../data/locations.ts';
import { PAL } from '../art/theme.ts';
import type { Fish, Rod } from '../../shared/types.ts';
import type { ReelOverrides, ReelStats } from '../systems/reelSim.ts';
import type { JunkRoll } from '../systems/roll.ts';
import type { TitanResult } from './Titan.ts';
import { W, LAKE, STALL, NULL_STALL } from '../art/lakeArt.ts';
import { PixelScene } from '../art/pixelScene.ts';
import type { Bobber, Fly, LakeEnv, Pose, Shadow } from '../art/pixelScene.ts';
import { view } from '../art/view.ts';
import { SkinFx } from '../art/skinFx.ts';
import { splash } from '../art/fx.ts';
import { TrailFx } from '../art/trailFx.ts';
import { conditions, conditionsHere } from '../systems/world.ts';
import { rollSecret } from '../systems/secret.ts';
import { pickFish, rollJunk } from '../systems/roll.ts';
import { biteWait } from '../systems/bite.ts';
import { currentRod, currentBoat, recordCatch, recordJunk, consumeBait, setZone, activeSkin, travelTo } from '../systems/actions.ts';
import { store } from '../systems/store.ts';
import { settings } from '../systems/settings.ts';
import { audio } from '../systems/audio.ts';
import { bus } from '../systems/bus.ts';
import { showCatch, showJunk, showMasteryDone, toast } from '../ui/overlays.ts';
import { showDouble, showFrenzy, showGull, showChest } from '../ui/surprise.ts';
import { createSurprises } from '../systems/surprises.ts';
import { openChests } from '../systems/chests.ts';
import * as net from '../online/net.ts';
import * as titan from '../online/titan.ts';
import { rodContext } from '../systems/rodEffects.ts';
import { fx } from '../systems/adminState.ts';
import * as friendship from '../online/friendship.ts';
import * as christmas from '../systems/christmas.ts';
import { openFrostShop } from '../ui/frostshop.ts';
import { openNullShop } from '../ui/nullshop.ts';
import * as nullbiome from '../systems/nullbiome.ts';
import { pStart, pEnd } from '../systems/profile.ts';
import { MASTERY } from '../data/mastery.ts';
import { onEscape, swapFish } from '../systems/mastery.ts';

type Hook = { speciesId: string; token: string };
type Caught = ReturnType<typeof recordCatch> & { f: Fish };
type LakeState = 'idle' | 'casting' | 'waiting' | 'bite' | 'minigame' | 'result' | 'travel';

const BASE_TIP = { x: LAKE.rodTip.x, y: LAKE.rodTip.y };

export class Lake extends Phaser.Scene {
  declare loc: string;
  declare zone: 'near' | 'far';
  declare spot: string | null;
  declare pixels: PixelScene;
  declare lineGfx: Phaser.GameObjects.Graphics;
  declare skinFx: SkinFx;
  declare trail: TrailFx;
  declare state: LakeState;
  declare menuOpen: boolean;
  declare swing: number;
  declare bait: ReturnType<typeof consumeBait> | null;
  declare surprises: ReturnType<typeof createSurprises>;
  declare frenzy: number;
  declare lastClockSecond: number;
  declare env: LakeEnv;
  declare bobber: Bobber;
  declare shadows: Shadow[];
  declare flies: Fly[];
  declare bang: Phaser.GameObjects.Text;
  declare spaceKey: Phaser.Input.Keyboard.Key;
  declare offs: (() => void)[];
  declare heading: string | undefined;
  declare biteTimer: Phaser.Time.TimerEvent | undefined;

  constructor() {
    super('Lake');
  }

  create() {
    fitCamera(this);
    const saved = store.get();
    this.loc = saved.location;
    this.zone = saved.zone;
    this.spot = saved.spot;
    this.pixels = new PixelScene(this);
    this.lineGfx = this.add.graphics().setDepth(6);
    this.skinFx = new SkinFx(this);
    this.trail = new TrailFx();
    this.state = 'idle'; // idle | casting | waiting | bite | minigame | result | travel
    this.menuOpen = false;
    this.swing = 0;
    this.bait = null; // bait used for the current cast
    this.surprises = createSurprises();
    this.frenzy = 0; // casts left in a feeding frenzy, counting this one
    this.lastClockSecond = -1;
    this.env = { ...conditions(), location: this.loc, zone: this.zone, boat: saved.boat };
    this.bobber = { x: BASE_TIP.x, y: BASE_TIP.y, dip: 0, landed: false, ripple: 0 };
    this.shadows = Array.from({ length: 4 }, (_, i) => ({ x: Math.random() * W, y: 360 + i * 28, v: (i % 2 ? -1 : 1) * (14 + i * 6) }));
    this.flies = Array.from({ length: 16 }, (_, i) => ({ x: 80 + ((i * 173) % 820), y: 300 + ((i * 59) % 190), p: i * 1.7, s: 0.4 + (i % 4) * 0.15 }));

    this.bang = this.add.text(0, 0, '!', { fontFamily: 'Monocraft', fontSize: '72px', color: '#f2b84b', stroke: '#1f3b4d', strokeThickness: 9, fontStyle: '500' }).setOrigin(0.5).setDepth(9).setVisible(false);
    this.cameras.main.fadeIn(500, 15, 32, 44);
    this.scheduleLeap();
    bus.emit('state', this.state);
    audio.setMood({ location: this.loc, season: this.env.season, night: this.env.night, weather: this.env.weather });

    this.spaceKey = this.input.keyboard!.addKey('SPACE');
    this.spaceKey.on('down', () => this.press());
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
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

  shakeCam(ms: number, amount: number) {
    const k = settings.get().shake;
    if (k > 0) this.cameras.main.shake(ms, amount * k);
  }

  // Moving to another water: fade out, swap the scenery, fade back in.
  travel(to: string) {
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
  sail(to: 'near' | 'far') {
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
    const img = this.add.image(x, y, `fish_${f.id}`).setDepth(4).setScale(1.5 * dir, 1.5).setAlpha(0.95);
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
    this.frenzy = this.surprises.takeFrenzy();
    this.bait = this.frenzy ? null : consumeBait(); // uses up one bait if one is selected; a frenzy needs none
    if (this.frenzy) toast(this.frenzy > 1 ? `Feeding frenzy: ${this.frenzy} casts left` : 'Feeding frenzy: last cast');
    audio.play('cast');
    const w = LAKE.water;
    const tx = Phaser.Math.Between(w.x1, Math.min(w.x2, Math.round(view.x + view.w - 40))); // always on the screen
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
    const wait = this.frenzy ? 0.3 : biteWait(currentRod(), this.bait);
    this.biteTimer = this.time.delayedCall(wait * 1000, () => this.onBite());
  }

  reelBackIn() {
    this.biteTimer?.remove();
    this.state = 'idle';
    this.bobber = { x: BASE_TIP.x, y: BASE_TIP.y, dip: 0, landed: false, ripple: 0 };
    bus.emit('state', this.state);
  }

  // What pickFish needs to roll another fish right now (the Null Rod swap).
  swapContext(rod: Rod) {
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
    if (this.menuOpen) { this.biteTimer = this.time.delayedCall(600, () => this.onBite()); return; } // the fish waits until the menu is closed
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
      const hook: Hook | null = this.zone === 'far' && this.spot && net.globalAt(this.spot) ? await net.requestHook(this.spot) : null;
      if (this.state !== 'bite') return;
      if (hook && fishById[hook.speciesId]) this.hooked(fishById[hook.speciesId], hook);
      else this.hooked(this.rollHooked());
    });
  }

  // Junk and treasure come up with a plain tug: no shake or reel.
  pullJunk(result: JunkRoll) {
    this.state = 'result';
    bus.emit('state', this.state);
    splash(this, this.bobber.x, this.bobber.y, { size: 1 });
    const done = recordJunk(result);
    audio.play(result.kind === 'treasure' ? 'rare' : 'lost');
    showJunk(done).then(() => this.reelBackIn());
  }

  reelStats(rod: Rod): ReelStats {
    const e = rod.effects;
    return {
      control: rod.control, haste: rod.haste, slowDrift: !!e.slowDrift, deepFreeze: !!e.deepFreeze,
      wobble: !!e.wobble, gust: e.gust ?? 0, grip: !!e.grip, immuneLightning: !!e.immuneLightning, intensity: settings.get().shake,
      barMult: fx().barMult * (boostActive() ? NEWYEAR.barMult : 1) * (e.hugeBar ?? 1), fishSpeedMult: fx().fishSpeedMult,
      slowStart: e.slowStart ?? 0, fireworks: !!e.fireworks,
      hasteCap: e.mastered ? MASTERY.hasteCapMastered : MASTERY.hasteCap,
    };
  }

  hooked(f: Fish, hook: Hook | null = null) {
    this.state = 'minigame';
    bus.emit('state', this.state);
    bus.emit('minigame', true);
    const rod = currentRod();
    const skip = rod.lure + fx().lureAdd >= balance.shake.skipAtLure || rod.effects.skipShake || this.frenzy > 0;
    // The Null Rod can swap the fish mid-reel, except for server-hooked fish and secret ones.
    const canSwap = !!rod.effects.nullSwap && !hook && !f.secret;
    const reel = () => this.scene.launch('Reel', { fish: f, stats: this.reelStats(rod), canSwap, swap: (cur: Fish) => swapFish(cur, this.swapContext(rod)), onDone: (ok: boolean, final?: Fish) => this.afterReel(final ?? f, rod, ok, hook) });
    if (skip) return reel();
    this.scene.launch('Shake', { tier: f.tier, onDone: (ok: boolean) => { if (ok) reel(); else { if (hook) net.cancelHook(hook.token); this.finishHook('The fish shook free'); } } });
  }

  async afterReel(f: Fish, rod: Rod, ok: boolean, hook: Hook | null = null) {
    if (!ok) { if (hook) net.cancelHook(hook.token); return this.finishHook('The fish got away'); }
    // A global fish only counts once the server confirms it (it checks timing, the counter and limits).
    let globalLeft: { left: number; plural: string } | null = null;
    if (hook) {
      this.state = 'result';
      bus.emit('state', this.state);
      bus.emit('minigame', false);
      const claim = await net.claimCatch(hook.token);
      if (!claim.ok) return this.finishHook(net.claimMessages[claim.error as keyof typeof net.claimMessages] ?? 'The fish slipped away.', { played: true });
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
      .then(() => (main.mastery?.completed ? showMasteryDone(rod, main.mastery.buff!) : null))
      .then(() => this.surprise({ f, ...main }, !!hook))
      .then(() => { const chest = openChests(); return chest ? showChest(chest) : null; })
      .catch((err) => console.error('After the catch:', err)) // never leave the player stuck on this screen
      .then(() => this.reelBackIn());
  }

  // About every fifth catch something extra happens. Everything the catch earned is already saved.
  surprise(main: Caught, global: boolean): Promise<void | boolean> | null {
    const kind = store.isFrozen() ? null : this.surprises.next({ f: main.f, item: main.item, caught: store.get().stats.caught, global });
    if (kind === 'double') return showDouble(main);
    if (kind === 'gull') return showGull(main, { toast });
    if (kind === 'frenzy') { this.surprises.startFrenzy(); return showFrenzy(); }
    return null;
  }

  // played: the player reeled it in and only the server said no (a lost connection, someone was faster), so the streak stays
  finishHook(msg: string, { played = false } = {}) {
    if (!played) onEscape(); // a fish that got away breaks the streak
    bus.emit('minigame', false);
    audio.play('lost');
    this.reelBackIn();
    toast(msg);
  }

  // Reel lab: practise the reel with custom numbers. Nothing is saved.
  startLab(d: { fishId: string; stats: ReelStats; overrides?: ReelOverrides }) {
    if (this.state !== 'idle') return;
    this.state = 'minigame';
    bus.emit('state', this.state);
    bus.emit('minigame', true);
    this.scene.launch('Reel', {
      fish: fishById[d.fishId], stats: { ...d.stats, intensity: settings.get().shake }, overrides: d.overrides,
      onDone: (ok: boolean) => { this.state = 'idle'; bus.emit('state', this.state); bus.emit('minigame', false); bus.emit('lab-result', ok); },
    });
  }

  // The Sea Titan fight takes over the screen like any other minigame; it only starts from an idle line.
  startTitan() {
    if (this.state !== 'idle') return toast('Reel in your line first');
    this.state = 'minigame';
    bus.emit('state', this.state);
    bus.emit('minigame', true);
    audio.setMood({ titan: true });
    this.scene.launch('Titan', {
      stats: { ...this.reelStats(currentRod()), fireworks: false, slowStart: 0 }, // the Titan has its own attacks
      onDone: (res: TitanResult) => {
        audio.setMood({ titan: false });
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

  update(time: number, delta: number) {
    const dt = delta / 1000;
    const saved = store.get();
    let tp = pStart();
    this.env = { ...conditionsHere(this.loc), location: this.loc, zone: this.zone, boat: saved.boat };
    pEnd('lake.conditions', tp);
    if (locationById(this.loc).deep || locationById(this.loc).biome) this.env = { ...this.env, weather: 'clear', night: false, nightness: 0, season: 'summer' };
    const c = this.env;
    const sec = Math.floor(c.ms / 1000);
    if (sec !== this.lastClockSecond) {
      this.lastClockSecond = sec;
      christmas.tick();
      nullbiome.tick();
      bus.emit('clock', c);
      audio.setMood({ season: c.season, night: c.night, weather: c.weather });
      this.checkStorm();
      this.checkDaybreak();
      this.checkEventOver();
      this.checkNullOver();
    }

    tp = pStart();
    for (const s of this.shadows) { // swimming fish shadows under the water
      s.x += s.v * dt;
      if (s.x > W + 60) s.x = -60;
      if (s.x < -60) s.x = W + 60;
    }
    // where the rod tip is right now (it whips during a cast and shudders on a bite)
    const bend = this.state === 'bite' ? Math.sin(time / 35) * 5 : 0;
    const tip = { x: BASE_TIP.x - this.swing * 26, y: BASE_TIP.y + bend + this.swing * 34 };
    const rod = currentRod(), skin = activeSkin();
    const b = this.bobber;
    if (this.state === 'idle' || this.state === 'travel') { b.x = tip.x; b.y = tip.y + 12; }
    const flying = this.state === 'casting' && !b.landed;
    const bob = b.landed ? Math.sin(time / 380) * 2 + (this.state === 'bite' ? Math.sin(time / 40) * 7 + 6 : 0) : 0;
    if (b.landed && b.ripple > 0) b.ripple = Math.max(0, b.ripple - 0.012);
    this.pixels.draw(time, dt, c, {
      ...this.poseFor(time), tip, rod, skin, character: saved.cosmetics.character ?? 'base', shadows: this.shadows, flies: this.flies,
      bobber: { ...b, y: b.y + bob }, sag: b.landed ? 26 : flying ? 4 : 0, showLine: !(this.state === 'casting' && this.swing !== 0 && b.x === BASE_TIP.x && b.y === BASE_TIP.y),
      glow: rod.effects.revealHidden ? 1.7 : 1, intensity: settings.get().shake,
    });
    this.skinFx.update(dt, tip, skin);
    this.lineGfx.clear();
    if (this.state !== 'idle' && this.state !== 'travel') this.trail.draw(this.lineGfx, time, saved.cosmetics.trail, b, flying);
    pEnd('lake.pixels', tp);
  }

  // How the angler holds themselves: leaning into the cast, bracing on a bite, reeling.
  poseFor(time: number): Pose {
    switch (this.state) {
      case 'casting': return { lean: this.swing * 0.7, mood: 'focus' };
      case 'waiting': return { lean: 0.15, mood: 'smile' };
      case 'bite': return { lean: -0.9 + Math.sin(time / 40) * 0.15, mood: 'shock' };
      case 'minigame': return { lean: -0.55 + Math.sin(time / 110) * 0.12, mood: 'focus' };
      case 'result': return { lean: 0.25, jump: Math.max(0, Math.sin(time / 110)) * 4 };
      default: return { lean: 0, mood: 'smile' };
    }
  }
}
