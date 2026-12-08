# Test report — v4c (events, Owl's Land, enchants, relics, Mutation Machine, Secret, endgame rods)

## Built
- Level cap 1000. Save version 6 (adds relics, enchants, the elevator and three new materials; older saves migrate).
- Night events from the shared world clock: Blood Moon (about 1 night in 12: red sky and moon, Cursed fish more likely for every rod, Blood Shards, 5 Blood Moon fish) and Meteor Shower (about 1 in 7: shooting stars, Stardust, 5 Meteor fish). Shown in the HUD event slot.
- Owl's Land: level 300, open at night only, reached by elevator (4,000 D a ride or 100,000 D for unlimited rides). The elevator takes you home at sunrise. 16 fish of its own. The enchant table lives here.
- Relics (Normal, Space, Celestial, Event) and 19 enchants (Normal, Space, Celestial, Event, Joke). One enchant per rod; a new one replaces the old one after a warning.
- Mutation Machine: level 100 and Hermes's two quests; costs 25% of the fish's value; adds one mutation (70% good, 30% bad); a fish holds at most 3.
- Secret rarity: Sasha and Masha, about 1 in 5,000,000 casts, 8–9 kg, 100,000 D per kg, no size or mutations. Announced to everyone online. The server validates Secret catches and refuses fakes.
- 40 new fish (Owl's Land 16, Blood Moon 5, Meteor Shower 5, 12 more for the Olymp places, 2 Secret).
- 15 new rods (36 in total): Starlight, Chronos, King Greed, Touch Grass, Blossom, Sunburn, Harvest, Slot Machine, Overflow, Wet Noodle, Mr. Fish and the four online rods (Orca Fang, Megalodon Jaw, Titan's Spine, Leviathan Fang). The Orca, Megalodon and Narwhal teeth drop only from a server-confirmed global catch.
- A new Magic tab (relics, enchant table, Mutation Machine). The menu tab bar now scrolls instead of widening the menu.

## Results
- Unit tests: 142/142 (`npm test`), 13 new in `tests/v4c-rules.test.mjs`.
- Server integration tests: all passing (`node tests/server/run.mjs all`, real `wrangler dev`).
- Production build passes; no console errors in the browser.
- Browser, checked: Owl's Land with a Blood Moon, Meteor Shower sky, HUD event slot, Magic tab (relics, enchanting a rod, Mutation Machine adding Greedy to an Owlfish for exactly 25% of its value), Map with the elevator buttons, the Sasha catch card (Secret, 8.51 kg, 851,000 D).
- Sizes: desktop, tablet 1024x768, phone landscape 812x375.

## Bugs found and fixed
- Ten tabs made the menu wider than the screen (tab bar now scrolls).
- The new crafting materials had no display names in the rod craft hints.
- The elevator buttons were dimmed with the locked card.

## Known limits
- The level-up and achievement toasts can briefly cover a small catch card on a phone in landscape.
- Secret odds were tested with the injected random number; a real one in 5,000,000 cast cannot be played through.
