// The pace you asked for, in minutes of normal active play. tools/sim/calibrate.mjs fits balance.xp.pace to this.
// Points in between are drawn on a log-log line so the curve stays smooth.
// New Year 2026: players quit on the climb from 50 to 300, so level 100 now takes 30 minutes (was 2 h), 300 takes 2.5 h (was 10) and 1000 about 10 h (was 25).
export const PACE_TARGETS = [[1, 0], [10, 3.5], [20, 9], [35, 12], [50, 15], [100, 30], [300, 150], [600, 330], [1000, 600]];
// v4.1b: level 20 (where the fun starts) in about 9 minutes, never over 10; level 50 about 15 minutes in.
// Level 100 was 3.5 h; with 20 and 50 this early that left a wall (4-5 min per level) between 50 and 100, so it is 2 h now.
// Levels where the calibrator measures and adjusts the pace curve.
export const PACE_ANCHORS = [1, 5, 10, 20, 35, 50, 75, 100, 150, 200, 250, 300, 400, 500, 600, 800, 1000];

// Rods that may break the price curve on purpose: how many times the curve price they cost.
export const JOKE_RODS = { touchgrass: 10, wetnoodle: 10, mrfish: 1 };
// ---- price fix (v4.1): the curve a rod's price should follow, in D at the level where its gate opens ----
// Straight lines on a log-log scale between these points. Past the last point the same steepness carries on.
export const PRICE_CURVE = [[3, 100], [6, 400], [10,4400], [16,12000], [26,17000], [50,100000], [200,190000], [300,200000], [450,6200000], [600,12000000], [1000,35000000]];
// v4.1b: the first rods were pulled down with the faster levels (Stormcaller 50k -> 25k) so a rod arrives about when its gate opens.
// Your starting targets were 50k (L50), 400k (L100), 8M (L200), 50M (L300), 1B (L600). The ones at or under the 3-hour line are kept;
// L200 and L600 were pulled down (and L450, L800 trimmed) because a typical player needs 10+ hours to earn them (see docs/report-v4.1-part1.md).
// A price should be about this many hours of the typical player's income at its gate.
export const PRICE_HOURS = [1, 3];
// Rods pinned to an exact price (the curve never touches them). Add { rodId: price } here.
export const FIXED_PRICES = { rowboat: 5000, friendshiprod: 2000, iciclerod: 20000, snowstormrod: 750000, aurorarod: 14000000 }; // event rods: curve price + up to 20%
// Rods and boats with a gate below this level keep their hand-set prices.
export const CURVE_FROM_LEVEL = 1;
