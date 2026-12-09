# v4.1 part 1: XP and progression, then the price fix

How to re-run everything: `node tools/sim/sim.mjs --model after`, `node tools/sim/price-report.mjs`, `node tools/sim/compare-prices.mjs`,
`node --test tools/test/migrate.test.mjs`, `node tools/test/playtest-levels.mjs 30`.

## XP
- Every catch pays a percent of the XP needed for the player's current level: Common 1-2%, Uncommon 4%, Rare 10%, Epic 25%,
  Legendary 60%, Mythic 150%, Exotic 400%, Secret 1000% (`balance.xp.catchPct`).
- Extra XP: first catch of each species (`firstCatchPct`), good mutations multiply XP (`mutationMult`), Giant x1.5 and Colossal x3,
  quests and achievements pay XP too.
- `balance.xp.pace` scales all of it by level. The literal percentages alone would give about a level per catch once Olymp opens
  (Legendary-only water), so the pace curve is what lands the 20-30 hour target. It was fitted by `tools/sim/calibrate.mjs`.
- `xpForNext` is unchanged, so every stored (level, XP) pair is still valid.

| level | before | after | target |
|---|---|---|---|
| 10 | 4 min | 4 min |  |
| 20 | 23 min | 8 min | 8-10 min (cap 10) |
| 50 | 76 min | 17 min | ~15 min |
| 100 | 5.1 h | 105 min | 2 h |
| 300 | 38.9 h | 9.7 h | ~10 h |
| 600 | 60.9 h | 18.2 h | ~18 h |
| 1000 | 103.0 h | 25.5 h | 20-30 h |

## Second pass (early game for promotion)
Level 20 (where the fun starts) now takes about 9 minutes (never over 10) and level 50 about 15-17 minutes. Level 100 moved from 3.5 h to 2 h:
with levels 20 and 50 this early, 3.5 h would have been a wall of 4-5 minutes per level between 50 and 100. To revert, edit `PACE_TARGETS`
in `tools/sim/targets.js` and run `node tools/sim/calibrate.mjs --rounds 30 --smooth 0.1 --write`. One catch can pay at most 2 levels of XP
and one quest or achievement at most 3 (`maxLevelsPerCatch`, `maxLevelsPerReward`), so early level-ups cannot stack into one big jump.
The first rods were pulled down to match (Bamboo 100, Driftwood 400, Coral 1.5k, Reef Runner 4k, Stormcaller 25k): the level 50 rod is
affordable at about 15 minutes and its gate opens at about 17. Rowboat stays at 5,000.

## Prices
Typical income is measured per player with each catch capped at the 99th percentile of its stretch, median of 21 simulated players.
It is flat (about 10k-25k D/min) from level 50 to 250, then jumps about 40x when Olymp opens, so no single "hours of income" number fits
every level. Your starting targets were kept wherever they cost 3 hours of typical income or less, and pulled down where they did not:
level 200 8M -> 2.3M, level 600 1B -> 450M (Trident 550 -> 330M, level 450 -> 160M, level 800 -> 1.3B). The curve is `PRICE_CURVE` in
`tools/sim/targets.js`; `node tools/sim/set-prices.mjs --write` writes it into `rods.js` and `boats.js`.

```
item                    gate   before    after   time to earn (typical player): before -> after
Bamboo Rod                 3      150      100      <1m -> <1m
Driftwood Rod              6      600      400      <1m -> <1m
Coral Rod                 10     2.5k     1.5k       2m -> 2m
Reef Runner               15       8k       4k       3m -> 4m
Stormcaller               50      40k      25k       4m -> 3m
Frostbite Rod             60      90k      52k       7m -> 4m
Greedy Hook               80     200k     160k      21m -> 15m
Shaky Wand               150     1.5M     1.1M     2.3h -> 107m
Void Lantern             200       6M     2.3M     7.7h -> 2.7h
Zeus Fork                280      25M      30M      39m -> 42m
Cloud Dancer             170      12M     1.5M    17.5h -> 2.3h
Zeus Rod                 300      60M      50M      78m -> 61m
Magma Rod                320      90M      60M      99m -> 63m
Helios Rod               450     400M     160M     6.4h -> 2.9h
Hades Hook               450     400M     160M     6.4h -> 2.9h
Poseidon's Trident       550    1.50B     330M    12.0h -> 2.2h
Starlight                700       4B     790M     9.4h -> 107m
Chronos                  750       6B       1B    13.0h -> 2.1h
King Greed               800      10B    1.30B    20.2h -> 2.7h
Touch Grass               50       1M     250k      95m -> 29m
Blossom                  600       2B     450M    10.1h -> 2.0h
Sunburn                  600       2B     450M    10.1h -> 2.0h
Harvest                  600       2B     450M    10.1h -> 2.0h
Slot Machine             400     500M     110M     7.9h -> 112m
Overflow                 120       5M     630k     8.5h -> 68m
Wet Noodle                20     100k      62k      20m -> 39m
Mr. Fish                 900      50B    1.50B    89.4h -> 2.8h
[boat] Rowboat            20       5k        =       1m -> 3m
[boat] Stormrunner        70      60k      96k       5m -> 8m
```

- Joke rods still break the curve: Touch Grass (10x the curve), Wet Noodle (hand-set 100k).
- Mr. Fish (level 900, was 50B) now costs 1.5B and also needs the "Friend of the Lake" achievement (finish every fisherman's quests).
  The other endgame rods are craft-only already.
- Stormrunner went 60k -> 140k to sit on the curve. Elevator, enchant tables and the mutation machine are cheap against typical income, so untouched.
- There is no Friendship Rod in this game, so none was added or priced.

## Saves
Save version 6 -> 7. The migration never lowers a level, keeps money, rods, fish, quests and achievements untouched, and grants levels if stored
XP is now enough for more. Nobody is refunded or loses a rod. Tests: `tools/test/migrate.test.mjs` (5 pass).
