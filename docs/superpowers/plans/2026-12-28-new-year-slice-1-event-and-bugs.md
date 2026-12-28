# New Year Part 1, Slice 1: bugs and the event

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the known bugs and make the wish, boosts, gift, Firework 2026 Rod and admin rods work in the current game, ready to publish without the new art.

**Architecture:** Dates and rules live in one shared file read by the game and the Worker. The Worker records one gift and one wish per player and repeats its answer when asked again; the game applies each answer once, in a single save change. Rod modes and wish enchants are plain data merged into the rod, like today's enchants.

**Tech stack:** JavaScript modules, Phaser 3.90, Vite 8, Cloudflare Worker with Durable Objects, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-28-new-year-part-1-design.md`

**Later slices, each with its own plan:** 2 pixel look and menus; 3 leveling and surprises; 4 names, friends, characters, profiles; 5 fish, rods and places; 6 trades; 7 Russian; 8 TypeScript and cleanup.

## Global constraints

- Moscow time, last day included. Wish `2026-12-28T21:00Z` to `2027-01-01T21:00Z`. Boost and gift `2026-12-28T21:00Z` to `2027-01-03T21:00Z`. Christmas end `2026-12-31T18:00Z`. Snow until `2027-01-14T21:00Z`.
- Luck x5 applied last. White bar x2, never above 0.6 of the track.
- Gift: 300,000 D, rod `firework2026`, title `2026`. One per player.
- Commit by path. Never add `login.md`, `Note.md`, `GUIDE.md` or `server/.wrangler-null/`. No Claude attribution.
- Existing saves lose nothing. `SAVE_VERSION` becomes 12, once.

## Review focus

1. The answer to a gift or wish request is lost: asking again gives the same reward, and it is applied once.
2. The device clock is wrong: the server clock decides.
3. A second tab or a linked device has already applied the gift: no double money.
4. A wish at the last second: the server's time of arrival decides, and no D is taken on refusal.
5. An old save with an enchanted rod: the enchant is still there after a wish.

## Tasks

### Task 1: Shared rules
**Files:** create `shared/newyear.js`; modify `src/data/rods.js`, `shared/titles.js`; test `tools/test/newyear.test.mjs`
**Produces:** `NEWYEAR`, `wishOpen(now)`, `boostOn(now)`, `giftOpen(now)`, `snowOn(now)`, `wishPrice(rod, owned): number|null` (null: not eligible), `checkWish({ rodId, enchants }): {ok}|{error}`

- [ ] Test the edges of each window (one ms before, first ms, last ms, one ms after).
- [ ] Test `wishPrice`: `rusty` owned 0; `mrfish` 1,500,000,000; `iciclerod` 20,000; `candycanerod` 150,000; null for `friendshiprod`, `firework2026`, `itzrod`, `nullscepter`, `krakenarm`, `prism`.
- [ ] Test `checkWish` rejects one, three, equal or unknown enchants.
- [ ] Add rods: `firework2026` (250 luck, lure 60, 5 slots declared, `modes`), `itzrod` (luck 845749874985749), `banhammer`, `glitchcrown` with `admin: true`; Rusty Stick luck 2.
- [ ] Run, pass, commit.

### Task 2: Save version 12
**Files:** modify `src/systems/store.js`, `src/systems/integrity.js`, `src/online/cloud.js`; test `tools/test/newyear-save.test.mjs`, `tools/test/migrate.test.mjs`
**Produces:** save fields `newyear: { gift: boolean, wish: null|{ rodId, enchants } }`, `wishEnchants: { [rodId]: [id, id] }`, `rodModes: { [rodId]: modeId }`

- [ ] Test: a v11 save with an enchant and mastery migrates with both intact and passes `checkState`.
- [ ] Test: `checkState` accepts a gift or wish rod in `legit.rods`, and flags wish enchants on a rod other than the wished one.
- [ ] Implement, run all save tests, commit.

### Task 3: What a rod does
**Files:** modify `src/systems/actions.js` (`currentRod`, `equipRod`, `setRodMode`), `src/systems/rodEffects.js`, `src/systems/reelSim.js`; test `tools/test/newyear-rod.test.mjs`
**Consumes:** Task 1, 2. **Produces:** `setRodMode(rodId, modeId)`, reel stats `slowStart: { seconds, shrink }`, `fireworks: true`, `barCap`

- [ ] Test: with the boost on, Rusty Stick luck is 10 and Firework mode 2 is 4000; off, 2 and 800.
- [ ] Test: bar size with the boost is `min(0.6, 2 * base)` with and without gust.
- [ ] Test: mode 1 has 3 slots and mode 2 has 5; mode 2 lure is 42.
- [ ] Implement, run, commit.

### Task 4: Fireworks in the reel
**Files:** modify `src/systems/reelSim.js`, `src/scenes/Reel.js`; test `tools/test/fireworks.test.mjs`
**Produces:** `s.rockets: [{ y, from: 1|-1, age, hit }]`; constants `FIREWORK = { warn: 0.8, hitProgress: 0.15, half: 0.022 }`

- [ ] Test: a rocket through the bar sets progress to 0.15; from 0.1 it stays 0.1; a rocket beside the bar changes nothing.
- [ ] Test: for 200 seeded reels, whenever rockets are due together there is a place where the bar fits.
- [ ] Draw the red dashed line, rocket and burst; commit.

### Task 5: Server
**Files:** create `server/src/newyear-state.js`; modify `server/src/world-do.js`, `server/src/index.js`, `server/src/xmas-state.js`, `server/src/admin-state.js`, `shared/config.js`, `shared/validate.js`; test `tools/test/newyear-server.test.mjs`
**Produces:** `POST /api/newyear/gift` and `/api/newyear/wish { rodId, enchants }` (auth `key`), `POST /api/admin/xmas/end { endTime }`, `POST /api/admin/owner { code }`

- [ ] Test: two gift calls give one row and the same answer; a second, different wish returns the first wish; outside the window both return `closed`.
- [ ] Test: "Set exact end" revives an ended run with the same `runId` and keeps claims.
- [ ] Test: gifting an admin rod fails with `owner_only` for anyone but the owner and for "all online".
- [ ] `wakeCapacity` 777 with the meter reset once; `hookChance` 0.2; the weekly reset clears `catches`; Titan health 6,000 per active player, 6,000 to 60,000.
- [ ] Implement, run server tests one file at a time, commit.

### Task 6: Gift, wish and Santa in the game
**Files:** create `src/systems/newyear.js`, `src/ui/wish.js`, `src/scenes/Santa.js`; modify `src/ui/hud.js`, `src/main.js`, `src/ui/menus.js`; test `tools/test/newyear-client.test.mjs`
**Consumes:** Tasks 1 to 5. **Produces:** `claimGift()`, `makeWish(rodId, enchants)`, `applyWish(answer)`

- [ ] Test: applying the same answer twice changes the save once; a refusal takes no D; an existing enchant survives.
- [ ] Build the wish picker, the gift popup, the boost line and the Santa scene with the note; commit.

### Task 7: Bugs
**Files:** `src/ui/menus.js`, `src/ui/dom.js`, `src/systems/store.js`, `src/scenes/Lake.js`, `src/systems/world.js`, `src/systems/roll.js`, `src/systems/nullbiome.js`, `src/online/cloud.js`; test `tools/test/bugs-2026-12.test.mjs` and a browser check

- [ ] One failing test per bug in section 13 of the spec, then its fix, then a commit. Bugs 1, 2, 3 and 6 are checked in a real browser.

### Task 8: Check the slice
- [ ] All offline tests, all server tests, production build.
- [ ] Browser: new player, old save, two tabs; phone 375x812 and 812x375.
- [ ] Fresh code review; fix what it finds.
