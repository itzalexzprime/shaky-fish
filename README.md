# Shaky Fish

A 2D browser fishing game: cast, wait for a bite, shake the fish loose, then reel it in. Original art and names, built with Phaser 3, JavaScript and Vite. The game is a static site and saves to your browser, so it runs fine on GitHub Pages. The online world (stage 3) is optional and needs the small server in [`server/`](server/README.md).

## Run it

```powershell
npm install
npm run dev        # play at the address it prints
npm run build      # static site in dist/
npm test           # unit tests
npm run test:server # starts real local Workers and runs the server tests
```

Handy links while testing: `?debug=1` (debug panel), `?playtest=1` (every rod and boat, lots of D), `?profile=NAME` (a separate save, so two windows can be two players), `?server=http://127.0.0.1:8787` (use a server for this visit).

## What is in it

- Three lakes with seasons, day and night, and weather. 75 fish, 12 rods, boats, quests, achievements, a trophy shelf, a collection book, junk and treasure, sound and music made in code.
- **The online world** (stage 3, all optional): three global fish with a shared population of 50 each, a shared wake meter that wakes the Sea Titan for a fight everyone can join, a weekly tournament, public profiles with a friend list and "visit shelf". There is no trading of any kind.
- If the server is missing or unreachable the game says "offline" in the World tab and everything else works exactly the same.

## Saves and identity

Your save lives in your browser (localStorage) and is never sent anywhere. There are no accounts or passwords. The first time you go online the game makes a random secret key and stores it in your browser; the server only ever sees a one-way ID made from it (your friend code) plus the display name you choose. Clear your browser data and you start fresh, so keep the same browser to keep your identity.

## About cheating

This is a browser game, so a determined player can change what their own browser sends. Nothing here can be made cheat-proof. The server does what it can: it rolls the global-fish hooks itself, decides how much damage a Titan strike does, enforces a minimum time for each catch and strike, rate-limits every player, and checks that anything a client claims (a fish, its weight, its mutations, its price) is actually possible. That stops casual cheating and keeps shared counters honest, but it cannot stop someone who copies a perfectly valid request at the fastest allowed pace. Treat the leaderboards as friendly, not as a competition with real stakes.

## Tests and reports

`docs/test-report-v2a.md`, `v2b`, `v3a`, `v3b` and `v3c` record what was tested and what was fixed in each stage. `docs/fish-list.md` lists every fish.

## Layout

- `src/`: the game (scenes, systems, data files for fish, rods, balance, ...).
- `shared/`: rules used by both the game and the server (config defaults, world spots, name rules, validation, boss and tournament rules).
- `server/`: the Cloudflare Worker and Durable Objects.
- `tests/`: unit tests and the server integration tests.
