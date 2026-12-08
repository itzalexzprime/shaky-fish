# Stage 3a test report: global rare fish, world counter, announcements

Result: **all passed.** 99 unit tests (`npm test`), 29 server tests (`npm run test:server -- 3a`) against the real Worker and Durable Objects running locally in `wrangler dev`, and a hands-on run with two browser windows as two players plus a third player sending real API calls.

## What was tested

| Area | What was tested | Result |
|---|---|---|
| Global fish | Exactly 3 species (Orca, Megalodon, Narwhal), 50 of each. They never appear in normal fishing in any place, season, weather or zone | Pass |
| Spots and schedule | Each species sits at a different far spot; every player gets the same answer; they all move together every 30 minutes on a seeded schedule (40 steps checked, no two ever share a spot). Moving the server clock forward changed the spots as expected | Pass |
| Server decides | The client only asks "I cast at this spot". The server checks the spot, rolls the hook chance itself and returns a one-time token. A hook alone never lowers the count | Pass |
| Validation of a catch | Rejected: too early (429, token kept), replayed token, someone else's token, unknown and malformed tokens, expired hook (4 minutes), a second cast too soon (3 s rule), and a fourth fish of one kind per player (limit 3) | Pass |
| Simultaneous catches | Two players landing the last Orca in the same instant (real parallel requests): exactly one got it, the other got "gone", the count stopped at 0 and never went negative | Pass |
| Count and "what happens at 0" | Count only goes down on a confirmed catch. Default is "gone until a manual restock": nothing came back even after 48 hours of server time. Manual restock needs the admin token (403 without it or with a wrong one) and only revives species that are gone. A second server with `ZERO_BEHAVIOR=restock` brought the species back by itself | Pass |
| Announcements | Server writes the text: "Announcer caught an Orca! 49 orcas left.", the last-one message, and restock messages. Names come from the server's player list, never from the request (a request that said `name: Admin` was announced as the real name) | Pass |
| Agonoic reports | A valid report is announced ("Lucky One caught an Agonoic Cod!"). Too-rapid, more than 3 per day, unknown fish, unknown kinds and strangers are rejected | Pass |
| Feed history | Paging works, limits enforced | Pass |
| Two windows | Alice (window 1) sailed to the Orca's spot, cast, the server hooked a real Orca (flipping-controls fight), she landed it and the card said "49 left in the whole world". Bob (window 2) saw 49/50 appear. A third player (Carol, via the API) caught a Narwhal and **both** windows showed the ticker "Carol caught a Narwhal! 49 narwhals left." and both history lists matched | Pass |
| Offline | Stopping the server while the game ran: World tab says Offline with a Retry button, nothing else changed. A full normal catch, selling and menus all worked, including at the Orca's spot (no hook attempted). When the server came back the game reconnected by itself after 14 seconds and the counts were intact | Pass |
| No server set | Without a server address the game is single-player: the World tab says so, Settings has an empty field, a bad address is refused, a good one connects | Pass |
| Fake and invalid requests | No key, a made-up key, a forged token, a garbage token, a path-traversal spot, a made-up announcement and an admin call with no token were all rejected (401, 400, 409, 403). Wrong body types, bad JSON, oversized bodies (413) and unknown routes (404) rejected | Pass |
| CORS and rate limits | Only listed origins may call the API from a browser (others get 403); preflight works; 220 rapid requests from one place were slowed with `Retry-After` | Pass |
| Security | The admin token is compared in constant time (found by a security check and fixed) | Pass |

## Bugs found and fixed while testing

- **First announcement swallowed (found with two windows):** if a window loaded while the feed was empty, the very first announcement afterwards was treated as old history and never shown on the ticker. Fixed.
- **Playtest blocked by weather:** the playtest link equipped the Rowboat, which cannot leave shore in a storm. It now equips the storm-safe Stormrunner.
- Test-runner hang caused by a leftover server from an earlier run sharing the port. The runner now uses timeouts and logs each server to `server/.wrangler/`.
- Not game bugs: a hidden test browser pane pauses the game loop until stepped, and a test script that froze `Math.random` made Phaser reuse a texture key.

## Known limits (also in the README)

- The server cannot see the minigame, so a determined cheater can fake the claim. It checks timing, rate limits, one live hook per player, a cap of 3 per species per player and that the fish really is at that spot's current schedule. It cannot prove the player was actually playing.
- Agonoic reports cannot be proven (the odds are 1 in 10,000,000). The server only checks the fish exists and caps reports per player per day.
- Rate limits inside the Worker are best effort (each Cloudflare location has its own memory). The Durable Object checks are the real ones.
- Free-plan frugality: no storage write for casts that do not hook, public state cached at the edge for 3 seconds, the client polls every 10 seconds only while the tab is visible and backs off up to 5 minutes after failures.
