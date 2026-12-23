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
Players can change their password (it needs the current one, and logs out
every other device) or log out their other devices from the Account panel.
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

## Events (tournaments)

Admins host tournaments from the **Events** tab in the top row. It shows the host
form only on a device that has the admin code (type `admin <code>` in the console
first). The server checks the code against `ADMIN_CODE` again for every event it
creates.

- The admin sets the name, the prize (credits and/or a plane), the minimum and
  maximum number of players (2 to 16), the kills needed to win, the time limit and
  the map. The server gives a 6-letter **join code**; players can only join with it.
- Players wait in the Events tab. **Leaving the website takes them out of the event**:
  the server drops them as soon as their connection closes. Leaving the match does too.
- The admin presses **Start** once enough players are in. Everyone flies into a
  private 3D sky. A kill counts only when the plane that went down reports who shot
  it, so a player can't add kills for themselves.
- The first pilot to reach the kill target wins. If time runs out, the pilot with the
  most kills wins, and on a tie the one who got there first. If everyone else leaves,
  the last pilot wins. The prize goes to the winner the moment they win.
- **Formats**, picked by the admin:
  - *Free-for-all*: everyone against everyone (the rules above).
  - *Random teams*: two teams, shuffled when the event starts.
  - *Teams*: a player presses **Make a team** and gets a **team code**. Teammates
    join with that code, which puts them in the event and on that team in one go.
    Pilots without a team fill up the smaller team at the start. Up to half the
    maximum players per team; both teams need at least one pilot.
  - Team events: the first team to the kill target wins (team kills don't count, and
    teammates can't hit each other). The prize goes to every pilot on the winning team.
  - *Bracket*: 1v1 knockout duels, paired at random. The kills and time limit are per
    duel; a draw at the end goes to sudden death (the next kill wins, up to 2 more
    minutes, then a coin toss). An odd pilot out gets a bye. Leaving a duel hands it
    to the other pilot. The next round starts by itself a few seconds after the last
    duel ends; the last pilot left wins.
- **Watching live**: the Events tab lists every event being flown under **Live now**,
  and anyone can watch it without a code and without taking a player's place (up to
  200 at a time). Spectators follow a pilot (← → to switch) or fly a free camera (F,
  WASD, drag to look). Everyone in the event sees how many are watching, at the top
  right. Spectators only receive; the server ignores anything they send to the sky.
- **Deleting**: the admin can delete an event at any time, even mid-match. It stops
  for everyone at once, there's no winner and nobody gets the prize. ("End it now"
  instead ends it early and gives the prize to whoever is ahead.)
- Events live in the server's memory, so a restart or redeploy ends any running event.

## Better ping around the world

Ping is mostly distance. Everyone connects to one server, and Render's free web
services run in Oregon (US West) unless you pick another region. So players in
Europe or Asia get about 150 to 300 ms. To fix that, run more copies of the same
server in other regions:

1. `render.yaml` already lists two extra servers: `bitplanes-relay-eu` (Frankfurt)
   and `bitplanes-relay-asia` (Singapore). In Render, open **Blueprints**, pick the
   `bitplanes` Blueprint and click **Manual sync** (or **Sync**). Render creates
   both services. They need no settings: no `DATABASE_URL` or `ADMIN_CODE`, since they
   only carry online skies. Wait until both say **Live**, then copy each address from
   the top of its page. If a name was taken, Render adds letters to it, so use the
   address it shows.
2. In `js/online/config.js`, `window.BitRegions` lists the regions and subregions
   players see in **Settings → Online**:
   - North America: Texas, Virginia, Iowa, Mexico, Northern California, Ohio, Oregon
   - Europe: France, United Kingdom, Germany
   - Oceania: Sydney
   - Brazil: São Paulo
   - Asia: Tokyo, Singapore
   - Middle East: Israel, Bahrain, Mumbai

   Give a subregion a `url` once a server runs there. The Frankfurt server goes on
   Germany and the Singapore one on Singapore, for example:

   ```js
   {id: "germany", name: "Germany", lat: 50.1, lon: 8.7, url: "wss://bitplanes-relay-eu.onrender.com"},
   ```

   Render only has Oregon, Ohio, Virginia, Frankfurt and Singapore. Other subregions
   need a host with servers there, or they share the closest server that exists.

3. Commit. Players are placed in an area automatically from their time zone, and
   Automatic joins the server with the lowest ping. In **Settings → Online** they can
   pick a region and a subregion instead. A subregion with no server of its own uses
   the closest one, and Settings says which. Accounts, friends and events stay on the
   main server.

Players only meet others on the same server, so add a region once enough people play
from there. Free Render services sleep after 15 minutes without visitors and take
about a minute to wake up. A paid instance stays awake, which also removes that
first-join wait.

The connection itself is also tuned for speed:
- planes send their position 20 times a second (it was 12);
- messages aren't compressed, and the server sends them straight away instead of
  batching them;
- other planes are drawn ahead by half your measured ping, so they appear where they
  are now, not where they were;
- online skies show your ping in the bottom right corner (green under 100 ms, yellow
  under 180 ms, red above that).

## Run it on your own computer

```sh
cd server
npm install
npm start            # listens on port 8787 (or $PORT)
```

Then open the activity with `?server=ws://localhost:8787`.
