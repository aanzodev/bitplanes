import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import {spawn, execSync} from "node:child_process";
import {createRequire} from "node:module";
import {fileURLToPath} from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);

function loadPlaywright() {
    try {
        return require("playwright");
    } catch (e) {
        return require(path.join(execSync("npm root -g").toString().trim(), "playwright"));
    }
}
const {chromium} = loadPlaywright();


const TYPES = {".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml",
    ".png": "image/png", ".wasm": "application/wasm", ".json": "application/json", ".mp3": "audio/mpeg", ".ico": "image/x-icon"};

function staticServer() {
    return new Promise(resolve => {
        const srv = http.createServer((req, res) => {
            const url = decodeURIComponent(req.url.split("?")[0]);
            let file = path.join(ROOT, url === "/" ? "index.html" : url);
            if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
                res.writeHead(404);
                return res.end();
            }
            res.writeHead(200, {"Content-Type": TYPES[path.extname(file)] || "application/octet-stream"});
            fs.createReadStream(file).pipe(res);
        });
        srv.listen(0, "127.0.0.1", () => resolve(srv));
    });
}

async function relayServer() {
    if (!fs.existsSync(path.join(ROOT, "server/node_modules/ws"))) return null;
    const port = 20000 + Math.floor(Math.random() * 20000);
    const data = path.join(os.tmpdir(), `bitplanes-test-${process.pid}.json`);
    const proc = spawn(process.execPath, ["index.js"], {cwd: path.join(ROOT, "server"), env: {...process.env, PORT: String(port), DATA_FILE: data, ACCOUNTS_FILE: data.replace(/\.json$/, "-accounts.json"), ADMIN_CODE: "test-admin-code"}, stdio: "ignore"});
    for (let i = 0; i < 50; i++) {
        await new Promise(r => setTimeout(r, 100));
        const ok = await new Promise(r => http.get(`http://127.0.0.1:${port}/`, res => r(res.statusCode === 200)).on("error", () => r(false)));
        if (ok) return {proc, url: `ws://127.0.0.1:${port}`};
    }
    proc.kill();
    return null;
}


const GL = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"];
let browser, base, relay;
const results = [];

async function page(opts = {}) {
    const ctx = await browser.newContext({viewport: opts.viewport || {width: 1100, height: 700}});
    await ctx.addInitScript(init => {
        localStorage.setItem("daily", JSON.stringify({last: new Date().toLocaleDateString("en-CA"), streak: 1}));
        for (const [k, v] of Object.entries(init)) localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v));
    }, opts.storage || {});
    if (opts.now) await ctx.addInitScript(t => {
        const Real = Date, off = t - Real.now();
        class Shifted extends Real {
            constructor(...a) {
                if (a.length) super(...a);
                else super(Real.now() + off);
            }
            static now() {
                return Real.now() + off;
            }
        }
        window.Date = Shifted;
    }, new Date(opts.now).getTime());
    const p = await ctx.newPage();
    p.errors = [];
    p.on("pageerror", e => p.errors.push(e.message));
    await p.goto(base + (opts.query || "?server=off"));
    await p.waitForFunction(() => window.BitMarket && window.BitEngine && window.BitSettings);
    await p.waitForTimeout(300);
    return p;
}

function check(cond, what) {
    if (!cond) throw new Error(what);
}

async function test(group, name, fn) {
    if (only.length && !only.includes(group)) return;
    const t0 = Date.now();
    const pages = [];
    const open = async opts => {
        const p = await page(opts);
        pages.push(p);
        return p;
    };
    try {
        await fn(open);
        const errs = pages.flatMap(p => p.errors);
        check(!errs.length, "page errors: " + errs.join(" | "));
        results.push({group, name, ok: true, ms: Date.now() - t0});
        console.log(`  ✓ ${group}: ${name} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    } catch (e) {
        results.push({group, name, ok: false, error: e.message});
        console.log(`  ✗ ${group}: ${name}\n      ${e.message.split("\n")[0]}${process.env.STACK ? "\n" + e.message : ""}`);
    } finally {
        for (const p of pages) await p.context().close().catch(() => {});
    }
}

const only = process.argv.slice(2);


async function run() {
    const word = "ga" + "me";
    await test("source", `the word "${word}" appears nowhere`, async () => {
        const out = execSync(`grep -rIli "${word}" --exclude-dir=.git --exclude-dir=node_modules --exclude=three.min.js . || true`, {cwd: ROOT}).toString().trim();
        check(!out, "found in: " + out);
    });

    await test("lobby", "every panel opens and closes", async open => {
        const p = await open();
        for (const sel of [".nav-tab.open-locker", ".nav-tab.open-battlepass", ".lk-buy .open-market", ".lk-buy .open-customization", ".open-challenges",
            ".lobby-corner .open-statistics", ".lobby-corner .open-leaderboard", ".lobby-corner .open-settings", ".lobby-corner .open-friends-list", ".open-controls", ".bottom-shop"]) {
            if (sel.startsWith(".lk-buy")) await p.click(".nav-tab.open-locker");
            await p.click(sel);
            await p.waitForTimeout(150);
            const shown = await p.evaluate(() => [...document.querySelectorAll(".panel-backdrop, .shop, .itemshop")].some(e => !e.hidden));
            check(shown, sel + " didn't open a panel");
            await p.keyboard.press("Escape");
            await p.waitForTimeout(100);
            await p.evaluate(() => document.querySelectorAll(".panel-backdrop, .shop, .itemshop").forEach(e => (e.hidden = true)));
        }
    });

    await test("lobby", "the mode picker shows every mode and Accept picks one", async open => {
        const p = await open();
        const total = await p.evaluate(() => document.querySelectorAll('input[name="mode"]').length);
        const seen = new Set();
        for (const id of ["flightmode", "flightrace", "flightsurvival", "flightfree", "combat", "multiplayer", "flightonline"]) {
            await p.click(".mode-switch");
            const cards = await p.evaluate(() => [...document.querySelectorAll(".mp-card")].map(c => c.dataset.id));
            check(cards.length === 7, "cards: " + cards);
            await p.click(`.mp-card[data-id="${id}"]`);
            await p.click(".mp-accept");
            const r = await p.evaluate(() => ({mode: document.querySelector('input[name="mode"]:checked').value, closed: document.querySelector(".mode-picker").hidden}));
            check(r.mode === id && r.closed, JSON.stringify(r));
            seen.add(r.mode);
        }
        await p.click(".mode-switch");
        await p.click(".mp-back");
        check(await p.evaluate(() => document.querySelector(".mode-picker").hidden), "Back closes the picker");
        check(total === 7 && seen.size === total, "modes seen: " + [...seen]);
    });

    async function oneLine(blockFlightMode) {
        const ctx = await browser.newContext({viewport: {width: 1100, height: 700}});
        await ctx.addInitScript(() => localStorage.setItem("daily", JSON.stringify({last: new Date().toLocaleDateString("en-CA"), streak: 1})));
        await ctx.route(/one-line-test\.html/, r => r.fulfill({contentType: "text/html",
            body: `<!doctype html><html><head><meta charset="utf-8"></head><body><script src="${base}js/loader.js"></script></body></html>`}));
        if (blockFlightMode) await ctx.route(/js\/flightmode\/session\.js/, r => r.abort());
        const p = await ctx.newPage();
        p.errors = [];
        p.on("pageerror", e => p.errors.push(e.message));
        await p.goto(base + "one-line-test.html?server=off");
        await p.waitForFunction(() => (window.BitMarket && document.querySelector(".play-btn") && !document.documentElement.classList.contains("bit-loading")) ||
            document.body.textContent.includes("could not load"), null, {timeout: 60000});
        await p.waitForTimeout(500);
        return p;
    }

    await test("one-line", "the one-line loader builds the whole page", async () => {
        const p = await oneLine(false);
        try {
            const r = await p.evaluate(() => ({failed: document.body.textContent.includes("could not load"), shop: !!window.BitMarket,
                flightMode: !!(window.BitFlightMode && window.BitFlightMode.open), modes: document.querySelectorAll('input[name="mode"]').length}));
            check(!r.failed && r.shop && r.flightMode && r.modes === 7 && !p.errors.length, JSON.stringify(r) + p.errors);
        } finally {
            await p.context().close();
        }
    });

    await test("one-line", "the loading screen shows real progress", async () => {
        const ctx = await browser.newContext({viewport: {width: 1100, height: 700}});
        try {
            await ctx.route(/one-line-test\.html/, r => r.fulfill({contentType: "text/html",
                body: `<!doctype html><html><head><meta charset="utf-8"></head><body><script src="${base}js/loader.js"></script></body></html>`}));
            await ctx.route(/\/js\/(?!loader).*\.js/, async r => { await new Promise(t => setTimeout(t, 40)); await r.continue(); });
            const p = await ctx.newPage();
            await p.goto(base + "one-line-test.html?server=off");
            const seen = [];
            for (let i = 0; i < 400 && await p.$(".bit-load"); i++) {
                seen.push(await p.evaluate(() => {
                    const el = document.querySelector(".bit-load");
                    return el ? [parseInt(el.querySelector(".bit-load-pct").textContent), el.querySelector(".bit-load-step").textContent] : null;
                }));
                await p.waitForTimeout(25);
            }
            const pcts = seen.filter(Boolean).map(x => x[0]);
            const steps = new Set(seen.filter(Boolean).map(x => x[1]));
            const rising = pcts.every((v, i) => !i || v >= pcts[i - 1]);
            const ended = await p.evaluate(() => !document.querySelector(".bit-load") && !document.documentElement.classList.contains("bit-loading"));
            check(rising && new Set(pcts).size >= 5 && [...steps].some(x => /file \d+ of \d+/.test(x)) && ended,
                JSON.stringify({pcts: [...new Set(pcts)], steps: [...steps].slice(0, 4), ended}));
        } finally {
            await ctx.close();
        }
    });

    await test("one-line", "a blocked 3D Flight Mode file doesn't stop BitPlanes", async () => {
        const p = await oneLine(true);
        try {
            const r = await p.evaluate(() => ({failed: document.body.textContent.includes("could not load"), shop: !!window.BitMarket,
                modes: [...document.querySelectorAll('input[name="mode"]')].map(x => x.value), note: document.querySelector(".online-status").textContent}));
            check(!r.failed && r.shop && !r.modes.includes("flightmode") && !r.modes.includes("flightrace") && !r.modes.includes("flightonline") && /3D Flight Mode/.test(r.note), JSON.stringify(r));
            await p.click(".play-btn");
            await p.waitForTimeout(800);
            check(await p.evaluate(() => document.querySelector(".ui").style.display === "block"), "BitPlanes didn't start");
        } finally {
            await p.context().close();
        }
    });

    await test("source", "every file index.html loads exists", async () => {
        const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
        const missing = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)].map(m => m[1]).filter(f => !/^https?:/.test(f) && !fs.existsSync(path.join(ROOT, f)));
        check(!missing.length, "missing: " + missing.join(", "));
    });

    await test("2d", "admin aimbot leads the shot onto the enemy plane ahead", async open => {
        const p = await open();
        await p.click(".play-btn");
        await p.waitForFunction(() => BitEngine.player.hasPlane() && BitEngine.world.participants.some(x => x !== BitEngine.player && x.hasPlane()), null, {timeout: 15000});
        const r = await p.evaluate(() => {
            const W = BitEngine.world, me = BitEngine.player.hasPlane(), fire = BitEngine.require(14).d, Bullet = BitEngine.require(15).a;
            const foe = W.participants.find(x => x !== BitEngine.player && x.hasPlane()).hasPlane();
            W.frozen = false;
            // Me flying right; the enemy 300 px ahead, 60 px above, crossing downwards.
            me.position = {x: 1000, y: 300};
            me.velocity = {x: 30, y: 0};
            me.forward = {x: 1, y: 0};
            me.ammo = 50;
            foe.team = null;
            foe.position = {x: 1300, y: 240};
            foe.velocity = {x: -10, y: 25};
            const shot = aim => {
                window.BitAimbot = aim;
                const before = new Set([...W].filter(o => o instanceof Bullet));
                fire(W, me, true);
                const b = [...W].find(o => o instanceof Bullet && !before.has(o));
                W.delete(b);
                // Fly the bullet and the enemy forward (the engine moves 4 units of velocity per second-step).
                let bp = {x: b.position.x, y: b.position.y}, bv = {x: b.velocity.x, y: b.velocity.y}, fp = {x: foe.position.x, y: foe.position.y}, miss = 1e9;
                for (let i = 0; i < 400; i++) {
                    const dt = 0.005;
                    bv.y += 9.81 * dt;
                    bp = {x: bp.x + bv.x * dt, y: bp.y + bv.y * dt};
                    fp = {x: fp.x + foe.velocity.x * dt, y: fp.y + foe.velocity.y * dt};
                    miss = Math.min(miss, Math.hypot(bp.x - fp.x, bp.y - fp.y));
                }
                return Math.round(miss * 10) / 10;
            };
            const out = {plain: shot(false), aimed: shot(true)};
            // Nothing to aim at behind you: the gun fires straight.
            foe.position = {x: 700, y: 300};
            window.BitAimbot = true;
            const before = new Set([...W].filter(o => o instanceof Bullet));
            fire(W, me, true);
            const b = [...W].find(o => o instanceof Bullet && !before.has(o));
            out.straight = Math.abs(b.velocity.y - me.velocity.y) < 0.01;
            window.BitAimbot = false;
            return out;
        });
        check(r.aimed < 4 && r.plain > 25 && r.straight, JSON.stringify(r));
        if (process.env.SHOW) console.log("      " + JSON.stringify(r));
        check(!p.errors.length, p.errors.join(" | "));
    });

    await test("2d", "take off, shoot, eject in your pilot skin", async open => {
        const p = await open({storage: {skins: {owned: ["rookie", "neon"], selected: "neon"}}});
        await p.click(".play-btn");
        await p.waitForTimeout(800);
        await p.keyboard.down("ArrowUp");
        await p.waitForTimeout(1200);
        const before = await p.evaluate(() => BitEngine.require(7).c.bullets);
        await p.keyboard.down("Space");
        await p.waitForTimeout(700);
        await p.keyboard.up("Space");
        const after = await p.evaluate(() => BitEngine.require(7).c.bullets);
        check(after > before, "no bullets fired");
        await p.keyboard.press("KeyC");
        await p.waitForTimeout(300);
        const skin = await p.evaluate(() => {
            const pl = BitEngine.player.hasPilot();
            return pl && pl.sprite && pl.sprite.pilotKey;
        });
        check(skin === "neon", "ejected pilot skin: " + skin);
    });

    await test("2d", "a remapped key fires the gun", async open => {
        const p = await open({storage: {settings: {keys2d: {fire: ["Space", "KeyF"]}}}});
        await p.click(".play-btn");
        await p.waitForTimeout(800);
        await p.keyboard.down("ArrowUp");
        await p.waitForTimeout(1000);
        const before = await p.evaluate(() => BitEngine.require(7).c.bullets);
        await p.keyboard.down("KeyF");
        await p.waitForTimeout(600);
        await p.keyboard.up("KeyF");
        check((await p.evaluate(() => BitEngine.require(7).c.bullets)) > before, "F didn't fire");
    });

    await test("2d", "chrome and animated paints keep moving in flight (not frozen)", async open => {
        for (const [color, plane] of [["#ff3d01", "f16"], ["#1e2228", "spitfire"]]) {
            const p = await open({storage: {shop: {coins: 0, owned: ["classic", plane], selected: plane, upgrades: {}, paint: {}, pattern: {}, paintsOwned: [color]}}});
            await p.evaluate(c => BitMarket.setPaint(c), color);
            await p.click(".play-btn");
            await p.waitForTimeout(1500);
            const shots = [];
            for (let i = 0; i < 4; i++) {
                shots.push(await p.evaluate(() => {
                    const sp = BitEngine.player.hasPlane().sprite;
                    return {animated: !!sp.animated, frames: sp.frames ? sp.frames.length : 0, img: sp.canvas.toDataURL()};
                }));
                await p.waitForTimeout(330);
            }
            const distinct = new Set(shots.map(x => x.img)).size;
            check(shots[0].animated && shots[0].frames >= 12 && distinct >= 2, color + ": " + JSON.stringify({animated: shots[0].animated, frames: shots[0].frames, distinct}));
        }
    });

    await test("2d", "getting shot down shows who did it, with their level crest", async open => {
        const p = await open();
        await p.click(".play-btn");
        await p.waitForTimeout(1500);
        const r = await p.evaluate(() => {
            const W = BitEngine.world, me = BitEngine.player;
            const foe = W.participants.find(x => x !== me);
            BitBadge.killCard(foe);
            const c = document.querySelector(".kill-card");
            return {shown: c.classList.contains("show"), crest: !!c.querySelector(".lvb svg"), name: c.querySelector("b").textContent === foe.name,
                label: c.querySelector(".lvb-label").textContent, lv: BitBadge.levelOf(foe), mine: BitBadge.levelOf(me) === BitProgress.levelInfo().level};
        });
        check(r.shown && r.crest && r.name && r.label.startsWith("Level " + r.lv) && r.mine, JSON.stringify(r));
    });

    await test("2d", "galaxy paint: the stars stay put on screen while the plane moves", async open => {
        const p = await open({storage: {shop: {coins: 0, owned: ["classic", "f16"], selected: "f16", upgrades: {}, paint: {f16: "#07031a"}, pattern: {}},
            battlePass: {v: 2, season: "s1", owned: true, xp: 50000, claimed: ["paint:#07031a"]}}});
        await p.click(".play-btn");
        await p.waitForTimeout(1500);
        const r = await p.evaluate(() => {
            const sp = BitEngine.player.hasPlane().sprite, c = document.createElement("canvas");
            c.width = 300;
            c.height = 100;
            const g = c.getContext("2d");
            const at = x => (g.save(), g.translate(x, 50), g.scale(3, 3), sp.drawMiddle(g), g.restore());
            at(75);
            at(213);
            const d = g.getImageData(0, 0, 300, 100).data;
            let diff = 0, ink = 0;
            for (let y = 0; y < 100; y++) for (let x = 0; x < 140; x++) {
                const i = (y * 300 + x) * 4, j = (y * 300 + x + 138) * 4;
                if (d[i + 3]) ink++;
                diff += Math.abs(d[i] - d[j]) + Math.abs(d[i + 1] - d[j + 1]) + Math.abs(d[i + 2] - d[j + 2]);
            }
            return {galaxy: !!sp.galaxy, ink, diff};
        });
        check(r.galaxy && r.ink > 500 && r.diff > 2000, JSON.stringify(r));
    });

    await test("2d", "flares: 20 per press over about 1.2 seconds, burning about 4 seconds", async open => {
        const p = await open();
        await p.evaluate(() => (BitMarket.give("f16"), BitMarket.selectPlane("f16")));
        await p.click(".play-btn");
        await p.waitForTimeout(800);
        await p.keyboard.down("ArrowUp");
        await p.waitForTimeout(1200);
        await p.evaluate(() => {
            const pl = BitEngine.player.hasPlane();
            pl.position.y = BitEngine.world.ground - 1400;
            pl.previous.y = pl.position.y;
            pl.landed = false;
            BitEngine.require(14).f(BitEngine.world, pl);
        });
        const count = () => p.evaluate(() => [...BitEngine.world.effects].filter(x => x.sprite === BitEngine.sprites.flare).length);
        await p.waitForTimeout(1500);
        check((await count()) >= 17, "flares out after 1.5 s: " + (await count()));
        await p.waitForTimeout(2100);
        check((await count()) >= 12, "flares still burning at 3.6 s: " + (await count()));
    });

    await test("career", "XP levels you up, pays coins, unlocks achievements", async open => {
        const p = await open();
        const r = await p.evaluate(() => {
            const c0 = BitMarket.state().coins;
            BitProgress.addXp(5000);
            return {level: BitProgress.levelInfo().level, coins: BitMarket.state().coins - c0, bonus: BitProgress.upgradeBonus()};
        });
        check(r.level >= 6 && r.coins > 0, JSON.stringify(r));
    });

    await test("career", "3D Flight Mode unlocks at level 10 or with a special plane (either one)", async open => {
        const a = await open();
        check(!(await a.evaluate(() => BitFlightMode.access().ok)), "new player can play 3D Flight Mode");
        const b = await open({storage: {shop: {coins: 0, owned: ["classic", "mig21"], selected: "classic", upgrades: {}, paint: {}, pattern: {}}}});
        check(await b.evaluate(() => BitFlightMode.access().ok), "MiG-21 owner is locked out");
        const c = await open({storage: {progress: {xp: 9000, rewardedLevel: 10}}});
        const lv = await c.evaluate(() => [BitProgress.levelInfo().level, BitFlightMode.access().ok, BitMarket.state().owned.length]);
        check(lv[0] === 10 && lv[1] && lv[2] === 1, "level 10 without a special plane is locked out: " + JSON.stringify(lv));
        const d = await open({storage: {progress: {xp: 8999, rewardedLevel: 9}}});
        check(!(await d.evaluate(() => BitFlightMode.access().ok)), "level 9 without a special plane can play");
    });

    await test("sound", "every plane's guns sound different", async open => {
        const p = await open();
        const prints = await p.evaluate(async () => {
            const out = [];
            for (const id of Object.keys(BitSoundProfiles)) {
                const sr = 22050, ctx = new OfflineAudioContext(2, sr * 0.6, sr);
                const nb = ctx.createBuffer(1, sr, sr), d = nb.getChannelData(0);
                for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
                const m = ctx.createGain();
                m.connect(ctx.destination);
                Object.assign(BitSound.state, {ctx, master: m, noise: nb, muted: false});
                BitSound.volleyInto(id, m, 1, 0, 0.4);
                const buf = await ctx.startRendering(), x = buf.getChannelData(0);
                let e = 0, z = 0;
                for (let i = 1; i < x.length; i++) {
                    e += x[i] * x[i];
                    if ((x[i] > 0) !== (x[i - 1] > 0)) z++;
                }
                if (x.some(Number.isNaN)) return ["NaN in " + id];
                out.push(Math.sqrt(e / x.length).toFixed(4) + "/" + z);
            }
            return out;
        });
        p.errors = p.errors.filter(e => !/resume|suspend/i.test(e));
        check(new Set(prints).size === prints.length, "duplicates: " + prints.join(" "));
    });

    await test("sound", "every engine renders without NaN", async open => {
        const p = await open();
        const bad = await p.evaluate(async () => {
            const bad = [];
            for (const [id, prof] of Object.entries(BitSoundProfiles)) {
                const sr = 22050, ctx = new OfflineAudioContext(1, sr * 0.5, sr);
                const nb = ctx.createBuffer(1, sr, sr), d = nb.getChannelData(0);
                for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
                const eng = BitEngines.create(ctx, ctx.destination, prof, nb);
                eng.set(1, {boost: true, speed: 1});
                const x = (await ctx.startRendering()).getChannelData(0);
                if (x.some(Number.isNaN) || !x.some(v => Math.abs(v) > 0.001)) bad.push(id);
            }
            return bad;
        });
        check(!bad.length, "silent or broken: " + bad);
    });

    await test("flightmode", "erosion (WebAssembly and the JavaScript fallback)", async open => {
        const p = await open();
        const r = await p.evaluate(async () => {
            const D = BitFlightMode, w = 129, step = 100, make = () => {
                const g = new Float32Array(w * w);
                for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) g[y * w + x] = 600 * Math.sin(x / 9) * Math.cos(y / 7) + 600;
                return g;
            };
            const a = make(), b = make();
            const js = D.erode(b, w, step, {seed: 3});
            await D.loadErosion();
            const wasm = D.erode(a, w, step, {seed: 3});
            const changed = g => g.some((v, i) => Math.abs(v - make()[i]) > 1);
            return {wasm, js, changedWasm: changed(a), changedJs: changed(b), nan: a.some(Number.isNaN) || b.some(Number.isNaN)};
        });
        check(r.wasm === "wasm" && r.js === "js" && r.changedWasm && r.changedJs && !r.nan, JSON.stringify(r));
    });

    await test("flightmode", "flight model (C++ WebAssembly and the JavaScript fallback)", async open => {
        const p = await open();
        const r = await p.evaluate(async () => {
            const D = BitFlightMode;
            await D.loadFlight();
            const out = {mismatch: 0, engines: []};
            for (const id of Object.keys(D.FLIGHT_SPECS)) {
                const jet = D.FLIGHT_SPECS[id][4] === 0;
                const [top, min] = jet ? [210, 65] : [125, 45];
                const a = D.makeFlight(id, "", top, min, 1.3), b = D.makeFlight(id, "", top, min, 1.3, {js: true});
                out.engines = [a.engine, b.engine];
                for (const [v, th, bo, bu, alt, sc, g] of [[top * 0.6, 1, false, false, 300, 0, 1], [top, 0.4, false, true, 4000, 0.3, 3],
                    [min, 1, true, false, 0, -0.5, 1], [top * 1.2, 0, false, false, 6500, 0.9, 5]]) {
                    const x = a.step(v, th, bo, bu, alt, sc, g, 1 / 60), y = b.step(v, th, bo, bu, alt, sc, g, 1 / 60);
                    out.mismatch = Math.max(out.mismatch, Math.abs(x - y) / Math.max(1, Math.abs(y)));
                    out.mismatch = Math.max(out.mismatch, Math.abs(a.stall(alt, g) - b.stall(alt, g)) / b.stall(alt, g));
                }
            }
            const f = D.makeFlight("f16", "jet", 210, 65, 1.35);
            const fly = (v, secs, args) => {
                for (let t = 0; t < secs; t += 1 / 60) v = f.step(v, ...args, 1 / 60);
                return v;
            };
            out.levelTop = fly(120, 30, [1, false, false, 0, 0, 1]);
            out.boostTop = fly(210, 30, [1, true, false, 0, 0, 1]);
            out.climb = fly(200, 3, [1, false, false, 1000, 0.6, 1]);
            out.dive = fly(200, 3, [1, false, false, 1000, -0.6, 1]);
            out.turn = fly(200, 3, [1, false, false, 1000, 0, 5]);
            out.stallSea = f.stall(0, 1);
            out.stallHigh = f.stall(6000, 1);
            out.stallPull = f.stall(0, 4);
            return out;
        });
        const ok = r.engines.join() === "wasm,js" && r.mismatch < 1e-3 &&
            Math.abs(r.levelTop - 210) < 8 && Math.abs(r.boostTop - 210 * 1.35) < 12 &&
            r.climb < 200 && r.dive > 200 && r.turn < 190 &&
            Math.abs(r.stallSea - 65) < 0.5 && r.stallHigh > r.stallSea * 1.3 && r.stallPull > r.stallSea * 1.35;
        check(ok, JSON.stringify(r));
    });

    await test("flightmode", "every session: Team Flight 6 v 6, random environment and lighting", async open => {
        const p = await open();
        const r = await p.evaluate(() => {
            const D = BitFlightMode, maps = new Set(), skies = new Set();
            let repeats = 0, last = "", wrong = 0;
            for (let i = 0; i < 200; i++) {
                const s = D.pickSetup();
                if (s.mode !== "team" || s.size !== 6 || s.difficulty !== "normal" || !D.MAPS.some(m => m.id === s.map) || !D.SKIES[s.sky]) wrong++;
                if (s.map === last) repeats++;
                last = s.map;
                maps.add(s.map);
                skies.add(s.sky);
            }
            return {wrong, repeats, maps: maps.size, all: D.MAPS.length, skies: skies.size};
        });
        check(!r.wrong && !r.repeats && r.all >= 11 && r.maps === r.all && r.skies === 6, JSON.stringify(r));
    });

    await test("flightmode", "PLAY goes straight into a session (no menu)", async open => {
        const p = await open({viewport: {width: 480, height: 270}, storage: {settings: {dfQuality: "low"}}});
        await p.evaluate(() => (BitMarket.give("f16"), BitMarket.selectPlane("f16")));
        await p.evaluate(() => (document.querySelector('input[value="flightmode"]').checked = true));
        await p.click(".play-btn");
        await p.waitForTimeout(300);
        const menu = await p.evaluate(() => !!document.querySelector(".fm-overlay"));
        await p.waitForFunction(() => BitFlightMode.state() && !document.querySelector(".fm-loading"), null, {timeout: 120000});
        const r = await p.evaluate(() => {
            const g = BitFlightMode.state();
            return {menu: false, teams: g.match.teams, planes: g.planes.length, map: g.setup.map};
        });
        check(!menu && r.teams && r.planes === 12, JSON.stringify(Object.assign(r, {menu})));
    });

    await test("flightmode", "cockpits: jet, WWII and biplane build and update", async open => {
        const p = await open({viewport: {width: 480, height: 270}, storage: {settings: {dfQuality: "low"}}});
        const out = [];
        for (const id of ["f16", "spitfire", "camel"]) {
            await p.evaluate(id => (BitMarket.give(id), BitMarket.selectPlane(id)), id);
            await p.evaluate(() => BitFlightMode.start({map: "farmlands", sky: "day", mode: "team", size: 2, difficulty: "normal"}));
            await p.waitForFunction(() => BitFlightMode.state() && !document.querySelector(".fm-loading"), null, {timeout: 120000});
            out.push(await p.evaluate(() => {
                const g = BitFlightMode.state(), pl = g.player;
                pl.setCockpit(true);
                pl.input.pitch = 1;
                pl.input.roll = -1;
                for (let i = 0; i < 12; i++) pl.updateInstruments({dt: 0.05, time: i, sky: g.world.sky, lock: g.lock, planes: g.planes, timeLeft: 300});
                const cp = pl.cockpit();
                let meshes = 0;
                cp.group.traverse(o => o.isMesh && meshes++);
                const stick = cp.group.children.find(o => o.isGroup && Math.abs(o.rotation.x) > 0.05);
                return {kind: cp.kind, meshes, stickMoved: !!stick};
            }));
            await p.evaluate(() => BitFlightMode.stop());
        }
        check(out.map(o => o.kind).join() === "jet,prop,bi" && out.every(o => o.meshes > 60 && o.stickMoved) && !p.errors.length, JSON.stringify(out) + p.errors);
    });

    await test("flightmode", "ring race: no enemy planes, rings count up, finishing saves a best time", async open => {
        const p = await open({viewport: {width: 480, height: 270}, storage: {settings: {dfQuality: "low"}}});
        await p.evaluate(() => (BitMarket.give("f16"), BitMarket.selectPlane("f16")));
        await p.evaluate(() => (document.querySelector('input[value="flightrace"]').checked = true));
        await p.click(".play-btn");
        await p.waitForFunction(() => BitFlightMode.state() && !document.querySelector(".fm-loading"), null, {timeout: 120000});
        const r = await p.evaluate(() => {
            const D = BitFlightMode, g = D.state(), pl = g.player, race = g.race, out = {others: g.others.length, count: race.count};
            const through = () => {
                const ring = race.next();
                pl.pos.copy(ring.pos).addScaledVector(ring.normal, -30);
                pl.quat.setFromUnitVectors(new D.THREE.Vector3(0, 0, -1), ring.normal);
                D.advance(0.02);
                pl.pos.copy(ring.pos).addScaledVector(ring.normal, 5);
                D.advance(0.02);
            };
            through();
            through();
            out.afterTwo = race.index;
            while (!race.done && race.index < race.count) through();
            out.done = race.done;
            out.best = D.raceBest(g.map.id) > 0;
            out.results = !document.querySelector(".fm-results").hidden;
            return out;
        });
        check(r.others === 0 && r.count === 12 && r.afterTwo === 2 && r.done && r.best && r.results, JSON.stringify(r));
    });

    await test("flightmode", "getting shot down shows who did it, with their level crest", async open => {
        const p = await open({viewport: {width: 480, height: 270}, storage: {settings: {dfQuality: "low"}}});
        await p.evaluate(() => (BitMarket.give("f16"), BitMarket.selectPlane("f16"), document.querySelector('input[value="flightmode"]').checked = true));
        await p.click(".play-btn");
        await p.waitForFunction(() => BitFlightMode.state() && !document.querySelector(".fm-loading"), null, {timeout: 120000});
        const r = await p.evaluate(() => {
            const D = BitFlightMode, g = D.state(), foe = g.planes.find(x => x !== g.player && x.team !== g.player.team);
            D.hit(g.player, 1e6, foe);
            const k = document.querySelector(".fm-killcam");
            return {shown: !k.hidden, crest: !!k.querySelector(".lvb svg"), label: (k.querySelector(".lvb-label") || {}).textContent || "",
                lv: BitBadge.levelOf(foe), same: BitBadge.botLevel(foe.name) === BitBadge.botLevel(foe.name)};
        });
        check(r.shown && r.crest && r.label === "Level " + r.lv + " · " + ["Cadet", "Bronze Wings", "Silver Laurel", "Gold Crown", "Storm Crest", "Galaxy"][r.lv >= 100 ? 5 : Math.min(4, Math.floor(r.lv / 20))] && r.lv >= 1 && r.lv <= 100 && r.same, JSON.stringify(r));
    });

    await test("flightmode", "bots: difficulty picker, fast flying, Ace every 5th Survival wave", async open => {
        const p = await open({viewport: {width: 480, height: 270}, storage: {settings: {dfQuality: "low"}}});
        await p.evaluate(() => BitModePicker.open());
        await p.click('.mp-card[data-id="flightmode"]');
        await p.click('.mp-diff-btn[data-diff="hard"]');
        const picked = await p.evaluate(() => ({saved: BitFlightMode.difficulty(), setup: BitFlightMode.pickSetup().difficulty,
            on: !!document.querySelector('.mp-diff-btn.on[data-diff="hard"]'), n: document.querySelectorAll(".mp-diff-btn").length}));
        check(picked.saved === "hard" && picked.setup === "hard" && picked.on && picked.n === 4, JSON.stringify(picked));
        await p.evaluate(() => BitModePicker.close());
        await p.evaluate(() => BitFlightMode.start({map: "farmlands", sky: "day", mode: "team", size: 4, difficulty: "normal"}));
        await p.waitForFunction(() => BitFlightMode.state() && !document.querySelector(".fm-loading"), null, {timeout: 120000});
        const sp = await p.evaluate(() => {
            const D = BitFlightMode, g = D.state();
            let sum = 0, n = 0;
            for (let k = 0; k < 30; k++) {
                D.advance(1);
                for (const e of g.others) if (e.alive) (sum += e.speed / e.topSpeed), n++;
            }
            return sum / n;
        });
        check(sp > 0.85, "bots fly slow: " + sp.toFixed(2) + " of top speed");
        await p.evaluate(() => BitFlightMode.stop());
        await p.evaluate(() => BitFlightMode.start({map: "farmlands", sky: "day", mode: "survival", size: 0, difficulty: "normal"}));
        await p.waitForFunction(() => BitFlightMode.state() && BitFlightMode.state().survival && !document.querySelector(".fm-loading"), null, {timeout: 120000});
        const ace = await p.evaluate(() => {
            const D = BitFlightMode, g = D.state(), sv = g.survival;
            g.player.maxHealth = g.player.health = 1e9;
            for (let k = 0; k < 400 && sv.wave < 5; k++) {
                D.advance(0.5);
                g.player.health = 1e9;
                if (sv.wave < 5) for (const e of g.others) if (e.alive) D.hit(e, 1e6, g.player);
            }
            const aces = g.others.filter(e => e.ace);
            return {wave: sv.wave, aces: aces.length, name: aces[0] && aces[0].name, lv: aces[0] && aces[0].pilotLevel, tough: aces[0] && aces[0].maxHealth > 150};
        });
        check(ace.wave === 5 && ace.aces === 1 && /^Ace /.test(ace.name) && ace.lv > 100 && ace.tough, JSON.stringify(ace));
    });

    await test("flightmode", "3D Survival: waves grow, clearing one pays, losing 3 lives ends the run", async open => {
        const p = await open({viewport: {width: 480, height: 270}, storage: {settings: {dfQuality: "low"}}});
        await p.evaluate(() => (BitMarket.give("f16"), BitMarket.selectPlane("f16")));
        await p.evaluate(() => (document.querySelector('input[value="flightsurvival"]').checked = true));
        await p.click(".play-btn");
        await p.waitForFunction(() => BitFlightMode.state() && !document.querySelector(".fm-loading"), null, {timeout: 120000});
        const r = await p.evaluate(() => {
            const D = BitFlightMode, g = D.state(), sv = g.survival, out = {start: g.others.length};
            D.advance(4.5);
            out.wave1 = sv.wave;
            out.bots1 = g.others.filter(x => x.alive).length;
            out.red = g.others.every(x => x.team === "red");
            const coins = BitMarket.state().coins;
            for (const e of g.others) if (e.alive) D.hit(e, 1e6, g.player);
            D.advance(0.5);
            out.paid = BitMarket.state().coins > coins;
            D.advance(7);
            out.wave2 = sv.wave;
            out.bots2 = g.others.filter(x => x.alive).length;
            for (let i = 0; i < 3 && !g.match.over; i++) {
                if (!g.player.alive) D.advance(6);
                D.hit(g.player, 1e6, g.others[0]);
                D.advance(0.2);
            }
            out.lives = sv.lives;
            D.advance(4);
            out.over = g.match.over;
            out.results = !document.querySelector(".fm-results").hidden;
            out.best = Number(localStorage.getItem("survivalBest"));
            return out;
        });
        check(r.start === 0 && r.wave1 === 1 && r.bots1 === 2 && r.red && r.paid && r.wave2 === 2 && r.bots2 === 3 && r.lives === 0 && r.over && r.results && r.best === 2, JSON.stringify(r));
    });

    await test("flightmode", "chrome paint is shiny at Low graphics too", async open => {
        const p = await open({viewport: {width: 480, height: 270}, storage: {settings: {dfQuality: "low"}}});
        await p.evaluate(() => (BitMarket.give("f16"), BitMarket.selectPlane("f16"), BitMarket.givePaint("#1e2228"), BitMarket.setPaint("#1e2228"), document.querySelector('input[value="flightfree"]').checked = true));
        await p.click(".play-btn");
        await p.waitForFunction(() => BitFlightMode.state() && !document.querySelector(".fm-loading"), null, {timeout: 120000});
        const r = await p.evaluate(() => {
            const types = new Set();
            BitFlightMode.state().player.mesh.traverse(o => o.material && types.add(o.material.type));
            return [...types];
        });
        check(r.includes("MeshPhongMaterial"), "materials: " + r);
    });

    await test("flightmode", "3D Free Flight and photo mode: no enemies, the HUD hides, a picture saves", async open => {
        const p = await open({viewport: {width: 480, height: 270}, storage: {settings: {dfQuality: "high"}}});
        await p.evaluate(() => (BitMarket.give("f16"), BitMarket.selectPlane("f16"), BitMarket.givePaint("#ff3d01"), BitMarket.setPaint("#ff3d01")));
        await p.evaluate(() => (document.querySelector('input[value="flightfree"]').checked = true));
        await p.click(".play-btn");
        await p.waitForFunction(() => BitFlightMode.state() && !document.querySelector(".fm-loading"), null, {timeout: 120000});
        const r = await p.evaluate(() => {
            const D = BitFlightMode, g = D.state();
            D.advance(2);
            const a = D.animPaints[0];
            D.tickPaints(1);
            const c1 = a && a.m.color.getHex();
            D.tickPaints(1.7);
            const c2 = a && a.m.color.getHex();
            return {others: g.others.length, free: g.free, over: g.match.over, alive: g.player.alive, anim: D.animPaints.length, moved: c1 !== c2};
        });
        check(r.others === 0 && r.free && !r.over && r.alive && r.anim > 0 && r.moved, JSON.stringify(r));
        await p.keyboard.press("KeyP");
        const photo = await p.evaluate(() => ({on: !!BitFlightMode.state().photo, hud: getComputedStyle(document.querySelector(".fm-hud")).display, bar: !!document.querySelector(".fm-photo-bar")}));
        check(photo.on && photo.hud === "none" && photo.bar, "photo mode: " + JSON.stringify(photo));
        const download = p.waitForEvent("download", {timeout: 10000});
        await p.keyboard.press("Enter");
        const file = await download;
        check(/^bitplanes-.*\.png$/.test(file.suggestedFilename()), "file name: " + file.suggestedFilename());
        await p.keyboard.press("Escape");
        const back = await p.evaluate(() => ({on: !!BitFlightMode.state().photo, paused: BitFlightMode.state().paused}));
        check(!back.on && !back.paused, "leaving photo mode: " + JSON.stringify(back));
    });

    await test("lobby", "item shop: weekly and daily items, buying pilots, planes and shop-only paints, codes redeem once", async open => {
        const p = await open({storage: {shop: {coins: 90000, owned: ["classic"], selected: "classic", upgrades: {}, paint: {}, pattern: {}}}});
        await p.click(".bottom-shop");
        const r = await p.evaluate(() => {
            const offers = BitItemShop.offers(), again = BitItemShop.offers();
            const weekly = offers.filter(x => x.section === "weekly"), daily = offers.filter(x => x.section === "daily");
            const out = {weekly: weekly.length, daily: daily.length, same: offers.map(x => x.id).join() === again.map(x => x.id).join(),
                kinds: [...new Set(daily.map(x => x.kind))].sort().join(), big: weekly.every(x => x.rarity === "legendary" || x.rarity === "epic"),
                cards: document.querySelectorAll(".is-weekly .is-card").length + "+" + document.querySelectorAll(".is-daily .is-card").length,
                clock: /^\d\d:\d\d:\d\d$/.test(document.querySelector(".is-day-time").textContent), days: /DAYS?$/i.test(document.querySelector(".is-week-time").textContent)};
            const o = daily.find(x => x.kind === "plane"), coins = BitMarket.state().coins;
            document.querySelector(`.is-card[data-buy="${o.id}"]`).click();
            out.owned = BitMarket.state().owned.includes(o.id);
            out.paid = coins - BitMarket.state().coins === o.price;
            out.twice = BitItemShop.buy(o.id);
            const s = offers.find(x => x.kind === "skin");
            out.skin = BitItemShop.buy(s.id) && BitCustomization.state().owned.includes(s.id);
            const paint = daily.find(x => x.kind === "paint");
            out.paintBefore = BitMarket.paints.some(x => x.color === paint.id);
            out.paint = BitItemShop.buy(paint.id) && BitMarket.paints.some(x => x.color === paint.id) && BitMarket.colorOf(BitMarket.selected()) === paint.id;
            const svg = atob(window.bitPlaneImage(paint.id, true, "", "").split(",")[1]);
            out.fx = paint.item.finish === "chrome" ? /id="c\d+m"/.test(svg) : /<animate/.test(svg);
            const c = BitMarket.state().coins;
            out.code = BitItemShop.redeem("bitplanes").ok && BitMarket.state().coins === c + 1000;
            out.codeAgain = BitItemShop.redeem("BITPLANES").ok;
            out.bad = BitItemShop.redeem("NOPE").ok;
            return out;
        });
        check(r.weekly === 3 && r.daily === 6 && r.same && r.kinds === "paint,pattern,plane,skin" && r.big && r.cards === "3+6" && r.clock && r.days && r.owned && r.paid && !r.twice
            && r.skin && !r.paintBefore && r.paint && r.fx && r.code && !r.codeAgain && !r.bad, JSON.stringify(r));
        const ids = async now => (await open({now})).evaluate(() => BitItemShop.offers().map(x => x.section + ":" + x.id));
        const [wed, thu, nextWed] = [await ids("2027-01-13T12:00:00"), await ids("2027-01-14T12:00:00"), await ids("2027-01-20T12:00:00")];
        const wk = l => l.filter(x => x.startsWith("weekly")).join(), dy = l => l.filter(x => x.startsWith("daily")).join();
        check(wk(wed) === wk(thu) && dy(wed) !== dy(thu) && wk(wed) !== wk(nextWed), "rotation: " + JSON.stringify({wed, thu, nextWed}));
    });

    await test("lobby", "plane mastery: flying and kills level a plane, levels unlock its paints", async open => {
        const p = await open({storage: {shop: {coins: 0, owned: ["classic"], selected: "classic", upgrades: {}, paint: {}, pattern: {}}}});
        const r = await p.evaluate(() => {
            const s = BitStatistics.get(), out = {start: BitMastery.info("classic").level, paints: BitMarket.paints.length};
            s.planeSeconds.classic = 6 * 450;
            s.planeKills.classic = 20;
            out.level = BitMastery.info("classic").level;
            out.mastery = BitMarket.paints.filter(x => x.mastery).map(x => x.name);
            out.set = BitMarket.setPaint("#cfd6dd") !== false && BitMarket.colorOf(BitMarket.selected()) === "#cfd6dd";
            return out;
        });
        check(r.start === 1 && r.level === 6 && r.mastery.join() === "Bronze Mastery,Silver Mastery" && r.set, JSON.stringify(r));
        await p.click(".open-locker");
        await p.click('.lk-tab[data-tab="plane"]');
        check(await p.evaluate(() => !!document.querySelector(".lk-mlevel")), "no mastery badge in the Locker");
    });

    await test("lobby", "seasons: 100 tiers, a new one every 4 weeks with no preview, old rewards stop, extra XP carries over", async open => {
        const now = await open();
        const pre = await now.evaluate(() => {
            const B = BitBattlePass, S = B.season;
            return {season: S.id, tiers: B.tiers.length, last: B.tiers[99].paint, galaxy: BitCatalog.special(B.tiers[99].paint).finish,
                days: Math.round((new Date(S.ends) - new Date(S.starts)) / 864e5), sold: BitCustomization.shopList.some(s => s.season),
                shopPaints: BitItemShop.pool().some(o => o.kind === "paint" && BitCatalog.seasonPaints.some(x => x.color === o.id))};
        });
        check(pre.season === "s1" && pre.tiers === 100 && pre.last === "#07031a" && pre.galaxy === "galaxy" && pre.days === 28 && !pre.sold && !pre.shopPaints, "before: " + JSON.stringify(pre));
        await now.click(".open-battlepass");
        check(await now.evaluate(() => !document.querySelector(".bp-next") && document.querySelectorAll(".bp-card").length === 100), "a preview of the next season is shown");

        // An old 25-tier save rolls into Season 2: earned paints stay, the rest of Season 1 is gone.
        const p = await open({now: "2027-01-20T12:00:00", storage: {
            battlePass: {season: "s1", owned: true, xp: 20000, claimed: [1, 2, 3, 4, 5, 6, 7], paintsKept: []},
            shop: {coins: 6000, owned: ["classic"], selected: "classic", upgrades: {}, paint: {}, pattern: {}}}});
        const r = await p.evaluate(() => {
            const B = BitBattlePass, out = {season: B.season.id, title: B.season.title, owned: B.owned(), xp: B.state().xp,
                keptViolet: B.ownsPaint("#5b2a86"), keptTeal: B.ownsPaint("#0f8b8d"), noGalaxy: !B.ownsPaint("#07031a")};
            B.buy();
            BitProgress.addXp(27000);
            out.skin = BitCustomization.state().owned.includes("prism");
            out.noTempest = !BitCustomization.state().owned.includes("tempest");
            out.chrome = BitMarket.paints.some(x => x.name === "Mirror Chrome");
            return out;
        });
        check(r.season === "s2" && r.title === "Chrome Rush" && !r.owned && r.xp === 0 && r.keptViolet && r.keptTeal && r.noGalaxy && r.skin && r.noTempest && r.chrome, JSON.stringify(r));

        // Past tier 100, the extra XP moves on to the next season.
        const c = await open({now: "2027-01-20T12:00:00", storage: {battlePass: {v: 2, season: "s1", owned: true, xp: 53000, claimed: ["paint:#07031a"]}}});
        const cr = await c.evaluate(() => ({xp: BitBattlePass.state().xp, tier: BitBattlePass.tier(), galaxy: BitBattlePass.ownsPaint("#07031a")}));
        check(cr.xp === 3000 && cr.tier === 6 && cr.galaxy, "carry over: " + JSON.stringify(cr));

        // Later seasons are generated, with their own paints and pilots.
        const g = await open({now: "2027-03-20T12:00:00"});
        const gr = await g.evaluate(() => {
            const B = BitBattlePass, last = B.tiers[99];
            return {season: B.season.id, title: B.season.title, tiers: B.tiers.length, last: BitCatalog.special(last.paint) && BitCatalog.special(last.paint).finish,
                pilot: !!BitCustomization.get("s4p4"), sold: BitCustomization.shopList.some(s => s.id === "s4p4")};
        });
        check(gr.season === "s4" && gr.title === "Deep Freeze" && gr.tiers === 100 && gr.last === "both" && gr.pilot && !gr.sold, "generated: " + JSON.stringify(gr));
        check(!g.errors.length && !p.errors.length, g.errors.concat(p.errors).join(" | "));
    });

    await test("lobby", "battle pass: XP fills tiers, unlocking pays out season skins and paints", async open => {
        const p = await open({storage: {shop: {coins: 5200, owned: ["classic"], selected: "classic", upgrades: {}, paint: {}, pattern: {}}}});
        const before = await p.evaluate(() => ({
            shopSkins: BitCustomization.shopList.some(s => s.season), seasonPaints: BitMarket.paints.some(x => x.season),
            buySeason: BitCustomization.buy("stormchaser"),
        }));
        check(!before.shopSkins && !before.seasonPaints && !before.buySeason, "season items are for sale: " + JSON.stringify(before));
        await p.evaluate(() => BitProgress.addXp(4200));
        const free = await p.evaluate(() => ({tier: BitBattlePass.tier(), claimed: BitBattlePass.state().claimed.slice()}));
        check(free.tier === 8 && free.claimed.join() === "t1,t4,t7", "free tiers: " + JSON.stringify(free));
        await p.click(".open-battlepass");
        await p.click(".bp-buy");
        await p.evaluate(() => BitProgress.addXp(1500));
        const r = await p.evaluate(() => ({
            owned: BitBattlePass.owned(), claimed: BitBattlePass.state().claimed.slice(),
            skin: BitCustomization.state().owned.includes("stormchaser"), paint: BitMarket.paints.some(x => x.name === "Storm Violet"),
            unlockAllKeepsOut: (BitCustomization.unlockAll(), BitCustomization.state().owned.includes("thunderbolt")),
        }));
        check(r.owned && r.claimed.includes("paint:#5b2a86") && r.claimed.includes("t2") && r.skin && r.paint && !r.unlockAllKeepsOut, JSON.stringify(r));
        check(!p.errors.length, p.errors.join(" | "));
    });

    await test("lobby", "admin paints: patterned chrome only an admin can hand out, never sold or in a pass", async open => {
        const p = await open();
        const r = await p.evaluate(() => {
            const A = BitCatalog.adminPaints, B = BitBattlePass;
            BitConsole.run("adminpaint all");
            const lines = [...document.querySelectorAll(".con-line")].map(l => l.textContent).join(" | ");
            const svg = atob(bitPlaneImage(A[0].color, true, "jet", "").split(",")[1]);
            return {n: A.length, allPatterned: A.every(x => x.motif && (x.finish === "chrome" || x.finish === "both")),
                inShop: BitItemShop.pool().some(o => A.some(x => x.color === o.id)), inPass: B.tiers.some(t => A.some(x => x.color === t.paint)),
                owned: BitMarket.paints.some(x => x.admin), refused: /Admin only/.test(lines), pattern: /<pattern id="m\d+p"/.test(svg),
                finish: BitCatalog.finishName(A[0].color)};
        });
        check(r.n >= 6 && r.allPatterned && !r.inShop && !r.inPass && !r.owned && r.refused && r.pattern && r.finish === "Reflective · patterned", JSON.stringify(r));
        // Once handed out (the console does this after the server confirms the admin code), it shows in the Locker.
        const q = await open({storage: {shop: {coins: 0, owned: ["classic"], selected: "classic", upgrades: {}, paint: {}, pattern: {}, paintsOwned: ["#101418"]}}});
        await q.click(".lobby-nav .open-locker");
        await q.click('.lk-tab[data-tab="paint"]');
        check(await q.evaluate(() => !!document.querySelector('.lk-item[data-id="#101418"] .lk-admin')), "admin paint missing from the Locker");
    });

    await test("lobby", "hangar: Go to Hangar opens your plane in 3D with its paint, and the picture saves", async open => {
        const p = await open({storage: {shop: {coins: 0, owned: ["classic", "f16"], selected: "f16", upgrades: {}, paint: {f16: "#1e2228"}, pattern: {}, paintsOwned: ["#1e2228", "#ff3d01"]}}});
        const above = await p.evaluate(() => document.querySelector(".lobby-hangar").getBoundingClientRect().bottom <= document.querySelector(".lobby-mode").getBoundingClientRect().top);
        const idle = await p.evaluate(() => !BitHangar.state().key);
        await p.click(".open-hangar");
        await p.waitForFunction(() => BitHangar.state().key, null, {timeout: 60000});
        const a = await p.evaluate(() => {
            const v = document.querySelector(".hangar-view");
            return {key: BitHangar.state().key, canvas: !!v.querySelector(".lh-stage canvas"), name: v.querySelector(".lh-name").textContent,
                label: v.querySelector(".lh-paint").textContent, full: v.offsetWidth === innerWidth && v.offsetHeight === innerHeight, inLocker: false};
        });
        Object.assign(a, {above, idle});
        // Change paint right in the hangar.
        await p.click('.hv-item[data-id="#ff3d01"]');
        await p.waitForFunction(() => BitHangar.state().key.includes("#ff3d01"), null, {timeout: 30000});
        a.picked = await p.evaluate(() => BitMarket.colorOf(BitMarket.selected()) === "#ff3d01" && !!document.querySelector('.hv-item.on[data-id="#ff3d01"]'));
        // Try on an Item Shop paint you don't own: it shows, but nothing is bought or applied.
        const tryId = await p.evaluate(() => document.querySelector(".hv-item.hv-try").dataset.id);
        await p.click(`.hv-item.hv-try[data-id="${tryId}"]`);
        await p.waitForFunction(id => BitHangar.state().key.includes(id), tryId, {timeout: 30000});
        a.preview = await p.evaluate(id => ({owned: BitMarket.ownsPaint(id), applied: BitMarket.colorOf(BitMarket.selected()) === id,
            buy: !document.querySelector(".hv-buy").hidden, label: /Preview/.test(document.querySelector(".hangar-view .lh-paint").textContent),
            noPass: [...document.querySelectorAll(".hv-try")].every(b => !BitCatalog.seasonPaints.some(x => x.color === b.dataset.id) && !BitCatalog.adminPaints.some(x => x.color === b.dataset.id)),
            coins: BitMarket.state().coins}), tryId);
                await p.click('.hv-tab[data-tab="plane"]');
        a.planes = await p.evaluate(() => document.querySelectorAll(".hv-item").length);
        await p.click('.hv-tab[data-tab="paint"]');
        await p.click('.hv-item[data-id="#1e2228"]');
        await p.click(".hangar-view .open-locker");
        a.closed = await p.evaluate(() => document.querySelector(".hangar-view").hidden);
        a.inLocker = await p.evaluate(() => !!document.querySelector(".locker .hangar-canvas, .locker .lk-stage"));
        await p.click('.lk-item[data-id="#ff3d01"]');
        await p.click(".lk-close");
        await p.click(".open-hangar");
        await p.waitForFunction(() => BitHangar.state().key.includes("#ff3d01"), null, {timeout: 30000});
        const shot = await p.evaluate(() => (BitHangar.snapshot() || "").length);
        check(a.key.includes("f16") && a.key.includes("#1e2228") && a.canvas && a.name === "F-16 Falcon" && /Reflective/.test(a.label) && a.above && a.idle && a.full && a.closed && a.picked && a.planes === 2 && !a.preview.owned && !a.preview.applied && a.preview.buy && a.preview.label && a.preview.noPass && a.preview.coins === 0 && !a.inLocker && shot > 5000,
            JSON.stringify(Object.assign(a, {shot})));
        check(!p.errors.length, p.errors.join(" | "));
    });

    await test("lobby", "levels go to 500, then prestige; and the admin settier command", async open => {
        const p = await open({storage: {progress: {xp: 0, seen: 0, rewardedLevel: 1}}});
        const r = await p.evaluate(() => {
            const P = BitProgress, B = BitBadge, out = {};
            out.max = P.maxLevel;
            P.setLevel(250);
            out.l250 = P.levelInfo().level + "/" + P.levelInfo().prestige + "/" + P.levelInfo().badge;
            P.setLevel(500);
            out.p0 = P.levelInfo().prestige;
            const coins = BitMarket.state().coins;
            P.addXp(P.prestigeXp + 10);
            const i = P.levelInfo();
            out.p1 = i.prestige, out.badge = i.badge, out.paid = BitMarket.state().coins - coins;
            out.crest = !!document.querySelector(".side-crest .lvb.prestige svg");
            out.names = [B.name(100), B.name(501), B.name(515), B.name(560)].join();
            out.high = [150, 200, 300, 400, 499, 500].map(B.name).join();
            out.text = B.text(503) + "," + B.text(347);
            out.leaves = /#3e8a4a|#5fbf6a|laurel/i.test(B.svg(45) + B.svg(100));
            BitConsole.run("settier 40");
            out.refused = /Admin only/.test([...document.querySelectorAll(".con-line")].map(l => l.textContent).join(" "));
            out.tier40 = (BitBattlePass.setTier(40), BitBattlePass.tier());
            const got = BitBattlePass.setTier(70);
            out.tier = BitBattlePass.tier(), out.gotFree = got.length > 0;
            return out;
        });
        check(r.max === 500 && r.l250 === "250/0/250" && r.p0 === 0 && r.p1 === 1 && r.badge === 501 && r.paid >= 2500 && r.crest && r.names === "Galaxy,Nebula Prestige 1,Solar Prestige 15,Diamond Prestige 60"
            && r.high === "Galaxy,Nova,Quasar,Supernova,Supernova,Infinity" && r.text === "Prestige 3,Level 347" && !r.leaves && r.refused && r.tier40 === 40 && r.tier === 70 && r.gotFree, JSON.stringify(r));
    });

    await test("lobby", "level crests: a new one every 20 levels, galaxy banner at 100; invite link panel; new maps", async open => {
        const p = await open({storage: {progress: {xp: 2e7, seen: 100, rewardedLevel: 100}}});
        const r = await p.evaluate(() => ({
            tiers: [1, 19, 20, 39, 40, 60, 80, 99, 100].map(BitBadge.tierOf).join(),
            banner: document.querySelector(".side-level").classList.contains("galaxy-banner"),
            crest: !!document.querySelector(".side-crest .lvb.t5 svg"),
            maps3d: ["dunes", "jungle", "saltflats", "moonbay"].every(id => BitFlightMode.MAPS.some(m => m.id === id)),
            maps2d: ["dunes", "polar", "tropics", "aurora", "storm"].every(id => BitMaps.list.some(m => m.id === id)),
            pilots: ["astronaut", "phoenix", "nightshade", "retro", "safari", "sunburst"].every(id => BitCustomization.shopList.some(s => s.id === id)),
            dupes: BitCustomization.list.length - new Set(BitCustomization.list.map(s => s.id)).size,
        }));
        check(r.tiers === "0,0,1,1,2,3,4,4,5" && r.banner && r.crest && r.maps3d && r.maps2d && r.pilots && r.dupes === 0, JSON.stringify(r));
        await p.click(".open-share");
        const s = await p.evaluate(() => ({targets: document.querySelectorAll(".share-target").length, url: document.querySelector(".share-url").value}));
        check(s.targets === 6 && s.url.startsWith("http"), JSON.stringify(s));
    });

    await test("lobby", "new patterns: shop ones are bought, season ones only from the pass, bots never get them; new pilots", async open => {
        const p = await open({storage: {shop: {coins: 0, owned: ["classic"], selected: "classic", upgrades: {}, paint: {}, pattern: {}}}});
        const r = await p.evaluate(() => {
            const M = BitMarket, C = BitCatalog, S = BitCustomization;
            const out = {free: ["", "camo", "tiger", "checkers", "shark", "flames"].every(M.ownsPattern), digital0: M.ownsPattern("digital"), set0: M.setPattern("digital")};
            out.lockerHas = (BitLocker.open("pattern"), [...document.querySelectorAll(".lk-item")].map(e => e.dataset.id).join());
            BitLocker.open("pilot");
            out.seasonGift = M.givePattern("lightning"), out.lightning = M.ownsPattern("lightning");
            out.bought = M.givePattern("digital"), out.set1 = M.setPattern("digital"), out.on = M.patternOf(M.selected());
            out.pass = M.givePattern("hexgrid", true) && M.ownsPattern("hexgrid");
            const pool = BitItemShop.pool();
            out.inShop = pool.filter(o => o.kind === "pattern").map(o => o.item.id).sort().join();
            const seasonIds = C.patterns.filter(x => x.season).map(x => x.id);
            out.seasonInShop = pool.some(o => o.kind === "pattern" && seasonIds.includes(o.item.id));
            const bot = new Set();
            for (let i = 0; i < 400; i++) { const l = M.botLoadout(); bot.add(l.pattern || ""); if (C.planes.find(x => x.id === l.planeId && x.smartMissiles)) bot.add("SMART:" + l.planeId); }
            out.bot = [...bot].sort().join();
            out.svg = ["digital", "zebra", "dots", "racing", "splinter", "lightning", "hexgrid"].every(id => atob(bitPlaneImage("#d33", true, "jet", id).split(",")[1]).includes('id="pt"'));
            const NEW = ["quicksilver", "goldrush", "mirrorcadet", "northlights", "lavalamp", "toxic", "stardust", "cybersamurai", "specter", "steelcommando"];
            out.pilots = NEW.filter(id => S.shopList.some(x => x.id === id) && pool.some(o => o.kind === "skin" && o.id === id) && /<animate/.test(atob(S.image(S.get(id)).split(",")[1]))).length;
            return out;
        });
        check(r.free && !r.digital0 && !r.set0 && r.lockerHas === ",camo,tiger,checkers,shark,flames", JSON.stringify(r));
        check(!r.seasonGift && !r.lightning && r.bought && r.set1 && r.on === "digital" && r.pass, JSON.stringify(r));
        check(r.inShop === "digital,dots,racing,splinter,zebra" && !r.seasonInShop, JSON.stringify(r));
        check(r.bot === ",camo,checkers,flames,shark,tiger" && r.svg && r.pilots === 10, JSON.stringify(r));
        check(!p.errors.length, p.errors.join(" | "));
    });

    await test("lobby", "locker: pick pilot, plane, paint and pattern", async open => {
        const p = await open({storage: {shop: {coins: 0, owned: ["classic", "mig21"], selected: "classic", upgrades: {}, paint: {}, pattern: {}},
            skins: {owned: ["rookie", "ace"], selected: "rookie"}}});
        await p.click(".lobby-nav .open-locker");
        await p.click('.lk-item[data-id="ace"]');
        await p.click('.lk-tab[data-tab="plane"]');
        await p.click('.lk-item[data-id="mig21"]');
        await p.click('.lk-tab[data-tab="paint"]');
        await p.click('.lk-item[data-id="#e8202e"]');
        await p.click('.lk-tab[data-tab="pattern"]');
        await p.click('.lk-item[data-id="tiger"]');
        const r = await p.evaluate(() => ({skin: BitCustomization.selected().id, plane: BitMarket.selected().id,
            paint: BitMarket.colorOf(BitMarket.selected()), pattern: BitMarket.patternOf(BitMarket.selected()), items: document.querySelectorAll(".lk-item").length}));
        check(r.skin === "ace" && r.plane === "mig21" && r.paint === "#e8202e" && r.pattern === "tiger", JSON.stringify(r));
        check(!p.errors.length, p.errors.join(" | "));
    });

    await test("lobby", "daily spin pays once a day", async open => {
        const p = await open();
        const c0 = await p.evaluate(() => BitMarket.state().coins);
        await p.click(".open-spin");
        await p.click(".spin-go");
        await p.waitForTimeout(4500);
        const r = await p.evaluate(c0 => ({won: BitMarket.state().coins - c0, again: BitSpin.ready(), disabled: document.querySelector(".spin-go").disabled}), c0);
        check(r.won >= 100 && !r.again && r.disabled, JSON.stringify(r));
    });

    await test("flightmode", "a match: guns, missile lock, flares, eject, results", async open => {
        const p = await open({viewport: {width: 480, height: 270}, storage: {settings: {dfQuality: "low"}}});
        await p.evaluate(() => (BitMarket.give("f16"), BitMarket.selectPlane("f16")));
        await p.evaluate(() => BitFlightMode.start({map: "alpine", mode: "team", size: 4, difficulty: "normal"}));
        await p.waitForFunction(() => window.BitFlightMode.state() && !document.querySelector(".fm-loading"), null, {timeout: 120000});
        const r = await p.evaluate(() => {
            const D = BitFlightMode, g = D.state(), pl = g.player;
            g.paused = true;
            const still = e => {
                e.pilot.think = function () {
                    this.wantFire = false;
                };
                e.input = {pitch: 0, roll: 0, yaw: 0, throttle: 0.7};
            };
            const park = (o, i) => o.pos.set(9000, 7000, -9000 + i * 400);
            g.others.forEach((o, i) => (still(o), park(o, i)));
            pl.quat.identity();
            pl.pos.set(0, 2500, 3000);
            pl.speed = pl.cornerSpeed;
            const foes = g.others.filter(x => x.team !== pl.team), out = {};
            const e = foes[0];
            g.held.add("fire");
            let t = 0;
            while (e.alive && t < 8) {
                e.pos.copy(pl.pos).addScaledVector(pl.forward, 200);
                e.quat.copy(pl.quat);
                D.advance(0.1);
                t += 0.1;
            }
            g.held.delete("fire");
            out.gunKill = !e.alive;
            g.respawnAt.delete(e);
            const e2 = foes.find(f => f !== e && f.alive);
            e2.flares = 0;
            // Put the target 900 m ahead and wait for a full lock on it. (The loop always runs:
            // a lock left over from the gun kill must not skip it, or the target stays parked
            // 14 km away and the missile can't reach it.)
            for (let i = 0; i < 40; i++) {
                foes.forEach((f, k) => f !== e2 && f.alive && park(f, k));
                e2.pos.copy(pl.pos).addScaledVector(pl.forward, 900);
                e2.quat.copy(pl.quat);
                D.advance(0.1);
                if (g.lock.target === e2 && g.lock.progress >= 1) break;
            }
            out.locked = g.lock.target === e2 && g.lock.progress >= 1;
            const h = e2.health;
            g.combat.launch(pl, e2);
            for (let i = 0; i < 60 && e2.alive && e2.health === h; i++) D.advance(0.1);
            out.missileHit = e2.health < h || !e2.alive;
            const shooter = foes.find(f => f !== e && f !== e2 && f.alive) || e2;
            shooter.pos.copy(pl.pos).addScaledVector(pl.forward, -1500);
            shooter.quat.copy(pl.quat);
            pl.health = pl.maxHealth;
            pl.flares = 3;
            g.combat.launch(shooter, pl);
            D.advance(0.3);
            g.combat.dropFlares(pl, 1);
            D.advance(4);
            out.flareSaved = pl.alive && pl.health === pl.maxHealth;
            const deaths = pl.deaths;
            g.paused = false;
            g.onKey({type: "keydown", code: g.binds.eject[0], repeat: false, target: document.body, preventDefault() {}, stopImmediatePropagation() {}});
            g.paused = true;
            D.advance(0.3);
            out.ejected = pl.deaths === deaths + 1 && g.chutes.length > 0;
            D.advance(6);
            out.respawned = pl.alive;
            g.match.blue = g.match.goal;
            D.advance(0.1);
            out.results = !document.querySelector(".fm-results").hidden;
            return out;
        });
        for (const [k, v] of Object.entries(r)) check(v, k + " failed: " + JSON.stringify(r));
    });

    await test("flightmode", "bots never wear Battle Pass (season) pilots or paints like Galaxy", async open => {
        const p = await open({viewport: {width: 480, height: 270}, storage: {settings: {dfQuality: "low"},
            shop: {coins: 0, owned: ["classic", "f16"], selected: "f16", upgrades: {}, paint: {f16: "#07031a"}, pattern: {}, paintsOwned: ["#07031a"]}}});
        const worn = [], paints = [];
        for (let i = 0; i < 2; i++) {
            await p.evaluate(() => BitFlightMode.start({map: "alpine", mode: "team", size: 8, difficulty: "normal"}));
            await p.waitForFunction(() => window.BitFlightMode.state() && !document.querySelector(".fm-loading"), null, {timeout: 120000});
            await p.evaluate(() => BitFlightMode.advance(30));
            worn.push(...await p.evaluate(() => BitFlightMode.state().others.map(e => e.skin ? e.skin.id : "")));
            paints.push(...await p.evaluate(() => BitFlightMode.state().others.filter(e => {
                const sp = BitCatalog.special && BitCatalog.special(e.color);
                let gal = false;
                e.mesh.traverse(o => [].concat(o.material || []).forEach(m => m.userData && m.userData.galaxy && (gal = true)));
                return gal || (sp && (sp.season || sp.admin)) || [...(BitCatalog.seasonPaints || []), ...(BitCatalog.adminPaints || [])].some(x => x.color === e.color);
            }).map(e => e.name + " " + e.color)));
            await p.evaluate(() => BitFlightMode.stop && BitFlightMode.stop());
        }
        const bad = await p.evaluate(ids => ids.filter(id => { const s = BitCustomization.get(id); return !s || s.season || /season|pass/.test(s.rarity); }), worn);
        check(worn.length >= 20 && !bad.length, `${worn.length} bots, season pilots: ${bad.join(",")}`);
        check(!paints.length, "bots in season or admin paint: " + paints.join(", "));
        check(!p.errors.length, p.errors.join(" | "));
    });

    await test("flightmode", "F-35 smart missiles and the new 3D upgrades change real flying", async open => {
        const ups = {rapidfire: 3, rounds: 3, warhead: 3, guidance: 3, decoys: 3, gsuit: 3, extinguisher: 3};
        const p = await open({viewport: {width: 480, height: 270}, storage: {settings: {dfQuality: "low"},
            shop: {coins: 0, owned: ["classic", "f35"], selected: "f35", upgrades: ups, paint: {}, pattern: {}}}});
        await p.evaluate(() => BitFlightMode.start({map: "alpine", mode: "team", size: 4, difficulty: "normal"}));
        await p.waitForFunction(() => window.BitFlightMode.state() && !document.querySelector(".fm-loading"), null, {timeout: 120000});
        const r = await p.evaluate(() => {
            const g = BitFlightMode.state(), pl = g.player, foe = g.planes.find(e => e.team !== pl.team);
            g.paused = true;
            const C = g.combat, M = C.missiles();
            C.launch(pl, foe);
            const mine = M[M.length - 1];
            const bot = g.planes.find(e => e !== pl && e.team === pl.team);
            C.launch(bot, foe);
            const plain = M[M.length - 1];
            // How often flares fool a smart missile vs a plain one (chance 1 = always for plain).
            let smartFooled = 0;
            for (let i = 0; i < 300; i++) {
                mine.target = foe;
                if (C.dropFlares(foe, 1)) smartFooled++;
            }
            const names = BitCatalog.upgrades.map(u => u.id);
            return {f35: !!BitCatalog.planes.find(x => x.id === "f35").smartMissiles, smart: pl.smartMissiles && mine.smart,
                turn: +(mine.turn / plain.turn).toFixed(2), dmg: mine.dmg, plainDmg: plain.dmg, smartFooled,
                stats: ["rapidfire", "rounds", "warhead", "guidance", "decoys", "gsuit", "extinguisher"].every(k => pl.stats[k] === 3),
                listed: ["rapidfire", "rounds", "warhead", "guidance", "decoys", "gsuit", "extinguisher"].every(k => names.includes(k)),
                botsNoSmart: g.planes.filter(e => e !== pl).every(e => !e.smartMissiles),
                buyable: BitCatalog.upgrades.filter(u => names.includes(u.id) && u.df).length};
        });
        // F-35 smart (3.2) + guidance 3 (+30%) vs a plain bot missile (2.4).
        check(r.f35 && r.smart && r.turn > 1.6 && Math.abs(r.dmg - 71.5) < 0.01 && r.plainDmg === 55, JSON.stringify(r));
        check(r.smartFooled > 100 && r.smartFooled < 230, "flares fooled the smart missile " + r.smartFooled + "/300");
        check(r.stats && r.listed && r.botsNoSmart, JSON.stringify(r));
        check(!p.errors.length, p.errors.join(" | "));
    });

    await test("flightmode", "a mid-air collision is a kill and a death for both pilots, with their card and plane", async open => {
        const p = await open({viewport: {width: 480, height: 270}, storage: {settings: {dfQuality: "low"}}});
        await p.evaluate(() => BitFlightMode.start({map: "alpine", mode: "team", size: 2, difficulty: "normal"}));
        await p.waitForFunction(() => window.BitFlightMode.state() && !document.querySelector(".fm-loading"), null, {timeout: 120000});
        const r = await p.evaluate(() => {
            const D = BitFlightMode, g = D.state(), me = g.player;
            const foe = g.planes.find(x => x !== me && x.team !== me.team && x.alive);
            const k0 = me.kills, fk0 = foe.kills, d0 = me.deaths, fd0 = foe.deaths;
            me.pos.y += 600;
            foe.pos.copy(me.pos);
            D.advance(1 / 60);
            const card = document.querySelector(".fm-killcam");
            return {meKill: me.kills - k0, foeKill: foe.kills - fk0, meDeath: me.deaths - d0, foeDeath: foe.deaths - fd0,
                text: card && !card.hidden ? card.textContent : "", plane: !!(card && card.querySelector("img.fm-kc-plane")), badge: !!(card && card.querySelector(".lvb")), name: foe.name, label: foe.label};
        });
        check(r.meKill === 1 && r.foeKill === 1 && r.meDeath === 1 && r.foeDeath === 1 && /Collided with/.test(r.text) && r.text.includes(r.name)
            && r.text.includes(r.label) && r.plane && r.badge, JSON.stringify(r));
    });

    await test("flightmode", "a stall in a climb coasts up, falls with the nose down, then gives control back", async open => {
        const p = await open({viewport: {width: 480, height: 270}, storage: {settings: {dfQuality: "low"}}});
        await p.evaluate(() => BitFlightMode.start({map: "alpine", mode: "free", difficulty: "normal"}));
        await p.waitForFunction(() => window.BitFlightMode.state() && !document.querySelector(".fm-loading"), null, {timeout: 120000});
        const r = await p.evaluate(() => {
            const D = BitFlightMode, g = D.state(), pl = g.player, T = g.THREE;
            pl.pos.y = 3000;
            // Point straight up at a slow speed.
            pl.quat.setFromAxisAngle(new T.Vector3(1, 0, 0), Math.PI / 2 * 0.98);
            pl.speed = pl.stallSpeed ? pl.stallSpeed * 1.3 : 90;
            pl.throttle = 0.3;
            const y0 = pl.pos.y, out = {stalled: false, peak: y0, fell: false, noseDown: false, recovered: null};
            for (let t = 0; t < 40 * 60; t++) {
                D.advance(1 / 60);
                out.peak = Math.max(out.peak, pl.pos.y);
                if (pl.stalling) out.stalled = true;
                if (out.stalled && pl.velocity.y < -15) out.fell = true;
                if (out.stalled && pl.forward.y < -0.4) out.noseDown = true;
                if (out.fell && !pl.stalling && pl.control > 0.95) { out.recovered = Math.round(t / 6) / 10; break; }
            }
            out.climbed = Math.round(out.peak - y0);
            return out;
        });
        check(r.stalled && r.climbed > 30 && r.fell && r.noseDown && r.recovered !== null, JSON.stringify(r));
    });

    await test("flightmode", "gun rate of fire is the same at 30, 60 and 144 frames per second", async open => {
        const p = await open({viewport: {width: 480, height: 270}, storage: {settings: {dfQuality: "low"},
            shop: {coins: 0, owned: ["classic", "f22"], selected: "f22", upgrades: {reload: 5, rapidfire: 3}, paint: {}, pattern: {}}}});
        await p.evaluate(() => BitFlightMode.start({map: "alpine", mode: "team", size: 2, difficulty: "normal"}));
        await p.waitForFunction(() => window.BitFlightMode.state() && !document.querySelector(".fm-loading"), null, {timeout: 120000});
        const r = await p.evaluate(() => {
            const D = BitFlightMode, g = D.state(), pl = g.player;
            g.paused = true;
            const iv = D.gunInterval(pl), out = {rpm: Math.round(60 / iv)};
            // Barrel cooling 5 and Gun mastery 100 on top would be x1.1 and x1.2, but nothing fires
            // faster than the cap, not even with extra upgrade tiers or a quick-reload plane.
            const saved = Object.assign({}, pl.stats);
            Object.assign(pl.stats, {cooling: 5, gunmastery: 100});
            out.maxRpm = Math.round(60 / D.gunInterval(pl));
            Object.assign(pl.stats, {reload: 0.3, rapidfire: 9, cooling: 15, gunmastery: 300});
            out.capRpm = Math.round(60 / D.gunInterval(pl));
            pl.stats = saved;
            const U = BitCatalog.upgrades;
            out.long = U.filter(u => u.max === 100).map(u => u.id).join();
            for (const fps of [30, 60, 144]) {
                pl.ammo = pl.maxAmmo = 100000;
                pl.reloadAt = 0;
                pl.gunT = 0;
                const before = pl.ammo;
                for (let i = 0; i < 3 * fps; i++) {
                    D.shoot(pl, 1 / fps);
                }
                out["f" + fps] = Math.round((before - pl.ammo) / 3 * 60);
            }
            return out;
        });
        // F-22 (heavy cannon, 25% slower) with Reload 5 and Rapid-fire 3: about 736 rounds per minute,
        // whatever the frame rate; 971 fully upgraded; and never past the 1,091 cap.
        check(Math.abs(r.maxRpm - 971) <= 1 && r.capRpm === 1091 && r.long === "gunmastery,plating", JSON.stringify(r));
        check(Math.abs(r.rpm - 736) < 3 && [r.f30, r.f60, r.f144].every(x => Math.abs(x - r.rpm) <= 25), JSON.stringify(r));
        check(!p.errors.length, p.errors.join(" | "));
    });

    await test("flightmode", "rate-of-fire meter shows the real rounds per minute while shooting", async open => {
        const p = await open({viewport: {width: 960, height: 540}, storage: {settings: {dfQuality: "low"}}});
        await p.evaluate(() => BitFlightMode.start({map: "alpine", mode: "free"}));
        await p.waitForFunction(() => window.BitFlightMode.state() && !document.querySelector(".fm-loading"), null, {timeout: 120000});
        check(await p.evaluate(() => document.querySelector(".fm-rof-n").textContent === "0" && !document.querySelector(".fm-rof-row").classList.contains("on")), "meter not idle");
        await p.evaluate(() => {
            const g = BitFlightMode.state();
            g.player.ammo = g.player.maxAmmo = 100000;
            g.held.add("fire");
        });
        // Wait until a full second of shots is in the meter, then read it.
        await p.waitForFunction(() => BitFlightMode.state().time > 3 && BitFlightMode.state().rof.log.length > 5, null, {timeout: 30000});
        await p.waitForTimeout(1500);
        const r = await p.evaluate(() => ({shown: Number(document.querySelector(".fm-rof-n").textContent.replace(/\D/g, "")),
            on: document.querySelector(".fm-rof-row").classList.contains("on"), expect: 60 / BitFlightMode.gunInterval(BitFlightMode.state().player)}));
        await p.evaluate(() => BitFlightMode.state().held.delete("fire"));
        check(r.on && Math.abs(r.shown - r.expect) < r.expect * 0.08, "meter " + JSON.stringify(r));
        check(!p.errors.length, p.errors.join(" | "));
    });

    await test("flightmode", "admin aimbot points the guns at where the enemy ahead will be", async open => {
        const p = await open({viewport: {width: 480, height: 270}, storage: {settings: {dfQuality: "low"}}});
        await p.evaluate(() => BitFlightMode.start({map: "alpine", mode: "ffa", size: 2, difficulty: "normal"}));
        await p.waitForFunction(() => window.BitFlightMode.state() && !document.querySelector(".fm-loading"), null, {timeout: 120000});
        const r = await p.evaluate(() => {
            const D = BitFlightMode, g = D.state(), pl = g.player, e = g.planes.find(x => x !== pl);
            g.paused = true;
            e.speed = 0;
            e.pos.copy(pl.pos).addScaledVector(pl.forward, 500).addScaledVector(pl.right, 60);
            const dir = D.aimbotDir(pl), to = e.pos.clone().sub(pl.pos).normalize();
            return {got: !!dir, toEnemy: dir ? Math.acos(Math.min(1, dir.dot(to))) * 180 / Math.PI : 99,
                offNose: dir ? Math.acos(Math.min(1, dir.dot(pl.forward))) * 180 / Math.PI : 0};
        });
        check(r.got && r.toEnemy < 3 && r.offNose > 3, JSON.stringify(r));
        check(!p.errors.length, p.errors.join(" | "));
    });

    await test("flightmode", "computer pilots fight (kills in 60 s, few crashes)", async open => {
        const p = await open({viewport: {width: 480, height: 270}, storage: {settings: {dfQuality: "low"}}});
        await p.evaluate(() => BitFlightMode.start({map: "canyon", mode: "team", size: 6, difficulty: "hard"}));
        await p.waitForFunction(() => window.BitFlightMode.state() && !document.querySelector(".fm-loading"), null, {timeout: 120000});
        const r = await p.evaluate(() => {
            const D = BitFlightMode, g = D.state(), pl = g.player;
            g.paused = true;
            pl.pilot = D.makePilot(g.THREE, pl, 0.8);
            g.others.push(pl);
            const feed = [];
            const orig = g.hud.feed;
            g.hud.feed = h => (feed.push(h.replace(/<[^>]+>/g, "")), orig(h));
            D.advance(60);
            return {kills: g.planes.reduce((a, x) => a + x.kills, 0), crashes: feed.filter(f => /crashed/.test(f)).length};
        });
        check(r.kills >= 3 && r.crashes <= 3, JSON.stringify(r));
    });

    if (!relay) {
        console.log("  - online tests skipped (run npm install in server/)");
        return;
    }
    const q = `?server=${relay.url}&direct=off`;

    await test("online", "private room through the relay server", async open => {
        const h = await open({query: q});
        await h.click(".open-friends");
        await h.click(".host-activity");
        await h.waitForFunction(() => /[A-Z0-9]{5}/.test((document.querySelector(".room-banner") || {}).textContent || ""), null, {timeout: 20000});
        const code = (await h.textContent(".room-banner")).match(/Room code: ([A-Z0-9]{5})/)[1];
        const g = await open({query: q});
        await g.click(".open-friends");
        await g.fill(".room-code", code);
        await g.click(".join-activity");
        await g.waitForFunction(() => window.BitOnline.guestState.world, null, {timeout: 20000});
    });

    await test("online", "Multiplayer: matchmaking, 10 planes, [PLAYER] tags", async open => {
        const a = await open({query: q});
        await a.evaluate(() => (document.querySelector('input[value="multiplayer"]').checked = true));
        await a.click(".play-btn");
        await a.waitForFunction(() => BitOnline.role === "host" && BitOnline.match.state.phase, null, {timeout: 20000});
        const b = await open({query: q});
        await b.evaluate(() => (document.querySelector('input[value="multiplayer"]').checked = true));
        await b.click(".play-btn");
        await b.waitForFunction(() => BitOnline.role === "guest" && BitOnline.match.state.phase, null, {timeout: 20000});
        await b.waitForTimeout(1000);
        const r = await a.evaluate(() => {
            const ps = BitEngine.world.participants;
            return [ps.length, ps.filter(x => /^\[PLAYER\]/.test(x.name)).length];
        });
        check(r[0] === 10 && r[1] === 2, JSON.stringify(r));
    });

    await test("online", "accounts: sign-up checks the name and passwords; changing the password logs out other devices", async open => {
        let step = "";
        try {
            await accountSteps(open, s => (step = s));
        } catch (e) {
            throw new Error(`${step}: ${e.message}`);
        }
    });

    async function accountSteps(open, at) {
        const user = "ace" + Math.floor(Math.random() * 1e6), pass = "first-pass1", next = "Second-pass2!";
        const text = (p, sel) => p.evaluate(s => (document.querySelector(s) || {}).textContent || "", sel);
        at("sign up form");
        const c = await open({query: q});
        await c.waitForFunction(() => window.BitAccount && window.BitMarket);
        await c.click(".open-account");
        await c.click('.account .set-tab[data-tab="signup"]');
        await c.waitForFunction(() => !document.querySelector(".acct-go").disabled, null, {timeout: 15000});
        await c.fill('.acct-form input[name="user"]', user);
        await c.waitForFunction(u => /^Available/.test(document.querySelector('.acct-hint[data-for="user"]').textContent), user, {timeout: 10000});
        await c.fill('.acct-form input[name="pass"]', pass);
        await c.fill('.acct-form input[name="pass2"]', pass + "x");
        check(/Doesn't match/.test(await text(c, '.acct-hint[data-for="pass2"]')), "mismatch hint");
        check(Number(await c.evaluate(() => document.querySelector(".acct-meter").dataset.score)) >= 2, "strength meter");
        await c.click(".acct-go");
        check(/don't match/.test(await text(c, ".acct-msg.err")) && !(await c.evaluate(() => BitAccount.signedIn())), "signed up with mismatched passwords");
        at("show password");
        // Show password turns both fields into text.
        await c.click(".acct-eye");
        check(await c.evaluate(() => [...document.querySelectorAll(".acct-form input[name^=pass]")].every(i => i.type === "text")), "show password");
        await c.fill('.acct-form input[name="pass2"]', pass);
        await c.click(".acct-go");
        await c.waitForFunction(() => BitAccount.signedIn(), null, {timeout: 10000});
        check(/Account created/.test(await text(c, ".acct-msg.ok")) && /Level \d+/.test(await text(c, ".acct-chips")), "signed-in card");

        at("second device");
        // A second device sees the name is taken, then logs in.
        const d = await open({query: q});
        await d.waitForFunction(() => window.BitAccount);
        await d.click(".open-account");
        await d.click('.account .set-tab[data-tab="signup"]');
        await d.waitForFunction(() => !document.querySelector(".acct-go").disabled, null, {timeout: 15000});
        await d.fill('.acct-form input[name="user"]', user);
        await d.waitForFunction(() => /^Taken/.test(document.querySelector('.acct-hint[data-for="user"]').textContent), null, {timeout: 10000});
        await d.click('.account .set-tab[data-tab="login"]');
        check(/replaces this device's progress/.test(await text(d, ".acct-carry")), "login warns about replacing progress");
        await d.fill('.acct-form input[name="user"]', user);
        await d.fill('.acct-form input[name="pass"]', pass);
        await Promise.all([d.waitForNavigation({timeout: 15000}), d.click(".acct-go")]);
        await d.waitForFunction(() => window.BitAccount && BitAccount.signedIn(), null, {timeout: 15000});

        at("change password");
        // Change the password on the first device: the wrong current one is refused.
        await c.click(".acct-security summary");
        await c.fill('.acct-passwd input[name="old"]', "not-it-at-all");
        await c.fill('.acct-passwd input[name="pass"]', next);
        await c.fill('.acct-passwd input[name="pass2"]', next);
        await c.click(".acct-change");
        await c.waitForFunction(() => /current password isn't right/.test((document.querySelector(".acct-msg.err") || {}).textContent || ""), null, {timeout: 10000});
        await c.fill('.acct-passwd input[name="old"]', pass);
        await c.fill('.acct-passwd input[name="pass"]', next);
        await c.fill('.acct-passwd input[name="pass2"]', next);
        await c.click(".acct-change");
        await c.waitForFunction(() => /Password changed/.test((document.querySelector(".acct-msg.ok") || {}).textContent || ""), null, {timeout: 10000});
        check(await c.evaluate(() => BitAccount.signedIn()), "the device that changed it stays signed in");

        at("other device signed out");
        // The other device is signed out when it comes back, and the old password no longer works.
        await d.reload();
        await d.waitForFunction(() => window.BitAccount && !BitAccount.signedIn(), null, {timeout: 15000});
        await d.click(".open-account");
        await d.waitForFunction(() => !document.querySelector(".acct-go").disabled, null, {timeout: 15000});
        await d.fill('.acct-form input[name="user"]', user);
        await d.fill('.acct-form input[name="pass"]', pass);
        await d.click(".acct-go");
        await d.waitForFunction(() => /Wrong username or password/.test(document.querySelector(".account").textContent), null, {timeout: 10000});
        await d.fill('.acct-form input[name="pass"]', next);
        await Promise.all([d.waitForNavigation({timeout: 15000}), d.click(".acct-go")]);
        await d.waitForFunction(() => window.BitAccount && BitAccount.signedIn(), null, {timeout: 15000});
        check(!c.errors.length && !d.errors.length, c.errors.concat(d.errors).join(" | "));
    }

    await test("online", "accounts: sign up, log in on another device, progress follows", async open => {
        const user = "pilot" + Math.floor(Math.random() * 1e6), pass = "hunter22";
        const a = await open({query: q});
        await a.waitForFunction(() => window.BitAccount && window.BitMarket);
        await a.evaluate(() => BitMarket.setCoins(4321));
        await a.click(".open-account");
        await a.click('.account .set-tab[data-tab="signup"]');
        await a.waitForFunction(() => !document.querySelector(".acct-go").disabled, null, {timeout: 15000});
        await a.fill('.acct-form input[name="user"]', user);
        await a.fill('.acct-form input[name="pass"]', pass);
        await a.fill('.acct-form input[name="pass2"]', pass);
        await a.click(".acct-go");
        await a.waitForFunction(() => BitAccount.signedIn(), null, {timeout: 10000});

        const b = await open({query: q});
        check(await b.evaluate(() => BitMarket.state().coins) === 0, "new device starts at 0 credits");
        await b.click(".open-account");
        await b.waitForFunction(() => !document.querySelector(".acct-go").disabled, null, {timeout: 15000});
        await b.fill('.acct-form input[name="user"]', user);
        await b.fill('.acct-form input[name="pass"]', "wrong-pass");
        await b.click(".acct-go");
        await b.waitForFunction(() => /Wrong username or password/.test(document.querySelector(".account").textContent), null, {timeout: 10000});
        await b.fill('.acct-form input[name="pass"]', pass);
        await Promise.all([b.waitForNavigation({timeout: 15000}), b.click(".acct-go")]);
        await b.waitForFunction(() => window.BitMarket && window.BitAccount, null, {timeout: 15000});
        const got = await b.evaluate(() => ({coins: BitMarket.state().coins, user: BitAccount.user()}));
        check(got.coins === 4321 && got.user === user, "progress didn't follow the account: " + JSON.stringify(got));

        await b.waitForTimeout(1500);
        await b.evaluate(() => (BitMarket.setCoins(5000), BitAccount.saveNow()));
        await b.waitForTimeout(800);
        // The first device doesn't reload by itself: it asks.
        const navs = [];
        a.on("framenavigated", f => f === a.mainFrame() && navs.push(f.url()));
        await a.evaluate(() => BitAccount.saveNow());
        await a.waitForSelector(".acct-newer", {timeout: 15000});
        await a.waitForTimeout(2500);
        check(!navs.length, "the page reloaded by itself");
        await Promise.all([a.waitForNavigation({timeout: 15000}), a.click(".acct-newer-load")]);
        await a.waitForFunction(() => window.BitMarket && window.BitAccount, null, {timeout: 15000});
        check(await a.evaluate(() => BitMarket.state().coins) === 5000, "the first device didn't pick up the newer save");

        // Both pages open on the same account: neither keeps reloading the other.
        const navA = [], navB = [];
        a.on("framenavigated", f => f === a.mainFrame() && navA.push(1));
        b.on("framenavigated", f => f === b.mainFrame() && navB.push(1));
        await b.reload();
        await b.waitForFunction(() => window.BitAccount && BitAccount.signedIn(), null, {timeout: 15000});
        await a.reload();
        await a.waitForFunction(() => window.BitAccount && BitAccount.signedIn(), null, {timeout: 15000});
        navA.length = navB.length = 0;
        await a.evaluate(() => BitAccount.saveNow());
        await b.evaluate(() => BitAccount.saveNow());
        await a.waitForTimeout(4000);
        check(!navA.length && !navB.length, `pages reloaded by themselves: a ${navA.length}, b ${navB.length}`);
    });

    await test("online", "setlevel needs the admin code from the server", async open => {
        const p = await open({query: q});
        const last = () => p.evaluate(() => [...document.querySelectorAll(".con-line")].pop().textContent);
        const help = () => p.evaluate(() => (document.querySelector(".con-out").innerHTML = "", BitConsole.run("help"), document.querySelector(".con-out").textContent));
        const h0 = await help();
        check(/fps/.test(h0) && /ping/.test(h0) && !/setlevel|addcoins|aimbot|adminpanel|unlockall/.test(h0), "help shows admin commands to everyone: " + h0);
        await p.evaluate(() => BitConsole.run("fps"));
        check(/FPS counter on/.test(await last()), "fps needs admin");
        for (const c of ["setlevel 40", "addcoins 500", "unlockall", "aimbot", "adminpanel"]) {
            await p.evaluate(c => BitConsole.run(c), c);
            check(/Admin only/.test(await last()), c + " worked without a code");
        }
        check(await p.evaluate(() => BitMarket.state().coins === 0 && !(window.BitFlightMode && BitFlightMode.aimbot) && !document.querySelector(".admin-panel:not([hidden])")), "an admin command ran without a code");
        await p.evaluate(() => BitConsole.run("admin nope-nope"));
        await p.waitForFunction(() => /Wrong admin code/.test(document.querySelector(".activity-console").textContent), null, {timeout: 15000});
        await p.evaluate(() => BitConsole.run("admin test-admin-code"));
        await p.waitForFunction(() => /unlocked on this device/.test(document.querySelector(".activity-console").textContent), null, {timeout: 15000});
        await p.evaluate(() => BitConsole.run("setlevel 40"));
        await p.waitForFunction(() => BitProgress.levelInfo().level === 40, null, {timeout: 15000});
        const r = await p.evaluate(() => ({coins: BitMarket.state().coins, pass: BitBattlePass.state().xp}));
        check(r.coins === 0 && r.pass === 0, "setlevel paid out: " + JSON.stringify(r));
        const h1 = await help();
        check(/setlevel/.test(h1) && /aimbot/.test(h1) && /adminpanel/.test(h1), "help hides admin commands from an admin: " + h1);
        await p.evaluate(() => BitConsole.run("adminpanel"));
        await p.waitForSelector(".admin-panel:not([hidden])", {timeout: 15000});
        await p.click('.admin-panel .ap-run[data-cmd="addcoins"]');
        await p.waitForFunction(() => BitMarket.state().coins === 10000, null, {timeout: 15000});
        await p.click('.admin-panel .ap-run[data-cmd="aimbot"]');
        await p.waitForFunction(() => window.BitFlightMode && BitFlightMode.aimbot === true, null, {timeout: 15000});
    });

    await test("online", "friends: request, accept, see each other online", async open => {
        const a = await open({query: q, storage: {nickname: "Ann"}}), b = await open({query: q, storage: {nickname: "Ben"}});
        await a.waitForFunction(() => BitSocial.connected(), null, {timeout: 15000});
        await b.waitForFunction(() => BitSocial.connected(), null, {timeout: 15000});
        const code = await b.evaluate(() => BitSocial.code());
        await a.evaluate(c => BitSocial._send({op: "fadd", code: c}), code);
        await b.waitForTimeout(600);
        await b.evaluate(() => BitSocial.openFriends());
        await b.click(".friend-accept");
        await a.waitForFunction(() => BitSocial.friends().some(f => f.name === "Ben"), null, {timeout: 10000});
        await a.click(".open-friends-menu");
        await a.waitForFunction(() => /Ben/.test(document.querySelector(".friends-menu").textContent) && /In the lobby/.test(document.querySelector(".friends-menu").textContent), null, {timeout: 10000});
        const labels = await a.evaluate(() => ["combat", "race", "flightmode", "skyonline", "multiplayer", "room"].map(mode => BitSocial.modeOf({online: true, room: {mode}}).label));
        check(labels.join() === "Combat Mode,3D Ring Race,3D Flight Mode,3D Flight Mode Online,Online Multiplayer,Private Multiplayer Room", labels.join());
    });

    await test("online", "3D Flight Mode Online: two pilots share a sky, hits and kills count", async open => {
        const storage = name => ({nickname: name, progress: JSON.stringify({xp: 999999}), settings: JSON.stringify({dfQuality: "low"})});
        const a = await open({query: q, storage: storage("Ana")}), b = await open({query: q, storage: storage("Bo")});
        for (const p of [a, b]) {
            await p.evaluate(() => {
                document.querySelector('input[value="flightonline"]').checked = true;
                document.querySelector(".play-btn").click();
            });
            await p.waitForFunction(() => window.BitFlightMode.state() && !document.querySelector(".fm-loading"), null, {timeout: 180000});
        }
        await a.waitForFunction(() => BitFlightMode.state().planes.some(x => x.remote && x.name === "Bo" && x.alive), null, {timeout: 15000});
        const maps = await Promise.all([a, b].map(p => p.evaluate(() => BitFlightMode.state().map.id)));
        check(maps[0] === maps[1], "different maps: " + maps);
        const aim = await a.evaluate(() => {
            const p = BitFlightMode.state().player, t = p.pos.clone().addScaledVector(p.forward, 90);
            return {t: [t.x, t.y, t.z], q: [p.quat.x, p.quat.y, p.quat.z, p.quat.w]};
        });
        await b.evaluate(({t, q}) => {
            const p = BitFlightMode.state().player;
            p.pos.set(...t);
            p.quat.set(...q);
            p.health = 15;
        }, aim);
        await a.waitForTimeout(1200);
        await a.evaluate(() => BitFlightMode.state().held.add("fire"));
        await b.waitForFunction(() => BitFlightMode.state().player.deaths === 1, null, {timeout: 10000});
        await a.evaluate(() => BitFlightMode.state().held.delete("fire"));
        await a.waitForFunction(() => BitFlightMode.state().player.kills === 1, null, {timeout: 15000});
        await b.evaluate(() => BitFlightMode.stop());
        await a.waitForFunction(() => !BitFlightMode.state().planes.some(x => x.remote), null, {timeout: 15000});
        check(!a.errors.length && !b.errors.length, a.errors.concat(b.errors).join(" | "));
    });

    await test("online", "events: admin hosts a tournament, code to join, leaving kicks, winner gets the prize", async open => {
        const storage = (name, extra) => Object.assign({nickname: name, progress: JSON.stringify({xp: 999999}), settings: JSON.stringify({dfQuality: "low"})}, extra || {});
        const host = await open({query: q, storage: storage("Host", {adminCode: "test-admin-code"})});
        const a = await open({query: q, storage: storage("Ana")}), b = await open({query: q, storage: storage("Bo")}), c = await open({query: q, storage: storage("Cy")});
        // Only an admin sees the form; players only see the code box.
        check(await a.evaluate(() => (document.querySelector(".open-events").click(), !document.querySelector(".events .ev-form") && !!document.querySelector(".events .ev-join"))), "player sees the host form");
        const nav = await host.evaluate(() => [...document.querySelectorAll(".lobby-nav .nav-tab")].map(t => t.textContent.trim()));
        check(nav.indexOf("Events") === nav.indexOf("Locker") + 1, "Events is not next to Locker: " + nav);
        await host.evaluate(() => {
            document.querySelector(".open-events").click();
            const f = document.querySelector(".events .ev-form");
            f.name.value = "Test Cup";
            f.coins.value = "12345";
            f.plane.value = "f16";
            f.min.value = "2";
            f.max.value = "3";
            f.kills.value = "1";
            f.minutes.value = "5";
            f.querySelector("button[type=submit]").click();
        });
        await host.waitForFunction(() => document.querySelector(".events .ev-code b"), null, {timeout: 15000});
        const code = await host.evaluate(() => document.querySelector(".events .ev-code b").textContent);
        check(/^[A-Z0-9]{6}$/.test(code), "bad code " + code);
        check(await host.evaluate(() => document.querySelector(".ev-start").disabled), "start allowed with nobody in it");
        // A wrong code doesn't get in.
        await a.evaluate(() => BitEvents.join("ZZZZZZ"));
        await a.waitForFunction(() => /No event has that code/.test(document.querySelector(".events .ev-body").textContent), null, {timeout: 10000});
        for (const p of [a, b, c]) await p.evaluate(code => {
            document.querySelector(".open-events").click();
            BitEvents.join(code);
        }, code);
        await host.waitForFunction(() => document.querySelectorAll(".events .ev-players li:not(.ev-empty)").length === 3, null, {timeout: 10000});
        // Leaving the website takes Cy out of the lobby.
        await c.context().close();
        await host.waitForFunction(() => document.querySelectorAll(".events .ev-players li:not(.ev-empty)").length === 2, null, {timeout: 10000});
        const coins0 = await a.evaluate(() => BitMarket.state().coins);
        await host.evaluate(() => document.querySelector(".ev-start").click());
        for (const p of [a, b]) await p.waitForFunction(() => BitFlightMode.state() && BitFlightMode.state().event && !document.querySelector(".fm-loading"), null, {timeout: 180000});
        await a.waitForFunction(() => BitFlightMode.state().planes.some(x => x.remote && x.name === "Bo" && x.alive), null, {timeout: 20000});
        check(await a.evaluate(() => /Test Cup/.test(document.querySelector(".fm-event").textContent) && !!document.querySelector(".fm-ping")), "no event bar or ping");
        const aim = await a.evaluate(() => {
            const p = BitFlightMode.state().player, t = p.pos.clone().addScaledVector(p.forward, 90);
            return {t: [t.x, t.y, t.z], q: [p.quat.x, p.quat.y, p.quat.z, p.quat.w]};
        });
        await b.evaluate(({t, q}) => {
            const p = BitFlightMode.state().player;
            p.pos.set(...t);
            p.quat.set(...q);
            p.health = 15;
        }, aim);
        await a.waitForTimeout(1200);
        await a.evaluate(() => BitFlightMode.state().held.add("fire"));
        await host.waitForFunction(() => /Ana won/.test(document.querySelector(".events .ev-status").textContent), null, {timeout: 15000});
        await a.evaluate(() => BitFlightMode.state().held.delete("fire"));
        const won = await a.evaluate(() => ({coins: BitMarket.state().coins, owns: BitMarket.state().owned.includes("f16")}));
        check(won.coins - coins0 === 12345 && won.owns, "prize not given: " + JSON.stringify(won) + " from " + coins0);
        check(await b.evaluate(() => !BitMarket.state().owned.includes("f16")), "the loser got the prize");
        const ping = await a.evaluate(url => BitFlightMode.pingServer(url), relay.url);
        check(ping > 0 && ping < 2000, "ping " + ping);
    });

    await test("online", "events: the host's copy link opens BitPlanes and joins, or offers to watch once it has started", async open => {
        const storage = (name, extra) => Object.assign({nickname: name, progress: JSON.stringify({xp: 999999}), settings: JSON.stringify({dfQuality: "low"})}, extra || {});
        const host = await open({query: q, storage: storage("Host", {adminCode: "test-admin-code"})});
        await host.evaluate(() => {
            document.querySelector(".open-events").click();
            const f = document.querySelector(".events .ev-form");
            f.name.value = "Link Cup";
            f.querySelector("button[type=submit]").click();
        });
        await host.waitForFunction(() => document.querySelector(".events .ev-copy-link"), null, {timeout: 15000});
        const r = await host.evaluate(async () => {
            const b = document.querySelector(".events .ev-copy-link");
            b.click();
            await new Promise(res => setTimeout(res, 300));
            return {link: b.dataset.code, code: document.querySelector(".events .ev-code b").textContent, label: b.textContent};
        });
        const u = new URL(r.link);
        check(u.searchParams.get("event") === r.code && u.searchParams.get("server") && /Copied|copy/.test(r.label), "link " + JSON.stringify(r));
        const query = u.search + "&direct=off";
        const a = await open({query, storage: storage("Ana")}), b = await open({query, storage: storage("Bo")});
        await host.waitForFunction(() => document.querySelectorAll(".events .ev-players li:not(.ev-empty)").length === 2, null, {timeout: 15000});
        check(await a.evaluate(() => !document.querySelector(".events").hidden && !/event=/.test(location.search)), "the link didn't open the Events tab");
        await host.evaluate(() => document.querySelector(".ev-start").click());
        for (const p of [a, b]) await p.waitForFunction(() => BitFlightMode.state() && BitFlightMode.state().event, null, {timeout: 180000});
        // Too late to join: the same link offers to watch it live.
        const late = await open({query, storage: storage("Cy")});
        await late.waitForFunction(() => /watch it live/.test((document.querySelector(".events .ev-note") || {}).textContent || ""), null, {timeout: 15000});
        await late.evaluate(() => document.querySelector(".ev-note .ev-watch").click());
        await late.waitForFunction(() => BitFlightMode.state() && BitFlightMode.state().spectate, null, {timeout: 180000});
    });

    await test("online", "events: team codes, watching live with a free camera, viewer count, admin deletes mid-match", async open => {
        const storage = (name, extra) => Object.assign({nickname: name, progress: JSON.stringify({xp: 999999}), settings: JSON.stringify({dfQuality: "low"})}, extra || {});
        const host = await open({query: q, storage: storage("Host", {adminCode: "test-admin-code"})});
        const a = await open({query: q, storage: storage("Ana")}), b = await open({query: q, storage: storage("Bo")}), w = await open({query: q, storage: storage("Wes")});
        await host.evaluate(() => {
            document.querySelector(".open-events").click();
            const f = document.querySelector(".events .ev-form");
            f.name.value = "Team Cup";
            f.format.value = "teams";
            f.min.value = "2";
            f.max.value = "4";
            f.kills.value = "5";
            f.coins.value = "5000";
            f.querySelector("button[type=submit]").click();
        });
        await host.waitForFunction(() => document.querySelector(".events .ev-code b"), null, {timeout: 15000});
        const code = await host.evaluate(() => document.querySelector(".events .ev-code b").textContent);
        for (const p of [a, b]) await p.evaluate(code => {
            document.querySelector(".open-events").click();
            BitEvents.join(code);
        }, code);
        // Ana makes a team and gets its team code; Bo has no team and fills the other one.
        await a.waitForFunction(() => document.querySelector(".ev-team-make"), null, {timeout: 10000});
        await a.evaluate(() => {
            const f = document.querySelector(".ev-team-make");
            f.team.value = "Sky Wolves";
            f.querySelector("button").click();
        });
        await a.waitForFunction(() => /^[A-Z0-9]{6}$/.test((document.querySelector(".ev-team .ev-code b") || {}).textContent || ""), null, {timeout: 10000});
        check(await b.evaluate(() => !document.querySelector(".ev-team .ev-code")), "a teammate-to-be sees the team code");
        await host.evaluate(() => document.querySelector(".ev-start").click());
        for (const p of [a, b]) await p.waitForFunction(() => BitFlightMode.state() && BitFlightMode.state().event && !document.querySelector(".fm-loading"), null, {timeout: 180000});
        const teams = await a.evaluate(() => {
            const g = BitFlightMode.state();
            return [g.player.team, ...g.planes.filter(x => x.remote).map(x => x.team)];
        });
        check(teams.join() === "blue,red", "teams in the sky: " + teams);
        // Anyone can watch from Live now, with a camera that follows pilots or flies free.
        await w.evaluate(() => document.querySelector(".open-events").click());
        await w.waitForFunction(() => document.querySelector(".ev-livenow .ev-watch"), null, {timeout: 15000});
        await w.evaluate(() => document.querySelector(".ev-livenow .ev-watch").click());
        await w.waitForFunction(() => BitFlightMode.state() && BitFlightMode.state().spectate && !document.querySelector(".fm-loading"), null, {timeout: 180000});
        await w.waitForFunction(() => BitFlightMode.state().planes.filter(x => x.remote && x.alive).length === 2, null, {timeout: 20000});
        check(await w.evaluate(() => /Following/.test(document.querySelector(".fm-spec").textContent) && !BitFlightMode.state().player.alive), "not following a pilot");
        // Hold W until the free camera has flown 20 m (slow machines draw few frames a second).
        await w.evaluate(async () => {
            const g = BitFlightMode.state();
            window.dispatchEvent(new KeyboardEvent("keydown", {code: "KeyF", bubbles: true}));
            await new Promise(r => setTimeout(r, 300));
            window.specFrom = g.camera.position.clone();
            window.dispatchEvent(new KeyboardEvent("keydown", {code: "KeyW", bubbles: true}));
        });
        const flew = await w.waitForFunction(() => BitFlightMode.state().camera.position.distanceTo(window.specFrom) > 20, null, {timeout: 30000}).then(() => true, () => false);
        const moved = await w.evaluate(() => {
            const g = BitFlightMode.state();
            window.dispatchEvent(new KeyboardEvent("keyup", {code: "KeyW", bubbles: true}));
            return {free: g.spectate.free && /Free camera/.test(document.querySelector(".fm-spec").textContent), d: g.camera.position.distanceTo(window.specFrom)};
        });
        check(flew && moved.free, "free camera: " + JSON.stringify(moved));
        await a.waitForFunction(() => {
            const v = document.querySelector(".fm-viewers");
            return v && !v.hidden && /1 watching/.test(v.textContent);
        }, null, {timeout: 10000});
        // The admin deletes it mid-match: everyone is sent back, nobody gets the prize.
        const coins0 = await a.evaluate(() => BitMarket.state().coins);
        await host.evaluate(() => {
            window.confirm = () => true;
            document.querySelector(".ev-delete").click();
        });
        for (const p of [a, b, w]) await p.waitForFunction(() => !BitFlightMode.state() && /deleted/.test((document.querySelector(".events .ev-note") || {}).textContent || ""), null, {timeout: 15000});
        check(await a.evaluate(c => BitMarket.state().coins === c, coins0), "a prize after deleting");
        check(await host.evaluate(() => /Event deleted/.test(document.querySelector(".events .ev-note").textContent) && !document.querySelector(".ev-card")), "host still sees the event");
    });

    await test("online", "events: a bracket of 1v1 duels with a bye, round 2 starts by itself, the knocked-out pilot watches the final", async open => {
        let step = "start";
        const at = s => (step = s);
        try {
            await bracketSteps(open, at);
        } catch (e) {
            throw new Error(`${step}: ${e.message}`);
        }
    });

    async function bracketSteps(open, at) {
        const storage = (name, extra) => Object.assign({nickname: name, progress: JSON.stringify({xp: 999999}), settings: JSON.stringify({dfQuality: "low"})}, extra || {});
        const host = await open({query: q, storage: storage("Host", {adminCode: "test-admin-code"})});
        const P = [await open({query: q, storage: storage("P1")}), await open({query: q, storage: storage("P2")}), await open({query: q, storage: storage("P3")})];
        await host.evaluate(() => {
            document.querySelector(".open-events").click();
            const f = document.querySelector(".events .ev-form");
            f.name.value = "Duel Night";
            f.format.value = "bracket";
            f.coins.value = "777";
            f.kills.value = "1";
            f.minutes.value = "3";
            f.querySelector("button[type=submit]").click();
        });
        await host.waitForFunction(() => document.querySelector(".events .ev-code b"), null, {timeout: 15000});
        const code = await host.evaluate(() => document.querySelector(".events .ev-code b").textContent);
        for (const p of P) await p.evaluate(code => {
            document.querySelector(".open-events").click();
            BitEvents.join(code);
        }, code);
        await host.waitForFunction(() => document.querySelectorAll(".events .ev-players li:not(.ev-empty)").length === 3, null, {timeout: 10000});
        await host.evaluate(() => document.querySelector(".ev-start").click());
        await host.waitForFunction(() => document.querySelectorAll(".ev-bracket .ev-duel").length === 2 && document.querySelector(".ev-duel.bye"), null, {timeout: 10000});
        await P[0].waitForTimeout(1500);
        const flying = [];
        for (const p of P) if (await p.evaluate(() => !!(BitFlightMode.state() || document.querySelector(".fm-loading")))) flying.push(p);
        check(flying.length === 2, "pilots in the first duel: " + flying.length);
        const bye = P.find(p => !flying.includes(p)), [x, y] = flying;
        const shootDown = async (shooter, target) => {
            await shooter.waitForFunction(() => BitFlightMode.state() && BitFlightMode.state().planes.some(q => q.remote && q.alive), null, {timeout: 30000});
            await target.waitForFunction(() => BitFlightMode.state() && BitFlightMode.state().planes.some(q => q.remote && q.alive), null, {timeout: 30000});
            const aim = await shooter.evaluate(() => {
                const p = BitFlightMode.state().player, t = p.pos.clone().addScaledVector(p.forward, 90);
                return {t: [t.x, t.y, t.z], q: [p.quat.x, p.quat.y, p.quat.z, p.quat.w]};
            });
            await target.evaluate(({t, q}) => {
                const p = BitFlightMode.state().player;
                p.pos.set(...t);
                p.quat.set(...q);
                p.health = 15;
            }, aim);
            await shooter.waitForTimeout(1200);
            await shooter.evaluate(() => BitFlightMode.state().held.add("fire"));
        };
        at("round 1 loading");
        for (const p of flying) await p.waitForFunction(() => BitFlightMode.state() && !document.querySelector(".fm-loading"), null, {timeout: 180000});
        at("round 1 duel");
        await shootDown(x, y);
        await x.waitForFunction(() => /won the duel/.test(document.querySelector(".fm-msg").textContent), null, {timeout: 15000});
        await y.waitForFunction(() => /out of the bracket/.test(document.querySelector(".fm-msg").textContent), null, {timeout: 15000});
        at("back to events");
        // Both go back to the Events tab, still in the event.
        for (const p of [x, y]) await p.waitForFunction(() => !BitFlightMode.state() && !document.querySelector(".events").hidden && document.querySelector(".ev-bracket"), null, {timeout: 15000});
        check(await y.evaluate(() => /you're out/.test(document.querySelector(".ev-status").textContent)), "loser's status");
        at("round 2 loading");
        // Round 2: the duel winner against the pilot who had a bye, by itself.
        for (const p of [x, bye]) await p.waitForFunction(() => BitFlightMode.state() && BitFlightMode.state().event && !document.querySelector(".fm-loading"), null, {timeout: 180000});
        check(await bye.evaluate(() => /Round 2/.test(document.querySelector(".fm-event").textContent)), "round 2 bar");
        at("watch button");
        await y.waitForFunction(() => document.querySelector(".ev-bracket .ev-duel.live .ev-watch"), null, {timeout: 10000});
        await y.evaluate(() => document.querySelector(".ev-bracket .ev-duel.live .ev-watch").click());
        at("spectate loading");
        await y.waitForFunction(() => BitFlightMode.state() && BitFlightMode.state().spectate && !document.querySelector(".fm-loading"), null, {timeout: 180000});
        const coins0 = await bye.evaluate(() => BitMarket.state().coins);
        at("final duel");
        await shootDown(bye, x);
        await host.waitForFunction(() => /won/.test(document.querySelector(".events .ev-status").textContent), null, {timeout: 15000});
        await y.waitForFunction(() => /won Duel Night/.test(document.querySelector(".fm-msg").textContent), null, {timeout: 10000});
        check(await bye.evaluate(c => BitMarket.state().coins - c === 777, coins0), "bracket winner's prize");
        check(await x.evaluate(() => !document.querySelector(".fm-msg") || !/You won Duel Night/.test(document.querySelector(".fm-msg").textContent)), "the finalist who lost was told they won");
    }

    await test("online", "regions: detected from the time zone, region and subregion can be changed in Settings", async open => {
        const p = await open({query: q});
        const r = await p.evaluate(async () => {
            const D = BitFlightMode, names = D.regions().regions.map(x => x.name);
            const found = D.detectArea();
            BitSettings.show("general");
            const reg = document.querySelector('select[data-setting="skyRegion"]'), sub = document.querySelector('select[data-setting="skySubregion"]');
            const autoOff = sub.disabled;
            reg.value = "eu";
            reg.dispatchEvent(new Event("input", {bubbles: true}));
            const sub2 = document.querySelector('select[data-setting="skySubregion"]');
            const subs = [...sub2.options].map(o => o.textContent);
            sub2.value = "uk";
            sub2.dispatchEvent(new Event("input", {bubbles: true}));
            const area = D.skyArea(), server = await D.pickSkyServer();
            return {names, found: !!found && !!found.server, autoOff, subs, area: area.sub.id, auto: area.auto, server: server && server.url,
                note: document.querySelector(".sky-area").textContent};
        });
        check(r.names.join() === "North America,Europe,Oceania,Brazil,Asia,Middle East", "regions " + r.names);
        check(r.found && r.autoOff, "detection / automatic subregion: " + JSON.stringify(r));
        check(r.subs.some(t => /United Kingdom/.test(t)) && r.subs.some(t => /Germany/.test(t)) && r.subs.some(t => /France/.test(t)), "subregions " + r.subs);
        check(r.area === "uk" && !r.auto && r.server === relay.url && /United Kingdom/.test(r.note), JSON.stringify(r));
    });
}


const files = await staticServer();
base = `http://127.0.0.1:${files.address().port}/`;
relay = await relayServer();
browser = await chromium.launch({args: GL});
console.log("BitPlanes tests\n");
try {
    await run();
} finally {
    await browser.close();
    files.close();
    if (relay) relay.proc.kill();
}
const failed = results.filter(r => !r.ok);
console.log(`\n${results.length - failed.length} passed, ${failed.length} failed`);
process.exit(failed.length ? 1 : 0);
