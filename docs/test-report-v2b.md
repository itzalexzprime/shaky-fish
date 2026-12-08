# v2b test report

Tested in a real browser on the production build (`npm run build`, served with `vite preview`) and the dev build, plus 85 automated unit tests (`npm test`, all passing). v2a was finished and tested first (see `test-report-v2a.md`).

## Result: all passed

| Feature | What was tested | Result |
|---|---|---|
| Boats | Boats shop gates (level and money); buying the Rowboat; the dock button opens the shop when you have no boat and rows out or back when you do; far zone shows a boat instead of the pier; far-only fish appear (Tidal Manta, Shoal Tuna seen) and never near the pier; far zone gives rarer tier weights | Pass |
| Storms | Rowboat is sent home when a storm starts ("A storm drove you back to shore") and cannot go out in a storm; the Stormrunner stays out in a storm; trip time 3.2s vs 1.4s | Pass |
| NPCs and quests | One fisherman per place (Old Barnaby, Greta Icefoot, Mags Marsh) with 4 quests each; all 4 quest types (catch X, catch a fish, sell total, reach a level); progress bars; claiming gives D, bait and titles; no double claims | Pass |
| Lore | Each quest unlocks a lore page about the Sea Titan, its heartbeat and the guardians; the Book shows 12 pages with locked pages hinting which quest unlocks them | Pass |
| Junk and treasure | Junk card, bag row, selling, junk book; chests pay D and bait at once with confetti; a natural bite (random forced) turned up a chest; unit-tested rate is 4 percent (limit 3 to 5) with about 30 percent chests | Pass |
| Fish sizes | About 10 percent Tiny and 10 percent Giant; Giant Cod sold for 30 D (x1.5), Tiny for 16 D (x0.8); size tags in bag and on the catch card; Golden Greedy Cod stays 800 D without a size class | Pass |
| Record board | Book > Records lists the biggest catch of each fish and matches the saved best weight | Pass |
| Achievements and titles | 23 achievements; earned once; toasts appear; titles are earned and chosen on the Profile; skins unlock from achievements | Pass |
| Rod skins | Locked skins stay locked; choosing one changes the rod colours and shows a particle trail at the rod tip | Pass |
| Trophy shelf | Up to 5 fish added from the Bag, shown on the Profile, removable, kept after selling; the shelf refuses a 6th fish and junk | Pass |
| Daily reward | Shows on load; claimed through the real button; +100 D and 2 Worms on day 1; same-day claim blocked; next day makes streak 2; a missed day resets to 1; day 7 includes a mutation surprise (unit tested, plus a small chance on other days) | Pass |
| Bait | Selecting bait and using one per cast (3 became 2 in a real cast); worm shortens the wait, shiny and golden raise luck | Pass |
| Event slot | The time HUD shows an Event slot ("None soon"); the data layer has an empty event hook | Pass |
| Audio | First click unlocks audio; music loop per place and day/night (6 tracks) switches correctly; rain sound in rain and storms; all 17 sound effects play with no errors; mute silences everything; music and effects volume sliders save | Pass |
| Shake slider | At 0 percent camera shake is off and the Shaky Wand wobble is gone; at 50 percent the wobble halves; setting is saved | Pass |
| Save migration | A v1 save and a v2a save both load, become version 3, keep money, level, rods, bag, book and location, and rebuild the catch count from the book; odd or broken data is repaired; the migrated save plays on (caught a fish) | Pass |
| Production build | Full run of the production build: daily reward, buying a boat, a far-zone catch with bait, all 8 menu tabs, the reel lab from Settings, audio | Pass, 0 console errors |
| Input | Mouse, keyboard and touch tested in v2a for casting, shake and reel; DOM menus tested with clicks | Pass |
| Phone layout | Landscape 667x375 and 812x375: HUD wraps into two rows with no overlaps | Pass |

## Bugs found and fixed while testing

- The first version of the test harness fast-forwarded the game wrongly (Phaser's tweens read the real clock). Fixed in the harness, not the game.
- Daily reward and junk cards did not stop you casting with Space behind them. They now pause casting.
- Test fix: the 66 core fish count now allows the 6 far-zone fish added in v2b.

## Calls I made where the spec was open

- Far zone fish: 6 new fish live only far out (2 per place), and far zones shift the tier weights toward rarer fish. Total is now 72 fish.
- Rowboat: 5,000 D, level 20. Stormrunner: 60,000 D, level 70.
- Quests are tracked from your totals, so an old save with lots of catches can claim the first quests straight away.
- Achievements for "each rod level" are 4 milestones (levels 15, 50, 150, 300). There are 23 achievements and 8 rod skins.
- The Reel lab moved into Settings to keep the bottom bar uncluttered.
- Audio is generated in the browser with the Web Audio API, so there are no sound files and nothing to license.
- Tiny sells at 80 percent and Giant at 150 percent. Balance numbers are in `src/data/balance.js`.
- Nothing was committed to git and nothing was published.
