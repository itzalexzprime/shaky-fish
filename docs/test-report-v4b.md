# Test report — v4b (The Abyss + submarine)

## Built
- Level cap 800.
- Captain Brine at Poseidon's Sea Palace with three quests (s1–s3). Finishing them is the "submarine".
- The Abyss (level 520, Palace open, Brine's quests) and The Depths (level 650, Abyss open): dark water, a lantern circle around the bobber (a Glow rod lights a wider circle), a seabed with glowing lamps and a yellow submarine deck instead of a pier. No clock or weather down there.
- 30 new fish (Abyss 16, Depths 14): many with Colossal-class weights, 8+ Exotic, hidden fish that only a Glow rod reveals, new reel behaviours on the big ones.
- Rods, crafted from materials (not bought): Abyssal Angler (Deep Glow: reveals hidden fish, 15% Ghost, 2.5x Exotic weight in deep water) and Kraken Arm (Grip: reel progress drains 50% slower).
- Materials: Abyss Pearl (any deep catch, more from Mythic/Exotic) and Kraken Ink (Mythic/Exotic in the Depths, guaranteed from a Colossal there). Shown as badges on the catch card.
- Catch card: badges now wrap instead of running off the card; weights over 100 kg get thousands separators.

## Results
- Unit tests: 129/129 (`npm test`), 9 new v4b rule tests in `tests/v4b-rules.test.mjs`.
- Production build passes; no console errors in the browser.
- Browser: Abyss and Depths scene, shake minigame, catch card with drops, Map (locked/unlocked cards), Rods tab (craft cards, crafting spends pearls and equips the rod), Quests with Captain Brine.
- Sizes: desktop 1280x720, tablet 1024x768, phone landscape 812x375.

## Bugs found and fixed
- A fish id clashed with the old Lanternfish (renamed Deep Lantern Fish).
- The scene override for deep water was applied in the wrong place and the Abyss drew a night shore: moved into the per-frame update and added a seabed and submarine.
- Catch-card badges overflowed with many notes: now wrap.

## Known limits
- The Map thumbnail for the deep places reuses the generic sky preview.
- On a phone in landscape the catch card scrolls inside itself, and the short level-up toast can briefly cover its text.
