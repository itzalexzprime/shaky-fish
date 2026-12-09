# Shaky Fish world server

One Cloudflare Worker in front of three SQLite-backed Durable Objects. It runs on Cloudflare's free plan.

| Object | Holds |
|---|---|
| `WorldDO` | global fish counters and hooks, the announcement feed, the wake meter, the Sea Titan fight |
| `TournamentDO` | the weekly scores and results |
| `PlayersDO` | display names and public profiles |

## Deploy in five steps

You need a free Cloudflare account and Node 20 or newer.

1. Install: `cd server && npm install`
2. Log in once: `npx wrangler login`
3. Open `wrangler.jsonc` and set `ALLOWED_ORIGINS` to your GitHub Pages address, with no trailing slash, for example `"https://yourname.github.io"`. Several origins can be separated with commas. This is the CORS allow-list: browsers on any other site are refused.
4. Optional, for the local admin panel (`npm run admin` in the game folder): `npx wrangler secret put ADMIN_KEY` and type your password (8 characters or more; longer is safer) when asked. The secret is never stored in this repository. Without it every admin route answers 403.
5. Deploy: `npm run deploy`. Wrangler prints the Worker address, something like `https://shaky-fish-world.YOUR-SUBDOMAIN.workers.dev`.

Check it: open `https://shaky-fish-world.YOUR-SUBDOMAIN.workers.dev/api/health`. It should answer `{"ok":true,...}`.

## Point the game at the server

Pick one:

- **For everyone (recommended).** Build the site with the address baked in, then publish `dist/` to GitHub Pages:
  ```powershell
  $env:VITE_SERVER_URL = "https://shaky-fish-world.YOUR-SUBDOMAIN.workers.dev"
  npm run build
  ```
- **Per player.** In the game open Settings, then World server, paste the address and press Save. It is remembered in that browser.
- **While developing.** `npm run dev` also accepts `?server=https://...` in the page address. Production builds ignore page-address switches.

With no address set, or when the server cannot be reached, the game runs offline and says so in the World tab.

## Settings

Everything in `shared/config.js` can be overridden in `wrangler.jsonc` under `vars`, using the key written in UPPER_SNAKE_CASE. For example `"HOOK_CHANCE": "0.2"` or `"WAKE_CAPACITY": "5000"`.

- `ZERO_BEHAVIOR`: what happens when a global species reaches 0. `gone` (default) keeps it gone until you restock it by hand; `restock` brings some back after `RESTOCK_AFTER_HOURS` (`RESTOCK_AMOUNT` of them).
- Admin routes (`/api/admin/*`) need the `ADMIN_KEY` in an `x-admin-key` header. Five wrong keys lock an address out for 15 minutes, and every admin action is written to an audit log. The panel in `admin/` (not part of the build, not in git) is the way to use them.
- Tournament rewards, Titan health and damage, the wake meter size and every rate limit are in the same file.

## Local development

```powershell
cd server
npx wrangler dev --port 8787
```
Then open the game with `?server=http://127.0.0.1:8787`. Local addresses are allowed automatically only when `ALLOW_LOCAL_ORIGINS` is `true`; add `--var ALLOW_LOCAL_ORIGINS:true` for local work. **Never set `ALLOW_TEST_HOOKS` or `ALLOW_LOCAL_ORIGINS` on the deployed Worker.** `ALLOW_TEST_HOOKS` opens routes that change the server clock and wipe data; it exists only for the automated tests (`npm run test:server` from the project root).

## Free plan and limits

The server is built to use few requests: public state is cached at the edge for a few seconds, the game polls about every 10 seconds (and not at all while the tab is hidden), and catches are reported to the wake meter in batches about every 20 seconds. If you ever pass the free daily limits, Cloudflare refuses requests and the Worker answers `unavailable`; the game treats that as "offline", backs off and carries on. Players just lose the online features until the limit resets. See Cloudflare's current pricing and limits pages for exact numbers.

## Security notes

- No accounts. A player's secret key never leaves their browser; the server stores only the one-way public ID and the display name.
- Every route validates its input, limits body size, and rate-limits per address and per player.
- Display names are 3 to 16 characters, unique, and checked against a profanity list.
- See the cheating note in the root README: a browser game cannot be made cheat-proof.
