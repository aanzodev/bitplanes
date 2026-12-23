# BitPlanes

Plane dogfights in your browser, in 2D and 3D. Free, with no download and no sign-up.

![BitPlanes](docs/screenshots/start.png)

## What you can do

- **Combat Mode (2D):** fast dogfights against bots, with flares, missiles and parachutes.
- **3D Flight Mode:** jets and props over 15 maps, team matches, Survival waves, Ring Race, Free Flight and photo mode.
- **Online:** private rooms with a 5-letter code, and the 3D online sky.
- **Locker and hangar:** park your plane in a 3D hangar and see its real paint, including chrome, animated and galaxy finishes.
- **Battle Pass:** 100 tiers and a new season every 4 weeks. Season rewards are never sold, and they can't be earned once the season ends.
- **Level crests:** a new crest every 20 levels up to 100 (with a galaxy banner on the global leaderboard), then a new galaxy crest every 100 levels up to the max, level 500. After that, prestige every 25,000 XP.
- **Friends:** friend codes, invite links, and seeing what your friends are flying.

## Play with friends

Press **📣 Invite** in the lobby. The link it gives you adds you as a friend for whoever opens it.

## Running it locally

```
python3 -m http.server 8000
```

Then open http://localhost:8000. The online server is in `server/` and runs on Render (see `render.yaml`).

## Tests

```
npm test
```
