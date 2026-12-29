# Shaky Fish

A pixel-art fishing game for the browser: cast, wait for a bite, shake the fish loose, then reel it in. Made for phones held sideways and for computers, in English and Russian. Original art and names, built with Phaser 3, TypeScript and Vite.

The game is a static site and saves to your browser. The online world is a small Cloudflare Worker in `server/`; without it everything except the shared parts still works.

## What is in it

- 194 fish and 53 rods, each drawn on its own, in 14 places with seasons, day and night, and weather. Boats, quests, enchants, rod mastery, junk, treasure and legends to find.
- Surprises after a catch (a seagull that steals your fish, double or nothing, feeding frenzies) and a chest every ten levels.
- Six characters, profiles with a banner, frames and a trophy shelf, and a Christmas and a New Year event.
- **The online world:** three global fish with a shared population of 50 each, the Sea Titan that everyone can fight together, a weekly tournament, friends and trades.

## Friends and trades

One link does it all: whoever opens your friend link and taps Add is your friend, and a new player counts as your invite. You can also find someone by name and send a request.

Friends can trade up to five fish a side. The fish on offer are held by the server until the trade ends, come back after a day without an answer, and the cheaper side has to be worth at least a small share of the other.

## Photo banners

A photo is turned into 320x78 pixel art on your own device, and only the color of each pixel is sent. An automatic check and then the owner look at it before anybody else can see it, and every photo has a Report button.

## Saves and identity

Your save lives in your browser. There are no accounts or passwords: the game makes a random secret key and keeps it in your browser, and other players only ever see the name you pick. If you connect a second device, the save is also stored on the server so that both stay in step. Do not share the connect link: whoever opens it gets into your account.

## About cheating

This is a browser game, so a determined player can change what their own browser sends, and fish live in each player's save. The server checks what it can: it rolls the global fish itself, works out every price in a trade or a tournament entry, limits how fast things can happen, and refuses fish that cannot exist.

## Layout

- `src/`: the game. `scenes` (the lake and the minigames), `systems` (rules and the save), `ui` (menus), `online`, `data` (fish, rods, balance), `lang` (Russian).
- `shared/`: rules and types used by both the game and the server.
- `server/`: the Cloudflare Worker and its Durable Objects.
- `art/`: the pixel art as code, and `build.sh` which turns it into the sheets in `src/art/px`.
- `tools/`: tests, the pace simulator and the check that no text is missing in Russian.
- `docs/`: designs, test reports and the fish list.

Music by HoliznaCC0 (public domain), see `src/audio/CREDITS.md`.
