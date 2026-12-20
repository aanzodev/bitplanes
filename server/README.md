# Online relay server

School and office Wi-Fi usually block the direct player-to-player connections
online play uses by default. This small server fixes that: everyone connects to
it over a normal secure WebSocket on port 443 (like any website), and it passes
messages between the host and the guests. The host's browser still runs the
activity, so the server does very little work.

## Deploy it for free on Render (about 5 minutes)

1. Go to <https://render.com> and sign up with your GitHub account.
2. Click **New** → **Blueprint**, pick the `bitplanes` repository and click
   **Apply**. Render reads `render.yaml` and creates a free web service called
   `bitplanes-relay`.
3. Wait until it says **Live**, then copy its address at the top of the page,
   for example `https://bitplanes-relay.onrender.com`. Opening it in a browser
   shows "Bit Planes relay server is running."
4. In the repository, edit `js/online/config.js` and put the address in with
   `wss://` instead of `https://`:

   ```js
   window.BitOnlineServer = "wss://bitplanes-relay.onrender.com";
   ```

5. Commit. Everyone who loads the activity now goes through the server.

It also runs **Multiplayer** matchmaking and the server list (public matches,
up to 10 real players each).

And it keeps **friends** (friend codes, requests, who is online and in which
room, invites) and the **global leaderboard**. That data is saved to
`server/data.json` (or the file in `$DATA_FILE`) every 30 seconds. On Render's
free plan that file is wiped when the server restarts; browsers send their
stats again every time they connect, so the leaderboard fills back up as
players come back, and friend codes never change (they're made from each
browser's secret id). To keep friend lists across restarts, add a Render disk
(paid) and set `DATA_FILE` to a path on it.

It also keeps **accounts** (`server/accounts.js`): players sign up with a
username and password and log in on any device, and their progress (credits,
aircraft, skins, upgrades, level, challenges, settings and friend code) is
saved on the server and loaded wherever they log in. Passwords are never
stored, only a salted scrypt hash; logins use random tokens, stored hashed.
Accounts are saved to `accounts.json` next to `DATA_FILE` (or the file in
`$ACCOUNTS_FILE`) every 15 seconds. **On Render's free plan that file is
wiped when the server restarts or redeploys, so accounts and their saves are
lost then.** To keep them, add a Render disk (paid) and point `DATA_FILE` (or
`ACCOUNTS_FILE`) at it, or move the storage to a database.

Players connect directly when their network allows it and only use the
server when it doesn't, so the server is only busy for players who need it.

When you change `server/`, Render redeploys it by itself after the change is
merged into `main` (a few minutes). Browsers work with both the old and the new
server in the meantime.

The free plan goes to sleep after about 15 minutes without players. The first
room after that takes up to a minute while it wakes up (the page says so).

To try a server without changing `config.js`, add `?server=wss://...` to the
page address. `?server=off` goes back to direct connections.

## Run it on your own computer

```sh
cd server
npm install
npm start            # listens on port 8787 (or $PORT)
```

Then open the activity with `?server=ws://localhost:8787`.
