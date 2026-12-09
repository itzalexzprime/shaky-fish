// The pace you asked for, in minutes of normal active play. tools/sim/calibrate.mjs fits balance.xp.pace to this.
// Points in between are drawn on a log-log line so the curve stays smooth.
export const PACE_TARGETS = [[1, 0], [20, 30], [100, 210], [300, 600], [600, 1080], [1000, 1500]];
// Levels where the calibrator measures and adjusts the pace curve.
export const PACE_ANCHORS = [1, 5, 10, 20, 35, 50, 75, 100, 150, 200, 250, 300, 400, 500, 600, 800, 1000];

// Rods that may break the price curve on purpose: how many times the curve price they cost.
export const JOKE_RODS = { touchgrass: 10, wetnoodle: 10, mrfish: 1 };
// ---- price fix (v4.1): the curve a rod's price should follow, in D at the level where its gate opens ----
// Straight lines on a log-log scale between these points. Past the last point the same steepness carries on.
export const PRICE_CURVE = [[50, 50000], [100, 400000], [200, 2300000], [300, 50000000], [450, 160000000], [600, 450000000], [800, 1300000000], [1000, 1800000000]];
// Your starting targets were 50k (L50), 400k (L100), 8M (L200), 50M (L300), 1B (L600). The ones at or under the 3-hour line are kept;
// L200 and L600 were pulled down (and L450, L800 trimmed) because a typical player needs 10+ hours to earn them (see docs/report-v4.1-part1.md).
// A price should be about this many hours of the typical player's income at its gate.
export const PRICE_HOURS = [1, 3];
// Rods pinned to an exact price (the curve never touches them). Add { rodId: price } here.
export const FIXED_PRICES = {};
// Rods and boats with a gate below this level keep their hand-set prices (the early game already felt right).
export const CURVE_FROM_LEVEL = 40;
