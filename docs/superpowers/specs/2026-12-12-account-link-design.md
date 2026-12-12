# One account on several devices, connected by a one-minute link

**Why:** play the same account on a phone and a PC.

**Approaches**
- Move the game to the other device: built first, rejected. The player wants an account, not a reset.
- Copy it once: the two devices would drift apart.
- Shared save on the server (chosen): the link connects a device, then each keeps the save in step.

**Behaviour**
- Profile, "Connect a device": a link that works once, for 60 s; a new one appears while the screen is open, up to 5.
- The other device opens or pastes it, confirms, and gets the account key and the game. Its old game is set aside.
- The first device keeps everything.
- A connected device uploads when something changed (every 45 s and when left), and checks for newer progress when it
  starts, comes back into view, or is touched after a pause. Offline play works; it catches up later.
- The server takes an upload only if it was made from the newest revision. If both devices played without seeing each
  other, the player picks which game to keep; the games are never merged, so nothing can be sold twice.
- Only accounts that made a link store anything on the server.
