# v4.2: invites and the Friendship Rod

Everything that matters is decided by the Worker. The game only shows what the server recorded and asks for things; it cannot make an invite count,
raise a level that the server will believe, or send a gift the rules do not allow.

## Invites
- Every player has a link: the page address with `?ref=<their id>` (World > Invite, or "Share your catch" on a catch, which copies a brag with the link).
  Opening it remembers the code until the new player picks a name; the game then registers with it and tidies the address.
- The server records **one inviter per player**, only when the registration creates a brand-new player. Rejected: yourself, an unknown or flagged inviter,
  an inviter on the **same address** as the new player (alt accounts; `rejectSameIpInvites`), more than `invitesPerPlayerPerDay` (10) new players per inviter per day,
  and more than `invitesPerIpPerDay` (3) invited players per address per day. Addresses are only ever stored as a salted hash.
- An invite **counts** when the invited player reaches level `inviteMinLevel` (25) AND has `inviteMinPlayMinutes` (60) of real playtime. Playtime is counted by the
  server from the game's heartbeat (a hidden tab or a closed game earns nothing; one heartbeat is worth at most 2.5 minutes). The reported level must also be believable
  for the time the server has seen (`shared/friends.js`), so "level 1000 after an hour" does not count.
- Numbers: `shared/config.js` (all can be overridden on the server). The curve for believable levels: `shared/friends.js`.

## The Friendship Rod
Luck 140%, Lure 50, Control 5, Haste 10%, 2 mutation slots, 2,000 D (`src/data/rods.js`).
- **Invited player:** invited by someone and level 25, then buy it.
- **Inviter:** level 40 and the invite quest done (at least 1 counted invite), then buy it. The quest is "Bring a friend" from Old Barnaby; it is not needed for the Friend of the Lake achievement.
- Both paths cost 2,000 D. The shop shows exactly what is missing.
- **Power of Friendship:** about 15% of catches (`friendGiftChance`) send a COPY to the linked friend; the player keeps theirs. The friend is chosen in the rod card from
  the friends whose invite has counted (the inviter, or any of your counted invitees). Excluded: Exotic, Secret and global fish.
- Limits, enforced by the server: 20 gifts per friend per UTC day in total (Mythic included), 1 Mythic gift per player per UTC day, and no faster than one every 6 s.
  The sender's level must fit their side (25 if invited, 40 if they invited), and only a catch made with the Friendship Rod can be shared.
- Delivery: through the gift system. The friend sees "A gift from <name>!" at their next check-in and offline friends claim it later (30 days). The gift is marked legit
  so it passes the fair-play checks. Impossible claims count as strikes like any other fake.

## Tests (all pass)
- `tools/test/friends-server.test.mjs` (11, real Worker code): invited-by recording, self/unknown/second-inviter, same-address alts and the per-address and per-inviter daily limits,
  counting at level 25 + an hour (and not with half an hour, level 24, or a fake level 1000), only counted friends can be chosen, a copy reaches the friend as "from <name>",
  nothing Exotic/Secret/global/made-up/other-rod gets through, level gates for both sides, strikes for fakes, 20 per friend per day, 1 Mythic per day and the daily reset, privacy.
- `tools/test/friends-client.test.mjs` (7): the rod's stats and price, both unlock paths including the boundaries (24/25, 39/40, 1,999/2,000 D), buying costs exactly 2,000 D,
  the quest, the fair-play check, invite-link capture.
- `tools/test/friends-e2e.test.mjs` (4): two accounts with the game's real client code: invite link, registration, the invite counting after the hour, buying the rod, choosing
  the friend, a copy arriving.
- Earlier suites still pass (86 tests in total). The Worker suites share one server and reset it, so run them one file at a time.

## Phone playtest (emulated, not a real phone)
Done in the browser pane with a phone landscape viewport (812 x 375, touch). It found and fixed four things:
1. **Daily reward button too far** (your report): modals were sized with `vh`, which on phone browsers is taller than what you can see (the address bar is showing), so the card
   overflowed and the button ended up off the bottom. Modals are now sized from the visible page, scroll if they still do not fit, and the card is tighter on short screens.
   Measured with a shorter visible page: the old layout put the card top at -6 and -23 px (cut off), the new one keeps the whole card inside.
2. The reward screen after claiming showed the word **"nullnull"** (a bug from before v4.2).
3. The catch popup's fish picture **overlapped the fish name** on short screens (from the fix above): fixed.
4. "Share your catch" reported "Could not copy" in the embedded browser: it now tries the clipboard, then the phone-friendly fallback, and otherwise shows the text to copy by hand.
Also checked on the phone: the Rods menu with the Friendship Rod card, World with the new name prompt ("Most online features don't work without it."), the Invite screen, the catch popup.
Not possible here: touching a physical phone, real-time minigames (the pane is throttled when it is not in front), and real battery life.

## Not done
Nothing is deployed or pushed. The Worker has new tables and routes (created on first use, no migration needed), so deploy it first, then publish the game.
