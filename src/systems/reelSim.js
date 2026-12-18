import { balance } from '../data/balance.js';
import { MASTERY } from '../data/mastery.js';

// The reel rules as plain maths with no drawing, so they can be tuned and tested.
// Positions are 0..1 down the track.
//   stats: { control, haste, slowDrift, deepFreeze, wobble, immuneLightning, intensity }
//   fish.reel.behavior: 'lightning' | 'freeze' | 'flip' | 'chill'

export function makeReelParams(fish, stats = {}, overrides = {}) {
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
    barSize: (overrides.barSize ?? R.barSizeByTier[tier]) * (stats.barMult ?? 1),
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

const phase = (every) => ({ phase: 'idle', t: 0, next: every });

export function makeReelState(p, rng = Math.random) {
  return {
    bar: 0.5, barV: 0,
    fish: 0.5, fishV: 0, target: 0.5, retargetIn: 0.5,
    teleportIn: p.teleportEvery || 0, fade: 1, tpPhase: 'idle',
    progress: p.startProgress,
    inBar: false, grace: 0.7, time: 0,
    fishFrozen: p.deepFreeze, // counted down after the grace period
    freeze: phase(p.freeze?.every ?? 0), flip: phase(p.flip?.every ?? 0), chill: phase(p.chill?.every ?? 0),
    bolt: null, boltIn: p.lightning ? p.bolt.interval : 0, invuln: 0, hitFlash: 0, blocked: 0,
    result: null, rng,
  };
}

// The white bar can be bigger for a few seconds at the start (Cloud Dancer's Gust).
export const barNow = (s, p) => (p.gust && s.time < p.gust.seconds ? Math.min(0.6, p.barSize * p.gust.grow) : p.barSize);

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// A repeating "warn, then active" effect (bar freeze, flipped controls).
function stepTimed(state, cfg, dt, jitter) {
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

// Advances one step. Returns the same (mutated) state object; the scene owns it.
export function stepReel(s, p, holding, dt) {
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
  const power = chilled ? p.chill.power : 1; // a chilled bar answers more weakly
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

  // progress
  s.inBar = s.fade > 0.5 && Math.abs(s.fish - s.bar) <= barNow(s, p) / 2 + 0.012;
  if (s.grace > 0) s.grace -= dt;
  else {
    const floor = chilled && s.progress >= p.chill.floor ? p.chill.floor : 0;
    s.progress = Math.max(floor, s.progress + (s.inBar ? p.fill : -p.drain) * dt);
  }
  if (s.progress >= 1) { s.progress = 1; s.result = 'caught'; }
  if (s.progress <= 0) { s.progress = 0; s.result = 'escaped'; }
  return s;
}

// The Null Rod swap: the same reel carries on with a new fish. The bar stays where it is and time keeps running (so a
// Gust cannot be restarted), progress falls to at most the swap limit, and a short calm lets the player find their feet.
export function swapReel(s, stats, fish, overrides = {}) {
  const p = makeReelParams(fish, stats, overrides);
  const next = makeReelState(p, s.rng);
  return { p, s: { ...next, bar: s.bar, barV: s.barV, time: s.time, progress: Math.min(s.progress, MASTERY.swapStartProgress), grace: MASTERY.swapGrace } };
}
