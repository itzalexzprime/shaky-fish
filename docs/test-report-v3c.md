# Test report: v3 stage 3c (weekly tournament, profiles, friends)

Stage 3c is **done**: every check below passed. Run on 2026-12-08 against the real Worker (`wrangler dev`, SQLite-backed Durable Objects) and two browser windows playing as Alice and Bob.

## What was built

- **Weekly tournament.** Resets every Monday 00:00 UTC. A player's score is the sell value of their single best catch that week; the game sends it automatically and remembers it if the server is out of reach. Leaderboard, "your place", last week's podium and a prize list in World, then Tournament.
- **Prizes.** The top three get a rod skin (Champion, Runner-up, Bronze), a title (Weekly Champion, Weekly Silver, Weekly Bronze), D and Golden Bait. Everyone else who entered gets 5,000 D and 2 Shiny Lures. Prizes are claimed once, by their owner, from the Tournament view; a dot appears on the World button while one is waiting.
- **Public profiles.** Name, level, titles, rarest catch and trophy shelf, shared automatically (at most once every 30 s, only when something changed). The server re-checks every claim and works out the prices itself. The secret key is never part of a profile.
- **Friends.** Your friend code with a copy button; add a friend by pasting their code (any case, with or without dashes or spaces, or the bare player ID); "Visit shelf" opens their profile in a window; remove with one click. Saving a friend stores only their name and ID in your own save. There is no trading.
- **Server additions.** `GET /api/tournament`, `POST /api/tournament/submit`, `GET /api/tournament/me`, `POST /api/tournament/claim`, `POST /api/profile`, `GET /api/profile?code=`.

## Automated checks

| Suite | Result |
|---|---|
| Unit tests (`npm test`) | 106 / 106 pass |
| Server integration, stage 3a | 29 / 29 pass |
| Server integration, stage 3b | 19 / 19 pass |
| Server integration, stage 3c | 16 / 16 pass |

Stage 3c server tests cover:

- **Scoring:** best single catch only, never lowered by a worse catch; ranking by score, and the player who set a tied score first ranks higher; the leaderboard shows which catch it was; the server ignores a price sent by the client.
- **Fake or impossible requests:** 14 bad claims rejected (unknown fish, weight out of range, negative or non-numeric weight, made-up and duplicate mutations, a mutation the fish cannot have, an invalid size, missing fields, wrong types), no player key, an unregistered key, entries too close together, broken JSON, an oversized body.
- **The reset:** the old week stays open until 5 seconds before Monday 00:00 UTC; five seconds after it the board is empty, the new week starts at zero, and last week's top three stay on show; every entrant has a result and a player who never entered has none.
- **Prizes:** ranks 1 to 3 get the right title, skin, D and bait; ranks 4 and 5 get the small reward and no skin or title; each prize pays once; an outsider, the current week, and bad week numbers are refused; several skipped weeks close correctly.
- **Profiles:** a validated profile can be looked up by code in any format; unknown or malformed codes are refused; impossible profiles (level 9999, unknown titles, a title the player does not have, a fish that cannot exist, a six-item shelf, wrong types) are rejected and nothing is stored; sharing needs a registered player; rapid updates are slowed down.

## Two-window browser test (Alice and Bob)

| Check | What happened | Result |
|---|---|---|
| Both players catch a fish | Each catch was sent in automatically; both windows then showed the same leaderboard, Alice first with 25 D (Catfish) and Bob second with 20 D (Cod), each row showing its fish | Pass |
| Friend code | Alice pasted Bob's code in lower case with spaces; Bob was added by name and saved in Alice's save; a nonsense code showed "That does not look like a friend code." | Pass |
| Visit shelf | Alice opened Bob's profile: name, title, level, titles, rarest catch and a Golden Cod on his shelf, with the server's own price (160 D) | Pass |
| Profile updates | Bob changed his shelf and title; after the 30 s sync limit the server had the new profile | Pass |
| Weekly reset | The server clock was moved past Monday 00:00 UTC: the board emptied, last week's podium appeared, and both players saw a prize waiting (dot on the World button) | Pass |
| Prizes | Alice (1st) claimed +250,000 D, 3 Golden Bait, the Weekly Champion title and the Champion rod skin. Bob (2nd) claimed +150,000 D, 2 Golden Bait, Weekly Silver and the Runner-up skin. The claim card disappeared and the week is recorded in each save | Pass |
| Game fully offline | Covered in the 3b run: with an unreachable server the World tab says offline, fishing and catching work, no errors | Pass |

## Bugs found and fixed during this stage

1. **A price is not a weight.** The first tests assumed a heavier fish scores more. Prices depend on the fish and its mutations and size, not its weight. The tests were wrong, the game was right; they now use mutation and species differences.
2. **"Your place" was stale** until the next 30 s poll after entering. The game now refreshes it as soon as an entry is accepted.
3. **A catch is remembered if the server is out of reach**: the week's best is saved with a "sent" flag and re-sent on the next successful poll.
4. **Combined test run was flaky** because the shared per-address limiter was still drained from earlier files. The test reset now clears it.

## Known limits

- A catch cannot be proven. The server confirms it is possible (a real fish, a weight in range, valid mutations) and works out its price, but a determined player could still submit a rare, legal catch they never made. See the cheating note in the README.
- Time near the Monday boundary uses the server's clock for the week; the game uses its own clock only to remember the best catch locally, so a catch made in the last second of a week is scored in the week the server receives it.
- Friends are one-way (you save their code; they do not get notified).
