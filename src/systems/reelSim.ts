import { balance } from '../data/balance.ts';
import { MASTERY } from '../data/mastery.ts';
import type { Rng } from '../../shared/types.ts';

type ReelRules = typeof balance.reel;
/** What the reel needs to know about a fish. */
export interface ReelFish { tier: number; reel?: { behavior?: string | null; speedMul?: number } }
export interface ReelStats {
  control?: number; haste?: number; hasteCap?: number; barMult?: number; fishSpeedMult?: number; intensity?: number; gust?: number; slowStart?: number;
  slowDrift?: boolean; deepFreeze?: boolean; wobble?: boolean; immuneLightning?: boolean; grip?: boolean; fireworks?: boolean;
}
export interface ReelOverrides { barSize?: number; fishSpeed?: number; startProgress?: number; fillPerSec?: number; drainPerSec?: number; lift?: number; gravity?: number }
export interface ReelParams {
  tier: number; behavior: string | null; barSize: number; slowStart: { seconds: number; shrink: number } | null; fireworks: boolean; gust: { seconds: number; grow: number } | null;
  fishSpeed: number; retarget: number; teleportEvery: ReelRules['teleportEveryByTier'][number]; lightning: boolean; immuneLightning: boolean;
  freeze: ReelRules['freeze'] | null; flip: ReelRules['flip'] | null; chill: ReelRules['chill'] | null; deepFreeze: number; wobble: number;
  startProgress: number; fill: number; drain: number; lift: number; gravity: number; maxSpeed: number; drag: number; rest: number; bolt: ReelRules['lightning'];
}
export interface ReelPhase { phase: 'idle' | 'warn' | 'on'; t: number; next: number }
/** `launched` and `felt` are the scene's notes: the sound and the shake happen once. */
export interface Rocket { y: number; from: number; age: number; hit: boolean; launched?: boolean; felt?: boolean }
export interface ReelState {
  bar: number; barV: number; fish: number; fishV: number; target: number; retargetIn: number; teleportIn: number; fade: number; tpPhase: 'idle' | 'out' | 'in';
  progress: number; inBar: boolean; grace: number; time: number; fishFrozen: number; freeze: ReelPhase; flip: ReelPhase; chill: ReelPhase;
  bolt: { y: number; age: number; struck?: boolean } | null; boltIn: number; invuln: number; hitFlash: number; blocked: number;
  rockets: Rocket[]; rocketIn: number; result: 'caught' | 'escaped' | null; rng: Rng;
}

export const BAR_CAP = 0.6; // the white bar never covers more of the track than this

// The Firework 2026 Rod's Show mode: a red line shows where a firework will fly, then it flies.
export const FIREWORK = {
  warn: 0.8, // seconds between the red line and the firework
  fly: 0.18, // seconds it can hit for
  half: 0.022, // half its height on the track
  hitProgress: 0.15, // a hit drops progress to this, never below what it was
  first: 1.2, every: [1.5, 2.3], // seconds
  moreAt: [7, 14], // from these times on, up to two and then three at once
  reach: 0.42, // how far the bar can travel during the warning
  room: 0.05, // spare space beside the bar in the gap that is always left
};

// The reel rules as plain maths with no drawing, so they can be tuned and tested.
// Positions are 0..1 down the track.
//   stats: { control, haste, slowDrift, deepFreeze, wobble, immuneLightning, intensity }
//   fish.reel.behavior: 'lightning' | 'freeze' | 'flip' | 'chill'

export function makeReelParams(fish: ReelFish, stats: ReelStats = {}, overrides: ReelOverrides = {}): ReelParams {
  const R = balance.reel;
  const tier = fish.tier;
  const control = stats.control ?? 0;
  const haste = stats.haste ?? 0;
  const slowDrift = stats.slowDrift ? balance.rodPassives.slowerDriftFactor : 1;
  const speedMul = fish.reel?.speedMul ?? 1;
  const behavior = fish.reel?.behavior ?? null;
  return {
    tier,
    behavior,
    barSize: Math.min(BAR_CAP, (overrides.barSize ?? R.barSizeByTier[tier]) * (stats.barMult ?? 1)),
    slowStart: stats.slowStart ? { seconds: stats.slowStart, shrink: 0.5 } : null,
    fireworks: !!stats.fireworks,
    gust: stats.gust ? { seconds: stats.gust, grow: R.gustGrow } : null,
    fishSpeed: (overrides.fishSpeed ?? R.fishSpeedByTier[tier]) * speedMul * (stats.fishSpeedMult ?? 1),
    retarget: R.retargetByTier[tier],
    teleportEvery: R.teleportEveryByTier[tier],
    lightning: behavior === 'lightning',
    immuneLightning: !!stats.immuneLightning,
    freeze: behavior === 'freeze' ? R.freeze : null,
    flip: behavior === 'flip' ? R.flip : null,
    chill: behavior === 'chill' ? R.chill : null,
    deepFreeze: stats.deepFreeze ? R.deepFreezeSeconds : 0,
    wobble: stats.wobble ? R.wobbleAccel * (stats.intensity ?? 1) : 0,
    startProgress: overrides.startProgress ?? R.startProgress,
    fill: (overrides.fillPerSec ?? R.fillPerSec) / Math.max((100 - (stats.hasteCap ?? MASTERY.hasteCap)) / 100, 1 - haste / 100), // haste stops counting at the cap (a mastered rod raises it)
    drain: (overrides.drainPerSec ?? R.drainPerSec) * (stats.grip ? 0.5 : 1),
    lift: (overrides.lift ?? R.bar.lift) * (1 + control * R.bar.controlLiftPerPoint),
    gravity: (overrides.gravity ?? R.bar.gravity) * slowDrift,
    maxSpeed: R.bar.maxSpeed,
    drag: R.bar.drag + control * R.bar.controlDragPerPoint,
    rest: Math.max(0, R.bar.restitution - control * R.bar.controlRestPerPoint),
    bolt: R.lightning,
  };
}

const phase = (every: number): ReelPhase => ({ phase: 'idle', t: 0, next: every });

export function makeReelState(p: ReelParams, rng: Rng = Math.random): ReelState {
  return {
    bar: 0.5, barV: 0,
    fish: 0.5, fishV: 0, target: 0.5, retargetIn: 0.5,
    teleportIn: p.teleportEvery || 0, fade: 1, tpPhase: 'idle',
    progress: p.startProgress,
    inBar: false, grace: 0.7, time: 0,
    fishFrozen: p.deepFreeze, // counted down after the grace period
    freeze: phase(p.freeze?.every ?? 0), flip: phase(p.flip?.every ?? 0), chill: phase(p.chill?.every ?? 0),
    bolt: null, boltIn: p.lightning ? p.bolt.interval : 0, invuln: 0, hitFlash: 0, blocked: 0,
    rockets: [], rocketIn: FIREWORK.first,
    result: null, rng,
  };
}

// The white bar can be bigger for a few seconds at the start (Cloud Dancer's Gust).
// Show mode is the other way round: half the bar for the first seconds.
export const barNow = (s: ReelState, p: ReelParams) => {
  if (p.slowStart && s.time < p.slowStart.seconds) return p.barSize * p.slowStart.shrink;
  return p.gust && s.time < p.gust.seconds ? Math.min(BAR_CAP, p.barSize * p.gust.grow) : p.barSize;
};

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

// A repeating "warn, then active" effect (bar freeze, flipped controls).
function stepTimed(state: ReelPhase, cfg: { warn: number; duration: number; every: number } | null, dt: number, jitter: Rng) {
  if (!cfg) return;
  state.t += dt;
  if (state.phase === 'idle') {
    state.next -= dt;
    if (state.next <= 0) { state.phase = 'warn'; state.t = 0; }
  } else if (state.phase === 'warn' && state.t >= cfg.warn) {
    state.phase = 'on'; state.t = 0;
  } else if (state.phase === 'on' && state.t >= cfg.duration) {
    state.phase = 'idle'; state.t = 0; state.next = cfg.every * (0.85 + jitter() * 0.3);
  }
}

// Is there a place for the whole bar between these firework lanes, close enough to reach in time?
export function canDodge(lanes: number[], bar: number, size: number) {
  const need = size + FIREWORK.room;
  const edges = [0, ...[...lanes].sort((a, b) => a - b).flatMap((y) => [y - FIREWORK.half, y + FIREWORK.half]), 1];
  for (let i = 0; i < edges.length; i += 2) {
    const lo = edges[i], hi = edges[i + 1];
    if (hi - lo < need) continue;
    const nearest = Math.min(hi - need / 2, Math.max(lo + need / 2, bar));
    if (Math.abs(nearest - bar) <= FIREWORK.reach) return true;
  }
  return false;
}

// The lanes of the next wave. Lanes that would leave no way out are drawn again, then dropped one by one.
export function planRockets(s: ReelState, p: ReelParams): number[] {
  const size = p.barSize;
  let n = 1 + FIREWORK.moreAt.filter((t) => s.time >= t).length;
  for (; n > 0; n--) {
    for (let tries = 0; tries < 24; tries++) {
      const lanes = Array.from({ length: n }, (_, i) => (i === 0 && s.rng() < 0.6 ? clamp(s.bar + (s.rng() - 0.5) * size, 0.03, 0.97) : 0.03 + s.rng() * 0.94));
      if (canDodge(lanes, s.bar, size)) return lanes;
    }
  }
  return [];
}

function stepRockets(s: ReelState, p: ReelParams, dt: number) {
  s.rocketIn -= dt;
  if (s.rocketIn <= 0) {
    s.rockets = [...s.rockets, ...planRockets(s, p).map((y) => ({ y, from: s.rng() < 0.5 ? -1 : 1, age: 0, hit: false }))];
    s.rocketIn = FIREWORK.warn + FIREWORK.every[0] + s.rng() * (FIREWORK.every[1] - FIREWORK.every[0]);
  }
  for (const r of s.rockets) {
    r.age += dt;
    if (r.hit || r.age < FIREWORK.warn || r.age > FIREWORK.warn + FIREWORK.fly) continue;
    if (Math.abs(r.y - s.bar) > barNow(s, p) / 2 + FIREWORK.half) continue;
    r.hit = true;
    s.progress = Math.min(s.progress, FIREWORK.hitProgress);
    s.hitFlash = 0.5;
  }
  s.rockets = s.rockets.filter((r) => r.age < FIREWORK.warn + FIREWORK.fly + 0.5); // the burst stays a moment
}

// Advances one step. Returns the same (mutated) state object; the scene owns it.
export function stepReel(s: ReelState, p: ReelParams, holding: boolean, dt: number): ReelState {
  if (s.result) return s;
  s.time += dt;
  s.hitFlash = Math.max(0, s.hitFlash - dt);
  s.blocked = Math.max(0, s.blocked - dt);
  s.invuln = Math.max(0, s.invuln - dt);

  // special behaviours start counting once the grace period is over
  if (s.grace <= 0) {
    stepTimed(s.freeze, p.freeze, dt, s.rng);
    stepTimed(s.flip, p.flip, dt, s.rng);
    stepTimed(s.chill, p.chill, dt, s.rng);
    if (s.fishFrozen > 0) s.fishFrozen = Math.max(0, s.fishFrozen - dt);
  }
  const barFrozen = s.freeze.phase === 'on';
  const flipped = s.flip.phase === 'on';
  const chilled = s.chill.phase === 'on';
  const power = chilled ? (p.chill as ReelRules['chill']).power : 1; // a chilled bar answers more weakly
  const pressing = flipped ? !holding : holding;

  // bar
  if (barFrozen) {
    s.barV = 0;
  } else {
    s.barV += (pressing ? -p.lift * power : p.gravity) * dt;
    if (p.wobble) s.barV += (Math.sin(s.time * 11.3) + 0.7 * Math.sin(s.time * 19.7 + 1.3)) * p.wobble * dt;
    s.barV -= s.barV * p.drag * dt;
    s.barV = clamp(s.barV, -p.maxSpeed * power, p.maxSpeed * power);
    s.bar += s.barV * dt;
    const lo = barNow(s, p) / 2;
    const hi = 1 - barNow(s, p) / 2;
    if (s.bar < lo) { s.bar = lo; s.barV = Math.abs(s.barV) * p.rest; }
    if (s.bar > hi) { s.bar = hi; s.barV = -Math.abs(s.barV) * p.rest; }
  }

  // fish
  if (s.fishFrozen > 0 || s.grace > 0 && p.deepFreeze) {
    s.fishV = 0;
  } else {
    s.retargetIn -= dt;
    if (s.retargetIn <= 0) {
      s.retargetIn = p.retarget * (0.6 + s.rng() * 0.8);
      s.target = 0.04 + s.rng() * 0.92;
    }
    const diff = s.target - s.fish;
    const wanted = Math.sign(diff) * Math.min(p.fishSpeed, Math.abs(diff) * 3.5);
    s.fishV += (wanted - s.fishV) * Math.min(1, dt * 6);
    s.fish = clamp(s.fish + s.fishV * dt, 0.03, 0.97);

    if (p.teleportEvery) {
      if (s.tpPhase === 'out') {
        s.fade -= dt * 7;
        if (s.fade <= 0) {
          s.fade = 0;
          let to = s.fish;
          for (let i = 0; i < 6 && Math.abs(to - s.fish) < 0.25; i++) to = 0.05 + s.rng() * 0.9;
          s.fish = to; s.target = to; s.fishV = 0; s.tpPhase = 'in';
        }
      } else if (s.tpPhase === 'in') {
        s.fade += dt * 7;
        if (s.fade >= 1) { s.fade = 1; s.tpPhase = 'idle'; s.teleportIn = p.teleportEvery * (0.8 + s.rng() * 0.4); }
      } else {
        s.teleportIn -= dt;
        if (s.teleportIn <= 0) s.tpPhase = 'out';
      }
    }
  }

  // lightning: warn, then strike. Rods with Conduction take no damage.
  if (p.lightning) {
    const z = p.bolt;
    if (!s.bolt) {
      s.boltIn -= dt;
      if (s.boltIn <= 0) {
        const aimed = s.rng() < z.aimChance;
        const y = aimed ? clamp(s.bar + (s.rng() - 0.5) * p.barSize, 0.05, 0.95) : 0.05 + s.rng() * 0.9;
        s.bolt = { y, age: 0 };
      }
    } else {
      s.bolt.age += dt;
      if (s.bolt.age >= z.warn && !s.bolt.struck) {
        s.bolt.struck = true;
        const overlap = Math.abs(s.bolt.y - s.bar) <= p.barSize / 2 + z.boltHalfHeight;
        if (overlap) {
          if (p.immuneLightning) s.blocked = 0.5;
          else if (s.invuln <= 0) {
            s.progress = Math.min(s.progress, z.hitProgress);
            s.invuln = z.invulnAfterHit;
            s.hitFlash = 0.5;
          }
        }
      }
      if (s.bolt.age >= z.warn + 0.2) { s.bolt = null; s.boltIn = z.interval * (0.8 + s.rng() * 0.5); }
    }
  }

  if (p.fireworks && s.grace <= 0) stepRockets(s, p, dt);

  // progress
  s.inBar = s.fade > 0.5 && Math.abs(s.fish - s.bar) <= barNow(s, p) / 2 + 0.012;
  if (s.grace > 0) s.grace -= dt;
  else {
    const floor = chilled && s.progress >= (p.chill as ReelRules['chill']).floor ? (p.chill as ReelRules['chill']).floor : 0;
    s.progress = Math.max(floor, s.progress + (s.inBar ? p.fill : -p.drain) * dt);
  }
  if (s.progress >= 1) { s.progress = 1; s.result = 'caught'; }
  if (s.progress <= 0) { s.progress = 0; s.result = 'escaped'; }
  return s;
}

// The Null Rod swap: the same reel carries on with a new fish. The bar stays where it is and time keeps running (so a
// Gust cannot be restarted), progress falls to at most the swap limit, and a short calm lets the player find their feet.
export function swapReel(s: ReelState, stats: ReelStats, fish: ReelFish, overrides: ReelOverrides = {}): { p: ReelParams; s: ReelState } {
  const p = makeReelParams(fish, stats, overrides);
  const next = makeReelState(p, s.rng);
  return { p, s: { ...next, bar: s.bar, barV: s.barV, time: s.time, progress: Math.min(s.progress, MASTERY.swapStartProgress), grace: MASTERY.swapGrace } };
}
