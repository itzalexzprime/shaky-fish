// All tuning numbers live here. Change them and reload; no game logic edits needed.
export const balance = {
  tiers: ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary', 'Mythic', 'Exotic'],

  // Chance weights for each tier before luck. A location can override these.
  tierWeights: [60, 25, 10, 3.5, 1.2, 0.25, 0.05],
  // Luck % raises tier i weight by (1 + luck/100 * i * luckTierScale).
  luckTierScale: 2,

  // Cast to first minigame should take about 4 to 7 seconds (the throw and the "!" add about 1.9 s).
  bite: {
    minWait: 2.2, // seconds the line waits before a bite, before the lure effect
    maxWait: 5.1,
    lureReductionPerPoint: 0.004, // wait *= 1 - lure * this
    minWaitFactor: 0.6,
    floor: 2.1, // never faster than this, so a cast is never instant
  },

  shake: {
    skipAtLure: 90, // lure at or above this skips the shake
    hitsBase: 4,
    hitsPerTier: 1,
    lifetime: 1.7,
    lifetimePerTier: -0.1,
    minLifetime: 0.8,
    missesAllowed: 3,
    buttonRadius: 42,
  },

  reel: {
    startProgress: 0.3,
    fillPerSec: 0.14,
    drainPerSec: 0.1,
    barSizeByTier: [0.34, 0.3, 0.26, 0.22, 0.18, 0.16, 0.14],
    fishSpeedByTier: [0.18, 0.24, 0.32, 0.42, 0.55, 0.7, 0.75],
    retargetByTier: [1.4, 1.2, 1.0, 0.8, 0.65, 0.5, 0.4],
    teleportEveryByTier: [0, 0, 0, 0, 0, 3.2, 2.5],
    bar: {
      gravity: 1.7,
      lift: 3.4,
      maxSpeed: 1.15,
      drag: 1.0,
      restitution: 0.35,
      controlDragPerPoint: 0.035,
      controlRestPerPoint: 0.008,
      controlLiftPerPoint: 0.01,
    },
    lightning: { interval: 3.4, warn: 0.9, boltHalfHeight: 0.035, aimChance: 0.5, hitProgress: 0.1, invulnAfterHit: 1.2 },
    // Special fish behaviours (set on a fish as reel.behavior).
    freeze: { every: 6.5, warn: 0.7, duration: 1.0 }, // freezes the white bar
    flip: { every: 7.5, warn: 0.8, duration: 1.6 }, // swaps hold and release
    // Rod effects
    deepFreezeSeconds: 1.0, // Frostbite Rod: the fish is frozen at the start
    gustGrow: 1.6, // Cloud Dancer: the bar is this much bigger for its first seconds
    wobbleAccel: 2.4, // Shaky Wand: how hard the bar is shaken
  },

  mutations: {
    extraSlotChanceMult: 0.08, // each extra slot multiplies every chance by this
  },

  weight: { skew: 2.2 },

  xp: {
    perTier: [10, 25, 60, 150, 400, 1500, 5000],
    base: 6.5,
    power: 1.28, // retuned in v4a for the 600 cap (about 5.3 million XP in total)
    maxLevel: 1000, // 600 in v4a, 800 in v4b, 1000 in v4c
  },

  economy: { minPrice: 1, bonusFishChance: 0.1 },

  // Junk and treasure: this share of bites brings up something that is not a fish.
  junk: { chance: 0.04, treasureShare: 0.3 },
  // Size classes come from where the weight roll lands (0..1). Tiny is the bottom 10 percent.
  size: { tinyBelow: 0.1, giantAbove: 0.9, colossalAbove: 0.99, tinyMult: 0.8, giantMult: 1.5, colossalMult: 3 },
  rodPassives: { fasterBitesFactor: 0.75, slowerDriftFactor: 0.7 },

  // Shared world clock. Everything is counted from one fixed start time, so every player agrees.
  world: {
    epoch: Date.UTC(2026, 0, 1, 0, 0, 0),
    halfCycleMinutes: 20, // day length and night length
    seasonMinutes: 315, // 5 hours 15 minutes
    weatherMinutes: 15,
    fadeSeconds: 24, // how long dusk and dawn take to blend
    weatherLookAheadBlocks: 16,
    // Weights per season. Snow only exists in winter (it has no entry elsewhere).
    weatherWeights: {
      spring: { clear: 44, rain: 30, storm: 6, fog: 20 },
      summer: { clear: 56, rain: 14, storm: 18, fog: 12 },
      autumn: { clear: 34, rain: 26, storm: 10, fog: 30 },
      winter: { clear: 34, rain: 4, storm: 3, fog: 15, snow: 44 },
    },
    // Rainbow: only in spring, and only in the block right after rain (all players see the same).
    rainbowChance: 0.45,
  },
};
