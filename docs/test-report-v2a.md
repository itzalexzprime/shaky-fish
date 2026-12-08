# v2a test report

Tested on the production build (`npm run build`, served with `vite preview`) and the dev build, in a real browser, plus 55 automated unit tests (`npm test`).

## Result: all passed

| Area | What was tested | Result |
|---|---|---|
| Build | `npm run build`, then a full playthrough of the production build (6 catches across all 3 locations and different conditions, all 4 menus) | Pass, 0 console errors |
| Locations | Travelled between Shaky Shore, Frostmere Lake and Murkwater Swamp with the Map; caught fish through the real cast, bite, shake, reel flow in each | Pass |
| Fish conditions | 7,650 live fish rolls across every location, season, day/night and weather combination, with 3 rods (including the hidden-fish rod). Every fish was checked against its own season, day/night, weather and location rules | Pass, 0 violations |
| Rare fish | Cryo Koi and Frostmaw Sturgeon only appear in Winter + Night + Snow; Night Shark only at night in a storm; hidden fish only with Void Lantern | Pass |
| Clock | Seasons checked at 9 boundaries (2+ years) switch every 5h15m; day/night alternates every 20 minutes; same moment gives the same weather; snow only in winter; HUD countdowns and icons follow the debug time offset | Pass |
| Rods (stats) | All 12 rods: luck, lure, control, haste and slot values match the spec table and reach the reel | Pass |
| Rods (gates) | Level and money gates shown and enforced in the Rods tab; buying deducts money; Ghostline is not for sale and is handed over after 50 fish types | Pass |
| Rods (passives) | Ghostline skips the shake; Zeus Fork blocks lightning (progress unchanged, shield flash); Frostbite freezes the fish for 1 second; Stormcaller and Greedy Hook raise their mutation odds; Shaky Wand wobbles; Coral slows the drift; Void Lantern reveals hidden fish | Pass |
| Reel behaviours | Zeus Fish lightning drops progress to about 10 percent and the fish stays hooked; Cryo Koi freezes the bar; Hex Eel flips the controls; Phantom Ray teleports | Pass |
| Mutations | Prices multiply and divide (Golden Greedy Cod = 800 D); stacking is limited by rod slots and each extra slot is far rarer; Cosmic only on Mythic or Exotic; Agonoic never sells below 1 D | Pass |
| Save migration | A v1 save (no version field) loads, is upgraded to version 2 with location Shore, and keeps money, level, rods, bag and book. Corrupt saves start fresh instead of crashing | Pass |
| Input | Mouse, keyboard (Space, Up arrow) and touch events all cast, hit shake discs and lift the reel bar; releasing drops it | Pass |
| Phone layout | Landscape 812x375: HUD fits with no overlaps | Pass |

## Bugs found and fixed while testing

- A new XP curve was needed for a level cap of 300. The first curve would have taken about 777 hours; it is now about 2.5 h to level 50 and about 96 h to level 300 (simulated).
- The empty "event" slot in the conditions panel left a thin gap. Fixed.
- Test setup issues only (not game bugs): Phaser tweens run on the real clock, so fast-forward tests needed to advance `Date.now()` too.

## Calls I made where the spec was open

- Ghostline unlocks by catching 50 different fish types only (no money or level needed), since the spec says it is the exception to money plus level.
- Prices for the new rods (the table had none): Stormcaller 40,000, Frostbite 90,000, Greedy Hook 200,000, Shaky Wand 1,500,000, Void Lantern 6,000,000, Zeus Fork 25,000,000. All are in `src/data/rods.js`.
- Three fish are "hidden" and only appear with the Void Lantern: Wisp Fish, Rimefang Eel, Drowned Sturgeon.
- Zeus Fish now needs a storm and Phantom Ray needs night (they use the new conditions system).
- The "next event" slot exists in the HUD code but stays hidden until v2b.
- Debug tools (`?debug=1`) add a panel for changing the clock, weather, rods and level.
