# v4.1 part 2: fair play, level 1

A browser game can never be cheat-proof. The goal is to stop casual edits and to protect everything online.

## What changed
- **Signed saves.** Every save is written with a SHA-256 seal (`src/systems/integrity.js`). If the seal does not match on load, the save is marked
  *modified*. It is never deleted: it keeps working offline, and the game offers to restore the last good save.
- **Rolling backup.** Every two minutes a save that passes all checks is copied to a backup. A tampered backup is refused. Players that were on an older
  version also keep their original file next to the upgraded one (`...:before-v8`).
- **Sanity checks** on load and every 3 minutes (not while the tab is hidden): level vs XP, XP vs everything ever earned, money vs everything ever
  earned, rods vs level gates and quests, fish in the book vs fish caught, bag fish (real species, weight in range, mutations inside the rod slots,
  price matches the price formula). A ledger in the save records every D and XP ever earned. Existing players are taken as trusted at the moment
  they upgrade (save version 8), so nobody is flagged for what they had before.
- **Online is off for a modified save**: one gate in `src/online/api.js` blocks every request, `net.js` shows "Online features are off", and the World
  tab explains why. Settings shows the save status and a Review button.
- **Admin gifts are legit.** `save.legit` (rods, bag items) lets Part 3 gifts through the checks; gifted D and XP are counted in the ledger already.
- **Debug tools removed from production**: `window.__lake/__reel/__titan`, the debug CSS, and the `?server=` and `?profile=` page-address switches
  (dev mode only now). The built bundle has no game debug code.
- **Server** (`server/src`): the tournament check now also looks at the rod (mutations must fit the rod's slots, the mutation machine allows 3),
  tournament entries are capped per hour, and impossible claims are *strikes*: three in a day flag the player. One slip never does, and soft failures
  (weight rounding) are never counted. Flagged players are hidden from the tournament board and results, the Sea Titan top list, profile search and
  profiles, never hook global fish, and their entries are accepted quietly but not recorded. Flags are stored in `PlayersDO` and are visible to the admin panel (Part 3).
- Boss damage caps, catch timing, per-player and per-IP rate limits and the name rules were already on the server and are unchanged.

## Tests (all pass)
- `tools/test/integrity.test.mjs` (7): 3,200 catches of normal play with purchases and quests are never flagged; editing a save flags it and keeps it;
  a forger who re-signs the file is caught by the number checks (money, level, XP, rods, mutations, weights, prices, fish counts); a backup restores and
  clears the flag; a tampered backup is refused; an old v6 save is trusted once; gifts marked legit pass.
- `tools/test/server-fairplay.test.mjs` (8, against the real Worker code under `wrangler dev`): valid claims accepted and never flagged; seven kinds of
  fake score rejected; three impossible entries flag, one or two do not; rounding-type failures never flag; a flagged player is hidden from the board and
  profiles; name rules; requests without a key refused.
- `tools/test/migrate.test.mjs` (5): version 8 upgrade keeps levels, money, rods, fish and quests.

## Honest limits
The seal and the checks live in the browser, so a determined person can read the code and forge a consistent save. What they cannot do is get
that save accepted online as a legitimate one for long: the server re-checks every shared score, and players are identified by a key only they hold.
A player who downgrades the version number of a save to look like an old unsigned one is trusted once, as any old save is.
The identities were kept as they were (as agreed): the browser's secret key, with the public id as its hash. The server now adds flags and strikes per id.
