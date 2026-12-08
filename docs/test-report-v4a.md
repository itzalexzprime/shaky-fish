# Test report — v4a (Rainbow Islands + Olymp)

## Built
- Level cap 600 (XP power 1.28, about 6.1M XP total), Colossal size class (top 1% weight, x3 price), new mutations Shocked x7.5 (Olymp places only) and Cursed x25 (needs a boost).
- Rainbow weather (spring only, right after rain), Rainbow Stairs card on the Map, Rainbow Islands.
- Olymp (level 250 + quests i1–i3) with Forge, Helios, Underworld, Palace sub-places.
- +30 fish (105 total), 7 new rods (19 total), quests i1–i4, h1, h2, lore 13–18, 12 new music tracks.
- Rod effects module (luck, mutation boost, night boost, Sea King, Gust).
- Save version 5 with migration from v4.

## Results
- Unit tests: 120/120 pass (`npm test`), including 12 new v4a rule tests.
- Server integration tests: 67/67 pass (`node tests/server/run.mjs all`).
- Production build: passes, no console errors in the browser.
- Browser: Map (stairs, locked and unlocked places), Rods tab (19 rods), Rainbow Islands and Olymp scenes, reel with Cloud Dancer Gust (no text overlap).
- Sizes checked: desktop, tablet 1024x768, phone landscape 812x375. Portrait shows the existing "turn your phone sideways" screen.
- Old v4 save loads and migrates to v5 intact.

## Bugs found and fixed
- Missing fish constants, a lore syntax error, lore used before definition, a duplicate import.

## Known limits
- Touch relies on the unchanged shared input code; no dedicated touch device test.
