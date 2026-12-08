# Test report: v3 stage 3b (wake meter and the Sea Titan)

Stage 3b is **done**: every check below passed. Run on 2026-12-08 against the real Worker (`wrangler dev`, SQLite-backed Durable Objects) and two browser windows playing as two different players.

## What was built

- **Wake meter.** Every catch by every player adds one point. The client counts catches locally and sends them in a batch about every 20 seconds, so the server sees roughly one request per player per 20 s.
- **The Sea Titan.** When the meter fills, a global event starts. Everyone can join a long reel fight (the Titan changes its attack after each strike: lightning, flipped controls, frozen bar). Each landed strike is 100 damage; the server sets the damage, not the browser.
- **Credit rule.** The Titan's last blow names the player with the most total damage among everyone whose strikes landed within 1.5 s of it (before or after). An exact tie in total damage names both. Everyone who joined is rewarded either way.
- **Rewards.** Money (50,000 D plus 10 D per damage), Titan Scales (2, +3 for top damage, +5 for the final catch) and the titles Titan Fighter, Titan Breaker and Titan Slayer. If nobody finishes it in 45 minutes the Titan sinks back and everyone who joined gets a smaller reward. Rewards are claimed once, only by their owner.
- **Reserved for later:** crafting the Titan's Spine (`src/data/crafting.js` lists the recipe as "coming soon"; nothing is built yet).

## Automated checks

| Suite | Result |
|---|---|
| Unit tests (`npm test`) | 106 / 106 pass |
| Server integration, stage 3a | 29 / 29 pass |
| Server integration, stage 3b | 19 / 19 pass |

Stage 3b server tests cover: a shared meter across players, impossible catch batches rejected, the Titan waking and announcing itself, strikes refused while it sleeps, server-set damage, strikes that come too fast refused, bad counts refused, separate fights per cycle, the final-catch rules (more damage wins, strikes just before the last blow count, strikes well before do not, strikes after the window refused, exact tie names both), the killing blow being saved, rewards listed for everyone who joined, one claim only, outsiders refused, and the Titan sinking back when time runs out.

## Two-window browser test (Alice and Bob)

| Check | What happened | Result |
|---|---|---|
| Alice reports 3 catches, Bob (other window) sees the meter at 3, adds 3 more | Meter reached 6 / 6 for both | Pass |
| The Titan wakes | Both windows show the ticker "The Sea Titan has awoken! Join the fight." and a dot on the World button | Pass |
| Both join and strike | Health went 600, 500, 400, 300, 200 as the two players alternated; each window showed the other's damage on the board | Pass |
| Final strikes at the same moment with exactly equal damage (300 each) | Server feed: "The Sea Titan was defeated! Final catch by Alice and Bob." Both windows showed the same banner | Pass |
| Rewards | Bob claimed: +53,000 D, 10 Titan Scales, three titles, claim recorded in the save; the reward card disappeared | Pass |
| Game fully offline (server address that does not answer) | Fishing and catching work, no errors, World tab says offline, catches wait in the queue, Titan view is not offered | Pass |
| Fake requests | Strikes with bad counts, too-fast strikes, strikes while asleep, claims for other players or other cycles: all refused (covered by the server tests) | Pass |

## Bugs found and fixed during this stage

1. **Exact tie only named one player.** The tie test exposed that strikes just before the last blow were not counted as "at the same time". The server now remembers recent strikes and counts anyone within the 1.5 s window.
2. **Killing blow was not saved** (found by the browser test): after moving the boss state write into the transaction, the lethal strike returned early and skipped the save, leaving the Titan at 100 health with 600 damage dealt. Fixed, and a regression test checks health equals max minus total damage.
3. **Server forgot a player after a reset**: calls like the wake report got "not registered" and were silently dropped. Every signed call now registers again with the same name and retries once.
4. **Titan scene layout** overlapped the help text with the track. Moved the track and wrapped the text.
5. Test-only: the shared per-address limiter made the combined server run flaky; the test reset now clears it.

## Known limits

- A browser game cannot be made cheat-proof. The server limits strikes to one per 6 seconds per player, sets the damage itself and refuses claims it does not recognise, but a determined player can still send real-looking strikes at the maximum allowed pace.
- If a network drop happens exactly after the server marks a reward claimed and before the browser receives it, that reward is lost (the server will not pay it twice). This is rare and was chosen over the risk of paying twice.
