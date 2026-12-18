# The NULL biome (Xmas Update part 2, build B)

Date: 2026-12-18. Status: approved by the owner's brief (decisions listed in "Calls I made"). Built after Rod Mastery (build A).

## Intent

A rare, shared, time-limited place that only holds Legendary and Mythic fish, has its own money (N$) and a shop of strong rods and baits. It is an event the whole community hears about, and a reason to keep the game open. The NULL relic is only obtainable now; a quest in the next update will use it.

## Goals

- The server rolls 1 in 10,000 every minute (lazily, when polled, no timers). A run lasts 40 to 90 minutes and is shared by every player.
- Every player can enter at any level. The place kicks you to Shaky Shore when it closes.
- Only Legendary (5 fish) and Mythic (3 fish) live there. No Exotic.
- Fish caught there are tagged NULL fish. They pay N$ only, only while the biome is open and you are standing in it. Normal fish still sell for D. NULL fish left in the bag when it closes are auto-converted to N$.
- NULL shop (open only in the biome): 8 rods buyable at any level, 3 best baits, the NULL relic, all priced in N$.
- 5 minutes before the end: a closing-soon warning.
- The NULL mutation (x20) stays exclusive to a mastered Null Rod (already in `mutations.js`).

## Non-goals

- No quest for the relic (next update). No N$ outside the biome (the pill is hidden; the balance still saves).
- No server-side N$ ledger (like D, it is local and fair-play checked).

## Anti-goals

- Stockpiling NULL fish to sell later for D. Old game versions that do not know NULL fish reading a new save.
- The Christmas "event over" logic closing the NULL biome (or the reverse).

## Design

**Server** (`shared/null.js`, `server/src/null-state.js`): one kv record `{ runId, startTime, endTime, active }`, same shape idea as the Christmas run. `nullTick()` runs when the state is polled: if no run is live it rolls once per elapsed minute (capped at one day of catch-up) with a pure, injectable `rollNullStart`. A hit creates a run of 40 to 90 minutes and writes a world-feed announcement. `adminNullStart(minutes)` / `adminNullStop()` for testing. The public part rides in `admin.nullb`, next to `admin.xmas`. Tests use `ALLOW_TEST_HOOKS` (`/api/dev/null-chance`) plus the existing dev clock.

**Client clock** (`src/systems/nullbiome.js`): same trust model as `christmas.js` (server clock offset, a `seen` value that never goes backwards), stored in `save.nullb`. It also owns `closingSoon()`, `settleNullFish()` and `nullValue(item)`. `nullb` is excluded from the cloud fingerprint.

**Save v11**: `nullb`, `ledger.nullEarned`. Version bump so an old v10 game refuses the new save (`newer_game`) instead of selling NULL fish for D. `checkState`: `nullCash <= ledger.nullEarned`; NULL-shop rods need `nullEarned >= price`; a NULL fish must be a fish that lives in the biome.

**Money**: `nullValue(item) = max(1, round(item.price / NULLB.dPerN))` with 1 N$ per 1,000 D, so mutations count. `sellOne/sellAll` skip NULL fish; `sellNullOne/sellNullAll` pay N$ in the biome.

**Place**: location id `null` (so the Null Rod buff works), flagged `biome: 'null'` (not `eventOnly`, which is the Christmas flag). Always the same corrupted sky, no weather. Map card and chip only while open. Tapping the Trader's stall opens the shop; the chip also has a Shop button for phones.

## Approaches

1. Reuse the Christmas run record and clock as they are (chosen, with a separate record): proven offline and clock-cheat behaviour. 2. One generic "runs" system for both events: cleaner, but rewrites a live feature. Rejected. 3. A client-only clock roll: people could change the device time. Rejected by the owner.

## Calls I made (owner can change any)

- Any level can enter; no level on shop rods (a hidden `level` is still set so mastery quests scale).
- NULL fish sell only while standing in the open biome; leaving early keeps them in the bag until close, when they convert.
- Bonus fish (Driftwood, Overflow) do not trigger in the biome; Friendship copies are off there.
- 1 N$ = 1,000 D of fish price. Rods 1,500 to 100,000 N$; baits 120 to 900 N$ per pack of 5; relic 25,000 N$ (one).
- Biome announcement text and fish names are mine.
