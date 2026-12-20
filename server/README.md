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
free plan that file is wiped when the server restarts, so set up the free
database below to keep friend lists.

It also keeps **accounts** (`server/accounts.js`): players sign up with a
username and password and log in on any device, and their progress (credits,
aircraft, skins, upgrades, level, challenges, settings and friend code) is
saved on the server and loaded wherever they log in. Passwords are never
stored, only a salted scrypt hash; logins use random tokens, stored hashed.
Accounts are saved to `accounts.json` next to `DATA_FILE` (or the file in
`$ACCOUNTS_FILE`) every 15 seconds. **On Render's free plan that file is
wiped when the server restarts or redeploys**, so set up the free database
below.

## Keep accounts and friends with a free database (about 3 minutes)

When the `DATABASE_URL` setting is there, the server saves accounts, friends
and the leaderboard in PostgreSQL instead of files, so nothing is lost when
Render restarts it. [Neon](https://neon.tech) has a free plan that needs no
card and doesn't expire:

1. Sign up at <https://neon.tech> and create a project (any name and region;
   picking the region closest to your Render service is best).
2. On the project dashboard, click **Connect** and copy the connection string.
   It looks like `postgresql://user:password@ep-....neon.tech/neondb?sslmode=require`.
3. In Render, open the `bitplanes-relay` service, go to **Environment**, add a
   variable named `DATABASE_URL` and paste the connection string as its
   value, then **Save changes**. Render redeploys by itself.
4. In the service's **Logs**, look for `Saving to the database`. That means
   it worked. The server makes its own table (`bitplanes_kv`) the first time.

Keep the connection string secret: it is the database password. Don't put it
in the repo. If the database can't be reached when the server starts, the
server tries 5 times and then saves to files.

Any PostgreSQL works the same way (Supabase, Render Postgres, your own).

## Admin commands (setlevel)

`setlevel` in the console (press <kbd>`</kbd>) needs an admin code that only
the server knows:

1. In Render, open the `bitplanes-relay` service, go to **Environment** and add
   a variable named `ADMIN_CODE` with a long secret of your choice (at least 6
   characters), then **Save changes**.
2. In BitPlanes, open the console and type `admin <your code>` once on each
   device. Then `setlevel 50` sets your level.

Without `ADMIN_CODE` nobody can use `setlevel`. Don't put the code in the repo.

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
