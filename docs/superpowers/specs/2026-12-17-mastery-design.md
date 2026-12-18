# Rod Mastery and Streaks (Xmas Update part 2, build A)

Date: 2026-12-17. Status: draft for approval. Part B (the NULL biome, N$, the NULL shop) is a separate design and is built after this ships.

## Intent

Endgame players have no long goal tied to a single rod. Mastery gives every rod its own grind: a few hard quests that only count while that rod is in hand. Finishing them turns the rod golden and rolls one random buff. Streaks reward unbroken fishing with a mastered rod. The player should feel "this rod is mine" and want to redo it for a better roll.

## Goals

- Every rod the player owns can be mastered, with 3 to 4 quests each, generated from templates so 41 rods do not need 150 hand-written quests.
- Mastering gives a golden skin (the rod's own colours turned gold) and exactly one buff.
- Redo wipes the skin, buff and progress and rolls new quests and a new buff.
- Streaks with a mastered rod add luck and XP, and unlock the streak-only Flamy mutation.
- The rare Null Rod buff adds a tap-to-swap NULL button to the reel.
- Old saves lose nothing. The new save passes the fair-play checks.

## Non-goals

- No server changes. Mastery lives in the signed save and rides the existing cloud sync.
- No NULL biome, N$, NULL shop or new NULL fish. The NULL mutation is only defined (dormant) so part B can use it.
- No mastery for rods the player does not own. No leaderboard, trading or rebalancing of existing rods.

## Anti-goals (a failure even if it technically works)

- Mastery reachable in a few minutes, or reel becoming instant from stacked haste.
- A mastered save flagged "modified" by the fair-play check (this would lock online features).
- Any existing save losing money, rods, fish, quests or enchants on upgrade.

## Constraints from the code

- Save is versioned and signed (`store.js`, `integrity.js`). This bumps `SAVE_VERSION` 9 to 10, once, with fields for both A and B. `tools/test/migrate.test.mjs` asserts version 9 and must change.
- `checkState` rejects prices that do not match `priceOf`, so Flamy and NULL must exist in `mutations.js`. It also rejects mutation stacks above the rod's slots.
- Cloud sync fingerprints everything except xmas, hints, friendship, flags and advent, so mastery progress counts as progress by default (`online/cloud.js`).
- Haste works as `fill / max(0.2, 1 - haste/100)`, so 80 haste is already the cap (`reelSim.js`).
- Rod stats pass through `currentRod()` in `actions.js` (rod, then enchant, then chaos event). Mastery slots in after the enchant.

## Approaches considered

1. **Data layers on the existing pipeline (chosen).** `masteredRod()` merges the buff like `enchantedRod()` does. Quest progress hooks `recordCatch` like `advent.onCatch`. Matches how the game works, so sync, anti-cheat and tests carry over.
2. **Rewrite rod stat computation into one pipeline.** Cleaner in theory, risks every rod and enchant. Rejected.
3. **Hand-written quest list per rod.** Full control, but 150+ entries and redo could not give different quests. Rejected for generated templates.

## Design

### Data and save (version 10)

```
save.mastery = {
  rods:   { [rodId]: { status: 'active' | 'mastered', times: n, seed, quests: [{ type, n, tier?, progress }], buff } },
  streak: { n, rod, best }
}
save.nullCash = 0        // N$, unused until part B
```

`migrate` fills defaults. `checkState` verifies: rod ids are real and owned, `status`/`buff` shapes are valid, buff numbers sit inside the allowed ranges, streak counts are non-negative integers.

### Quests

`src/data/mastery.js` holds the templates. A rod gets 3 quests (4 if its level is 250 or higher) picked from the pool by a stored `seed`. Types never repeat on one rod.

| Template | Counts |
|---|---|
| Rare-or-better catches | fish at or above a tier scaled to the rod's level |
| Mutated catches | fish with at least one mutation |
| Giants | Giant or Colossal size |
| Night / weather catches | night, or storm/fog/snow/rain |
| Streak | reach a streak of N with this rod (see "Streak during quests" below) |
| Different species | N distinct species with this rod |
| Same-spot grind | N catches in the rod's most-used place |

Targets scale with the rod's level and luck, aiming at roughly 2 to 4 hours of play per rod (to be tuned with `tools/sim`). Progress counts only main catches while that rod is equipped, never bonus fish.

**Streak during quests:** the streak counter runs for any owned rod while that rod has active mastery quests, so the streak quest can be completed. The luck, XP and Flamy bonuses apply only with a **mastered** rod.

**Redo:** wipes the rod's entry, bumps `times`, rolls a new seed. The new quest set must differ in at least one template from the previous one. Free, with a confirm dialog that shows the buff being lost.

### Buff roll

One roll when the last quest finishes. Weights are my calls, tunable in `balance.js`:

| Buff | Weight | Effect |
|---|---|---|
| Luck | 26 | +30 to 80% luck (`luckMul` 1.3 to 1.8). Floor so weak rods still gain: `luck = max(rod.luck * mul, rod.luck + (mul - 1) * 100)`, because Rusty Stick (0 luck) and Wet Noodle (1) would otherwise get nothing |
| Haste | 22 | +40 to 98 haste points. Excluded on rods with base haste of 60 or more (it would be wasted) |
| Mutation | 18 | one good mutation (golden, greedy, shaky, electric, ghost, prismatic, cosmic) boosted 3x to 8x |
| Two passives | 17 | two distinct picks from: fastBites, slowDrift, grip, gust (2s), deepFreeze, revealHidden, bonusFish, immuneLightning |
| Bigger fish | 16 | pushes the weight roll up: `u' = 1 - (1-u)^k`, k from 1.3 to 2.0, so Giant and Colossal come sooner. Stays inside the fish's weight range |
| **Null Rod** | 1 | +90% luck, +120 haste, NULL mutation chance (dormant until part B), and the NULL swap button |

Haste cap: the plan was 90 while a mastered rod is equipped. Measured during the build: at 90 a full-haste catch takes 0.5 s (1.0 s at 80), which removes the reel minigame, so the cap stays 80. `MASTERY.hasteCapMastered` is one number if you want to raise it. Haste buffs still help rods below the cap.

### Streaks

- A streak is consecutive catches with the same mastered rod. Reel escape (fish got away) or switching rods resets it. Junk and treasure do not break it. `best` is kept for display.
- Bonuses (constants in `balance.js`, calls to tune): luck +0.5% per streak point up to +50%; XP +1% per point up to +100%.
- From streak 20, Flamy (x7.7 price, confirmed by the owner) is rolled. It uses `needsBoost`, with the boost supplied only by the streak. Because x7.7 is about Shocked's size (x7.5, 1 in 60), my call is a base chance of 1 in 60 at streak 20, rising to 1 in 15 at streak 100. Flamy XP multiplier 1.8, same as Shocked.

### Null Rod swap (reel)

- A NULL button shows in the reel scene when the equipped rod has the Null Rod buff. One use per reel.
- Tap rerolls the fish with `pickFish` at doubled luck and `minTier` equal to the current fish's tier, so it is never worse. Reel params and state are rebuilt for the new fish, progress becomes `min(progress, 0.3)`, and a 0.7s grace period applies.
- `Reel` returns the final fish to `Lake.afterReel`, which records that fish.
- Disabled for server-hooked global fish, secret fish and the Sea Titan.

### Golden skin

Derived from `rod.look`: shaft and tip pulled toward gold, gold sparkle particles. Applied automatically while a mastered rod is equipped. A cosmetic skin the player picked still wins.

### UI

Mastery panel in the Rods tab (progress bars, buff, redo), a streak chip beside the rod name in the HUD, a streak line in the catch popup, a short buff-reveal moment on completion. Built with the `frontend-design` and `unslop` guidance so it does not look generated, in the game's existing paper style.

### Files

New: `src/data/mastery.js`, `src/systems/mastery.js`, `src/ui/tabs-mastery.js`, `tools/test/mastery.test.mjs`. Changed: `store.js` (v10, migrate), `integrity.js`, `actions.js` (`currentRod`, `recordCatch` hook), `roll.js` (`rollSize` boost), `mutations.js` (flamy, null), `balance.js`, `Reel.js`, `reelSim.js` (haste cap), `Lake.js` (afterReel, escape hook), `hud.js`, `menus.js`, `art/skinFx.js`, `migrate.test.mjs`, `GUIDE.md`.

## Tests

Pure unit tests for quest generation, progress counting, buff roll ranges, streak reset rules and the swap rule. A migrate test for 9 to 10. A `checkState` test that a mastered save with Flamy and a boosted fish passes, and that an impossible buff fails.

## Left to the builder

Exact quest targets (tuned with the sim), art details of the gold skin, and copy.
