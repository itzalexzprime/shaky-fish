// How the simulated "normal active player" behaves. Every number here is an assumption you can tweak;
// the game's own rolls, prices, rods and conditions are used for everything else.
export const PLAYER = {
  hoursMax: 120, // stop the run here even if level 1000 is not reached
  startMs: Date.UTC(2026, 5, 1, 0, 0, 0),
  castOverheadSeconds: 1.92, // the throw and the "!" pause (same value the game uses)
  shakeSeconds: 3.0, // time spent on the shake minigame, when it is not skipped
  reelBaseSeconds: 7, // reel minigame length for a Common fish
  reelSecondsPerTier: 1.2,
  resultSeconds: 2.5, // catch popup, selling
  failBase: 0.04, // chance to lose the fish
  failPerTier: 0.06,
  failPerControl: 0.0006, // each control point lowers it
  failMin: 0.02,
  failMax: 0.6,
  skipShakeLure: 90,
  rowboatLevel: 20,
  // Places in the order a player moves on. Each one is used once its level is reached (quests are assumed done).
  places: [['shore', 1], ['olymp', 250], ['palace', 500], ['abyss', 520], ['depths', 650]],
  rodScoreSlotWeight: 25, // rod score = luck + this * mutation slots; a rod is bought when it beats the current one
  incomeCapQuantile: 0.99, // "typical income" ignores the top 1% of catches in a stretch, so one huge mutated fish cannot inflate it
  milestoneLevels: [10, 20, 50, 100, 300, 600, 1000],
  xpBands: [1, 10, 20, 50, 100, 300, 600, 1000],
};
