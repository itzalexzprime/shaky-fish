# v4.1 part 3: Itz's Abuse (local admin panel)

A local website only you use. `npm run admin` opens http://127.0.0.1:5199 and controls the live Worker. The folder `admin/` is in `.gitignore`,
is not part of the Vite build and is never published to GitHub Pages.

## Security
- Admin routes (`/api/admin/*`) need the `ADMIN_KEY` secret (`npx wrangler secret put ADMIN_KEY`, 16+ characters). It is compared in constant time
  (both sides are hashed first, so length leaks nothing). It is never in code, config, URLs or storage; the panel keeps it in page memory only.
- Five wrong keys lock an address out for 15 minutes (the right key is refused during the lockout too), every failure also draws on a shared allowance,
  and the lockout is written to the audit log.
- Every admin action is saved to an audit log on the server (when, who, what, details) and the panel shows it.
- The panel's own server listens on 127.0.0.1 only, checks the Host and Origin headers (DNS-rebinding defence), sends a strict CSP, shares only
  `src/data/*.js` and `shared/*.js` of the game read-only, and only forwards `/api/admin/*` and `/api/health` to the Worker.
- Admin gifts are marked legit in the save (`save.legit`) and gifted D and XP are counted in the fair-play ledger, so Part 2's checks never flag them.

## How the game gets it
The Worker holds the state (active events, world override, spawn override, gifts, announcements) in the existing World object. `/api/state` carries
`admin: { rev, giftRev, events, world }`; the game already polls it (now every 30 s, and never while the tab is hidden). With no overrides the normal
clock-based conditions run. Gifts arrive through a heartbeat (`POST /api/ping`, about every 2 minutes, and straight away when the gift revision
changes), are claimed once each, and go through the single `applyGift` function in `src/systems/actions.js`. The popup says "A gift from Itz!".

## The 15,000 D thank-you
Only for players who were **not online at any point during a show** you run from the panel (an event, or a gift to everyone online). They collect it the next
time they play. Anyone who checks in while the show is on (from the first event until the last one ends, at least 5 minutes) saw it and never gets it.
It is paid once per show (a new one only 12 hours later), only from panel actions (never for a natural meteor shower or Blood Moon), and only to players
registered before the show started, so new accounts cannot farm it. Numbers: `consolationAmount` and `consolationCooldownHours` in `shared/config.js`.

## What the panel does
Dashboard, Events, World, Global fish, Gifts, Announcements, Players, Sunday show, Audit log (see `admin/README.md`).
The 15 events live in one data file shared by the game, the Worker and the panel: `shared/events.js` (durations, icons, effects).
Itz's Chaos re-rolls luck, lure, control and haste every 60 seconds but never the mutation slots, so no catch can exceed what its rod allows.
There is no Random Rod or Friendship Rod in this game, so Chaos has its own ranges (in `shared/events.js`).

## Tests, all against the real Worker code under `wrangler dev` (all pass)
- `tools/test/server-admin.test.mjs` (13): wrong, missing and short keys refused; all 15 events start and stop and show in the game state; bad requests
  refused; season, day or night and weather (Rainbow in any season) set and cleared; Orca, Megalodon and Narwhal spawn; counters reset; the Sea Titan starts
  once; announcements; gifts of every kind to one player, all online players and everyone; impossible gifts refused; flag and unflag; the audit log; the lockout.
- `tools/test/events.test.mjs` (21): every event's effect in the game's own code (luck, lure, XP, selling, reel bar and speed, mutation chances measured over
  tens of thousands of rolls, relics with Event relics excluded, tier odds, night, Cosmic 25%, free elevator, Secret odds, Chaos), events ending on time,
  stacking, the server clock offset, and gifts passing the fair-play checks.
- `tools/test/e2e-admin.test.mjs` (5): the game's real network and gift code against the Worker: events, the weather override, an announcement banner and
  four gifts arrive and are applied once; the save stays clean; a modified save sends nothing and gets nothing.
- The panel itself was driven in a browser: a wrong key shows an error, the right key opens the dashboard, an event started from the Events page shows on the
  dashboard with a live countdown, the Ultra OP button arms on the first click and disarms after 4 seconds, and a 3-step Sunday show (announcement, event, gift)
  ran in order and showed up in the server's audit log.

## What was not done here
The Worker was tested locally (`wrangler dev`), not deployed: that needs your Cloudflare login. Deploy it, set `ADMIN_KEY` with `wrangler secret put`, then `npm run admin`.
