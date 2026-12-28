# New Year Update, Part 1: design

Date: 2026-12-28. Branch: `new-year-update-part-1`. Target: publish December 29, 2026. Part 2 is January 10, 2027 and is not covered here.

Items marked **(call)** were chosen by the builder, not by the owner.

## Why

The owner's friends stopped playing, and the owner did too. The reason given: "grinding for a rod, has many D but no levels fast". The simulator agrees: level 50 takes 17 minutes, 50 to 100 takes about 1.5 hours, and 100 to 300 about 8 hours.

**Goal:** friends open the game over New Year, find something that feels new, and come back the next day because something happens every few minutes.

**Anti-goals:** a prettier version of the same grind; recolored sprites; template-looking UI; losing or flagging anyone's save.

## Approaches considered

| Question | Options | Picked |
|---|---|---|
| Leveling | A: only faster XP. B: faster XP plus surprises, early rods and chests. C: remove levels | **B** (owner). A is the same grind, C breaks places, quests and saves |
| Art | Hand-placed image files. Pixel art as code (pxl) built into sprite sheets. Vector shapes at runtime (today) | **pxl sheets** (call). Reviewable, one shared palette, no recolor shortcuts |
| Screens | Move everything into the canvas. Keep HTML menus and restyle them | **Keep HTML menus** (call). Text input, scrolling and Russian text work on phones |
| New Year gift | Reuse admin gifts. New once-per-player claim like the Advent doors | **New claim** (call). An old cached game would consume an admin gift it cannot read |
| Trades | Both online at once. Offers with fish held aside until accepted | **Offers** (call). Friends are rarely online at the same second |

## Dates (all Moscow time, last day included)

| What | From | Until |
|---|---|---|
| Wish | Dec 29 00:00 | end of Jan 1 (`2027-01-01T21:00Z`) |
| x5 luck, x2 white bar | Dec 29 00:00 | end of Jan 3 (`2027-01-03T21:00Z`) |
| New Year gift | Dec 29 00:00 | end of Jan 3 |
| Christmas event | running | Dec 31 21:00 (`2026-12-31T18:00Z`) |
| Snow on buttons | release | end of Jan 14 (`2027-01-14T21:00Z`) |

All dates live in one shared file. The server's clock decides, not the player's. The admin panel gets a "Set exact end" action for Christmas that sets an absolute end time, whatever "+1 day" presses came before. It also works on a run that has already ended and keeps the same run, so opened Advent doors and claims survive **(call)**.

## 1. The wish

- One wish per player, ever. The server records it.
- Eligible: every rod with a D price, Santa's three rods, and the Candy Cane Rod (it has no price today, so 150,000 D) **(call)**.
- Not eligible: Friendship Rod, admin rods, Firework 2026 Rod, and NULL, crafted and quest rods.
- The player pays the full D price. Level and other requirements are ignored, for buying and for using it.
- The player picks two different enchants from the full list, free. They are permanent and sit beside the rod's normal enchant slot. An enchant already on the rod is kept, and Owl's Land keeps working on the normal slot, so no paid enchant is ever lost **(call)**.
- A rod the player already owns can be wished for at no D cost, to get the two enchants. This includes the Rusty Stick **(call)**.
- Animation, pixel art, skippable after the first second: night, the Christmas tree, Santa walks in, lays a present under the tree and leaves. The present opens, the rod rises, and a note reads: `To "Mira" - Rusty Stick`. Without a name it reads `To You - Rusty Stick`.

## 2. Boosts

- Luck number x5, applied last. Rusty Stick goes from 0 to 2 luck, so it becomes 10.
- White bar x2, never more than 60% of the track, in every rod and mode.
- A line on the main screen shows both and when they end.

## 3. The New Year gift

- Everyone who opens the game online before the end of Jan 3 gets, once: 300,000 D, the Firework 2026 Rod and the title "2026".
- Tap to claim. No display name needed. Asking again returns the same answer, never a second gift.

### Firework 2026 Rod

| | Mode 1: Calm | Mode 2: Show |
|---|---|---|
| Luck | 250 | 800 |
| Mutation slots | 3 | 5 |
| Lure | 60 **(call)** | 42 (30% less) |
| White bar | bigger for the first 2 s | half size for the first 5 s |
| Reel | normal | fireworks |

- The mode switch sits next to the Equip button.
- **Show reel:** the normal reel with the white bar. A red dashed line appears across the track about 0.8 s before a firework flies along it. If the firework touches the white bar, progress becomes 15%; if it is already at or below 15%, nothing changes. A hit never raises progress. Start with one line at a time and grow to three. There must always be a reachable gap **(call)**.

## 4. Admin rods

Only the owner can have them, and only through the admin panel. The owner picks their own player once in the panel; the server then refuses admin rods for anyone else **(call on how)**. Their catches give normal XP and D.

- **Itz's Rod:** 845,749,874,985,749 luck.
- **Ban Hammer:** huge bar, instant bites.
- **Glitch Crown:** a random mutation on every catch.

Catches made with them are tagged. Tagged fish cannot be traded and do not enter the tournament or leaderboards. They never count as cheating.

## 5. Leveling

- Target times for a normal player: level 100 in 30 minutes, 300 in 2.5 hours, 1000 in about 10 hours. Levels 1 to 50 stay as fast as now. Fitted and checked with the simulator for a player without the Firework Rod, x5 luck or Christmas XP. A second run with the Firework Rod must not be more than twice as fast **(call)**.
- **Prices:** rod prices are fitted again to the new pace, so that money does not become the new wall: about 10 to 30 minutes of normal income per rod at the level where it opens. No price goes up **(call)**.
- **Early rods:** any rod sold for D can be bought and used from half its level, rounded up.
- **Surprises**, on average every 5th catch, never twice in a row, never on a global fish. The catch counts first (book, quests, Advent, streak, Titan counter, normal XP); a surprise only risks the fish in the bag and adds bonuses **(call)**:
  - *Double or nothing:* pick one of two buoys. Win doubles the fish's D and XP; lose and the fish swims off. "Keep it" is always offered.
  - *Feeding frenzy:* the next three casts bite at once and skip the shake.
  - *Seagull thief:* a gull takes the fish; tap it three times before it leaves. The fish comes back with a bonus. If the player misses, it is gone.
  - Exotic, Secret, NULL and tagged fish are never put at risk **(call)**.
- **Level chests** every 10 levels: D, bait, a relic, or rarely an enchant. Players above level 10 get only future chests, not a backlog **(call)**.
- **Sea Titan:** wakes after 777 shared catches (was 3,000). The live counter is already past 777 (836 on December 28), so it restarts from 0 at release; otherwise the Titan would wake on the first catch after the server deploy, with nobody there **(call)**. Its health scales with how many players were active in the last 10 minutes, from 6,000 to 60,000 **(call)**.
- **Global fish:** hook chance 20% (was 12%), and the limit of 3 per player resets every Saturday with the sea **(call)**.

## 6. Trades

- Only between players who are on each other's friend lists, up to 5 fish per side. One player offers and asks, the other accepts, changes it or declines.
- Offered fish leave the bag and are held until the trade ends. Declined, cancelled or 24-hour-old offers return them **(call)**.
- The cheaper side must be worth at least 10% of the other side if the player giving it is level 50 or lower, or 3% above that. The server computes prices and uses the level it last saw.
- NULL and global fish can be traded. NULL fish stay NULL fish; if the biome closes while they are held, they turn into N$ when they reach a bag **(call)**.
- Traded fish do not count as caught, for the book, quests or leaderboards **(call)**.
- Known limit: fish live in each player's browser. The server rejects impossible fish and unfair trades, but someone who copies their save can duplicate a fish.

## 7. Friends

- One link does everything. Opening it shows the friend's name and an Add button; one tap makes both players friends. For a brand-new player it also counts as the invite.
- Nickname search stays and sends a friend request that the other player accepts **(call)**. Typed friend codes go away.
- Existing one-way friends are kept. They become two-way when the other side adds back **(call)**.

## 8. Names

- A new player picks a username before the first cast. A returning player without one is asked on the first open after this update.
- Russian letters are allowed. The name filter covers Russian swear words and Russian lookalikes of reserved names.
- If the server cannot be reached the player can still play, and the name is registered later **(call)**. Nobody is locked out by a bad connection.

## 9. Characters

- New default character **Nico**, and five free variants in the Friends button's Characters tab: **Frosty, Cap, Merle, Tank, Ghost**. Approved look: `docs/superpowers/specs/2026-12-28-mockups/`.
- Each has idle, cast, wait, reel, catch and lost-it animations. The rod in hand is the real equipped rod.
- Friends see the chosen character on the profile.

## 10. Profiles

Layout as in TikTok's 2026 profile header: a wide banner across the top with the avatar overlapping its lower edge.

- **Custom banner:** pick one of 12 pixel scenes and place up to three of your own caught fish on it, or use your own photo.
- **Photo banners** (owner's request, with protection against NSFW pictures). The steps are the builder's **(call)**:
  1. The player crops the photo to the banner shape. The game turns it into 320x78 pixel art in the game's palette, on the player's device. It matches the look and removes fine detail, location data and file tricks.
  2. Only the pixels are sent, as palette numbers of a fixed length. The server never stores or opens an image file.
  3. An automatic NSFW check runs on the server. A failed check is refused and nothing is kept. If the check cannot run, the picture waits for the owner; it is never let through.
  4. Every picture that passes waits in a "Banners" page of the admin panel. Until the owner approves it, only the uploader sees it; everyone else sees their last approved banner.
  5. Every profile with a photo has a Report button. A reported photo is hidden at once and goes back to the owner.
  6. Limits: a username is needed, 3 uploads a day, one waiting picture per player. Two refusals by the owner turn photo banners off for that player. Flagged players cannot upload.
- **Frames:** 10 drawn pixel frames, earned by playing. Old frames keep working.
- **Titles:** every title is rewritten to be specific and funny, such as "Slept Through Midnight". Earned titles carry over under their new names.
- Shown: name, title, level, fish found, friends, favourite rod, trophy shelf.

## 11. The new look

- The approved mockups are in `docs/superpowers/specs/2026-12-28-mockups/`.
- One palette, one pixel size: scenes are drawn at 320x180 and enlarged by whole numbers. Monocraft everywhere.
- Main screen: Bag, Map, Cast (centre), Friends, Events. Settings is a gear with its name under it, top right. Snow sits on the five buttons.

| Button | Tabs |
|---|---|
| Bag | Bag, Rods (with bait and enchants), Book |
| Map | Map, Quests, World (Population, Sea map, Feed, Sea Titan), Row out |
| Friends | Friends, Trades, Invites, Leaderboards, Characters |
| Events, only during events | Advent calendar, Wish |

- The profile opens by tapping the level plate **(call)**. Place buttons such as Santa's Shop float above the button row where the place has them.
- Every one of the 194 fish is drawn on its own, and so is every rod. A check fails the build if a sprite is missing or two fish share the same outline.
- Also redrawn: 14 places with their seasons and weather, baits, relics, junk, boats, fishermen, Santa, the Trader, the Sea Titan.
- Phones, upright and sideways: the five buttons fit a 375-wide screen, nothing overlaps the notch, text is at least 12 px, and buttons are at least 44 px.
- Reduced motion and Battery Saver are respected.

### Music and sound (added by the owner on December 28)

- The music made of beeps goes. Real recorded tracks take its place: calm by day, softer at night, a winter one while Christmas runs, a tense one for the Sea Titan.
- Only music whose license allows free use in a public game, kept with its author, link and license in `src/audio/CREDITS.md`.
- Tracks load after the game has started, one at a time, and fade into each other. The music switch and volume in Settings keep working, and Battery Saver still pauses sound in the background.

## 12. Russian

- Everything the player reads, about 1,700 texts, including fish names and descriptions. Written by hand as jokes that work in Russian, not word for word.
- Russian plurals are correct (1 рыба, 2 рыбы, 5 рыб).
- Settings has a Language row at the top with two buttons: a pixel flag and the language's own name, "English" (UK flag **(call)**) and "Русский" (Russian flag). The chosen one is highlighted, and the game switches at once without a reload. The same two buttons are on the username screen.
- Until the player chooses, the language follows the browser. The choice is remembered on that device.
- Text the owner types in the panel is shown as typed.

## 13. Bugs

1. Text boxes lose their text because the menu rebuilds on every save and server message. The rebuild waits while a text box is in use, and drafts survive it.
2. The Space key does not work in text boxes.
3. Two open tabs erase each other's progress.
4. The limit of 3 per global fish never resets.
5. False "You played on both devices" when the NULL closes.
6. A background save during sailing cancels the cast.
7. Outside weather changes prices in the NULL.
8. A lost connection breaks a streak after a good reel.
9. Frozen Spikes refuses the rowboat for a storm nobody sees.
10. Bonus fish in late areas are always Cod.

Each fix starts with a test that fails.

## 14. Code

- All of `src/`, `shared/`, `server/src/` and the tests move to TypeScript, strict, after the features are green and in its own commits.
- The admin panel reads some game files directly, so its small server strips the types when it serves them **(call)**.
- Dead code is removed. The README loses "Run it" and "Handy links", and its "no trading" line is corrected. Reports and tests stay.

## Save and server safety

- The save version goes up once. Old saves keep everything; the old save is backed up first, as today.
- Rods from the wish, gift and panel are recorded as given, so the save check accepts them.
- The server is deployed before the game. An unknown rod reads as cheating to an old server.
- The Firework Rod is declared with 5 slots and limited to 3 when mode 1 rolls, so honest catches are never flagged.
- Changes the server makes to a save must not count as "played on this device".

## Build order

1. Bugs, dates, save version. 2. Gift, wish, boosts, Firework Rod, admin rods. 3. Art pipeline, main screen, menus. 4. Leveling and surprises. 5. Names, friend link, characters, profiles. 6. All fish, rods and places. 7. Trades. 8. Russian. 9. TypeScript and cleanup. 10. Full test on desktop and phone sizes.

Everything above is Part 1. Only tested work is published. If something is not ready at release time on December 29, the owner decides whether to publish without it or wait.

## Done when

- All old and new tests pass, including the server ones, and the build succeeds.
- A real old save upgrades with nothing lost.
- A new player, a returning player without a name, and a linked second device were each played through in a browser, in English and Russian.
- The simulator meets the level targets.
- The owner has seen the game and said to publish.
