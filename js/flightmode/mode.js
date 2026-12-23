(function () {
    const D = window.BitFlightMode = window.BitFlightMode || {};
    const COINS_PER_KILL = 50;
    const MATCH_S = 600;
    const PLAYER_RESPAWN = 5, AI_RESPAWN = 6;
    const CALLSIGNS = ["Viper", "Maverick", "Ghost", "Hawk", "Falcon", "Jester", "Iceman", "Phoenix", "Rooster", "Cyclone",
        "Raven", "Blaze", "Talon", "Nomad", "Vandal", "Wraith", "Kestrel", "Saber", "Rogue", "Banshee", "Reaper", "Hollywood",
        "Merlin", "Goose", "Slider", "Cougar", "Payback", "Fanboy", "Bob", "Coyote", "Warlock", "Hangman", "Spectre", "Odin"];
    const SKILL = {easy: [0.3, 0.5], normal: [0.5, 0.72], hard: [0.72, 0.9], ace: [0.88, 1]};
    const HEAVY = ["mg151", "type99", "shvak", "hispano", "gsh23", "gsh301", "m61", "gau22", "gau8"];

    let fight = null, joining = false;
    const esc = s => String(s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));


    function loadThree() {
        if (window.THREE) return Promise.resolve(window.THREE);
        return new Promise((resolve, reject) => {
            const s = document.createElement("script");
            s.src = (window.BitBase || "") + "js/vendor/three.min.js";
            s.onload = () => (window.THREE ? resolve(window.THREE) : reject(new Error("three.js didn't load")));
            s.onerror = () => reject(new Error("Couldn't load the 3D engine. Check your connection."));
            document.head.appendChild(s);
        });
    }

    function status(text) {
        const el = document.querySelector(".online-status");
        if (el) el.textContent = text;
    }

    function stats() {
        return window.BitStatistics && window.BitStatistics.get();
    }

    function setting(k) {
        return window.BitSettings ? window.BitSettings.get(k) : undefined;
    }


    function gunOf(planeId) {
        const prof = window.BitSoundProfiles && window.BitSoundProfiles[planeId];
        return (prof && prof.gun) || "vickers";
    }

    function makePlane(scene, p, color, name, opts) {
        const gun = gunOf(p.id);
        const l = opts.loadout || {thrust: p.thrust, turn: p.turn, reload: p.reload, bulletSpeed: p.bulletSpeed || 1, life: p.life, ammo: p.ammo, missiles: p.missiles, flares: p.flares || 0};
        const a = new D.Aircraft(scene, {
            name, label: p.name, color, shape: p.skin || "", planeId: p.id, isPlayer: !!opts.isPlayer, team: opts.team || null,
            pattern: opts.pattern || "", number: String(10 + Math.floor(Math.random() * 89)),
            stats: Object.assign({}, l, opts.extra || {}), gun, smartMissiles: !!p.smartMissiles,
        });
        a.heavyGun = HEAVY.includes(gun);
        return a;
    }

    function pickPlane(pool, shape) {
        const same = pool.filter(p => (p.skin || "") === shape);
        const list = same.length && Math.random() < 0.65 ? same : pool;
        return list[Math.floor(Math.random() * list.length)];
    }


    const UNLOCK_LEVEL = 10;

    function access() {
        const P = window.BitProgress, shop = window.BitMarket;
        const level = P ? P.levelInfo().level : 1;
        const owned = shop ? shop.state().owned : [];
        const special = shop ? shop.planes.filter(p => (p.special || p.exclusive) && owned.includes(p.id)) : [];
        const cheapest = shop ? shop.planes.filter(p => p.special || p.exclusive).sort((a, b) => a.price - b.price)[0] : null;
        return {ok: level >= UNLOCK_LEVEL || special.length > 0, level, need: UNLOCK_LEVEL, special, cheapest};
    }

    function showLocked(a) {
        const el = document.createElement("div");
        el.className = "fm-overlay fm-locked";
        const P = window.BitProgress, info = P ? P.levelInfo() : {frac: 0};
        const coins = window.BitMarket ? window.BitMarket.state().coins : 0;
        el.innerHTML = `<div class="fm-overlay-box fm-lock-box">
            <div class="fm-overlay-head"><h2>🔒 3D Flight Mode <span class="beta-tag">Beta</span></h2><button type="button" class="fm-x" aria-label="Close">×</button></div>
            <p class="fm-lock-lead">3D Flight Mode is for experienced pilots. Unlock it either way:</p>
            <div class="fm-lock-ways">
                <div class="fm-lock-way"><b>⭐ Reach level ${a.need}</b>
                    <span>You're level ${a.level}${a.level < a.need ? ` · ${a.need - a.level} to go` : ""}</span>
                    <div class="fm-lock-bar"><i style="width: ${Math.min(100, ((a.level - 1 + (info.frac || 0)) / (a.need - 1)) * 100)}%"></i></div>
                    <small>XP comes from eliminations, sessions and quests in BitPlanes.</small></div>
                <div class="fm-lock-way"><b>✈ Own a special plane</b>
                    <span>The jets with a black border in the Aircraft Market${a.cheapest ? `, from the ${a.cheapest.name} (${a.cheapest.price.toLocaleString()} credits)` : ""}.</span>
                    <small>You have ${coins.toLocaleString()} credits.</small>
                    <button type="button" class="pill fm-lock-market">Open the Aircraft Market</button></div>
            </div>
        </div>`;
        document.body.appendChild(el);
        const close = () => {
            el.remove();
            document.removeEventListener("keydown", onKey, true);
        };
        const onKey = ev => {
            if (ev.key === "Escape") {
                ev.stopImmediatePropagation();
                close();
            }
        };
        document.addEventListener("keydown", onKey, true);
        el.addEventListener("click", ev => {
            if (ev.target === el || ev.target.closest(".fm-x")) close();
            if (ev.target.closest(".fm-lock-market")) {
                close();
                if (window.BitOpenMarket) window.BitOpenMarket();
            }
        });
    }

    function open(kind) {
        if (fight || joining) return;
        const a = access();
        if (!a.ok) return showLocked(a);
        if (kind === "online") return openOnline();
        start(["race", "survival", "free"].includes(kind) ? Object.assign(D.pickSetup(), {mode: kind, size: 0}) : D.pickSetup());
    }

    async function openOnline() {
        if (!D.skyConnect) return;
        joining = true;
        status("Finding the closest online server…");
        const setup = D.pickSetup();
        let conn;
        try {
            const region = D.pickSkyServer ? await D.pickSkyServer() : null;
            status(`Finding an online sky${region && region.name !== "Main" ? ` (${region.name}${region.ping ? ` · ${region.ping} ms` : ""})` : ""}…`);
            conn = await D.skyConnect(pilotInfo(setup), region ? {url: region.url, region} : {});
        } catch (e) {
            joining = false;
            return status(e.message);
        }
        joining = false;
        start(Object.assign(setup, {mode: "online", size: 0, map: conn.map || setup.map, sky: conn.weather || setup.sky, conn}));
    }

    function pilotInfo(setup) {
        const shop = window.BitMarket, sel = shop.selected(), S = window.BitCustomization;
        return {map: setup.map, weather: setup.sky, name: cleanName(), plane: sel.id, color: shop.colorOf(sel),
            pattern: shop.patternOf(sel) || "", pilot: S ? S.selected().id : "", level: window.BitProgress ? window.BitProgress.levelInfo().badge : 1};
    }

    // Events: fly a tournament match in its private sky, or watch one (opts.watch), over
    // the events connection (ws). other(m) gets the event's own messages; left(why) runs
    // when the flight ends ("stop" or "lost"). The connection stays open afterwards
    // (opts.restore hands it back), because a tournament can have more matches.
    async function startEvent(ev, ws, other, left, opts = {}) {
        if (joining) return false;
        if (fight) stop();
        joining = true;
        status(opts.watch ? `Watching ${ev.name}…` : `Joining ${ev.name}…`);
        const setup = D.pickSetup();
        let conn;
        try {
            conn = await D.skyConnect(pilotInfo(setup), {ws, other, restore: opts.restore, match: opts.match,
                event: opts.watch ? null : ev.id, watch: opts.watch ? ev.id : null});
        } catch (e) {
            joining = false;
            status(e.message);
            return false;
        }
        joining = false;
        await start(Object.assign(setup, {mode: "online", size: 0, map: conn.map || setup.map, sky: conn.weather || setup.sky, conn, event: ev,
            onLeave: left, spectate: !!opts.watch, team: opts.team || "", match: opts.match}));
        return true;
    }

    // The tournament bar at the top of the screen: time left, the target and the leaders
    // (team scores in team events, the duel in brackets), and how many are watching.
    function eventUpdate(ev) {
        const g = fight;
        if (!g || !g.eventBar || !ev) return;
        g.event = Object.assign({}, g.event, ev);
        const mm = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
        const list = (Array.isArray(ev.players) ? ev.players : []).filter(p => !p.left), me = list.find(p => p.id === ev.you), lead = list[0];
        const teamOf = id => (ev.teams || []).find(t => t.id === id);
        let html;
        if (ev.format === "bracket") {
            const m = (ev.matches || []).find(x => x.n === g.matchN) || {};
            const side = x => x ? `<span class="fm-n ${x.id === ev.you ? "blue" : "red"}">${esc(x.name)}</span> ${x.score}` : "";
            html = `<b>🏆 ${esc(ev.name)}</b><span>Round ${m.round || ev.round} · first to ${ev.kills}${m.sudden ? " · <em>sudden death</em>" : ""}${m.left != null ? " · " + mm(m.left) + " left" : ""}</span>
                <span>${side(m.a)} – ${side(m.b)}</span>`;
        } else if (Array.isArray(ev.teams) && ev.teams.length) {
            const t = ev.teams.map(x => `<span class="fm-n ${x.id}">${esc(x.name)} ${x.kills}</span>`).join(" · ");
            const mine = me && teamOf(me.team);
            html = `<b>🏆 ${esc(ev.name)}</b><span>Team kills · first to ${ev.kills}${ev.left != null ? " · " + mm(ev.left) + " left" : ""}</span><span>${t}${mine ? ` · you: ${esc(mine.name)}` : ""}</span>`;
        } else {
            html = `<b>🏆 ${esc(ev.name)}</b><span>First to ${ev.kills} · ${ev.left != null ? mm(ev.left) + " left" : ""}</span>
            <span>${lead ? `Leader: ${esc(lead.name)} ${lead.kills}` : ""}${me ? ` · You: ${me.kills}` : ""} · ${list.length} pilots</span>`;
        }
        if (g.eventHtml !== html) g.eventBar.innerHTML = g.eventHtml = html;
        if (g.viewersEl) {
            g.viewersEl.hidden = !(ev.viewers > 0);
            g.viewersEl.innerHTML = `👁 <b>${Number(ev.viewers) || 0}</b> watching live`;
        }
        if (ev.state === "done" && !g.eventDone) {
            g.eventDone = true;
            const won = ev.winner && ((ev.winner.id && ev.winner.id === ev.you) || (ev.winner.team && me && me.team === ev.winner.team));
            const what = ev.winner && ev.winner.team ? `Team ${esc(ev.winner.name)} won` : ev.winner ? `${esc(ev.winner.name)} won` : "";
            g.hud.message(ev.winner
                ? (won ? `<b>🏆 You won ${esc(ev.name)}!</b><br>Your prize is in your account.` : `<b>${what} ${esc(ev.name)}</b><br>${ev.winner.kills} kills.`)
                : `<b>${esc(ev.name)} is over</b><br>${ev.why === "cancelled" ? "The admin ended it." : "Nobody scored, so there's no winner."}`, 8000);
            setTimeout(() => fight === g && stop(), 8000);
        }
    }

    // A message from the events panel (a duel is over, the event was deleted...), and
    // leaving the flight after a moment.
    function eventNotice(html, ms) {
        const g = fight;
        if (!g || g.eventDone) return;
        g.eventDone = true;
        g.hud.message(html, ms || 5000);
        setTimeout(() => fight === g && stop(), ms || 5000);
    }

    function netHooks() {
        return {
            add(id, info) {
                const g = fight, shop = window.BitMarket;
                const def = shop.planes.find(p => p.id === info.plane) || shop.planes[0];
                const e = makePlane(g.scene, def, info.color || def.color, info.name || "Pilot", {pattern: info.pattern || "", team: info.team || null});
                const S = window.BitCustomization, skin = S && S.list.find(x => x.id === info.pilot);
                e.setPilot(skin || null);
                e.pilotLevel = info.level || 1;
                e.hide();
                g.others.push(e);
                g.planes.push(e);
                g.hud.feed(`<span class="fm-n ${e.team || "red"}">${esc(e.name)}</span> joined the sky`);
                return e;
            },
            remove(p) {
                const g = fight;
                if (!g) return;
                p.hide();
                g.scene.remove(p.mesh);
                g.others = g.others.filter(x => x !== p);
                g.planes = g.planes.filter(x => x !== p);
                if (g.lock.target === p) [g.lock.target, g.lock.progress] = [null, 0];
                if (g.killcam && g.killcam.target === p) g.killcam = null;
                g.hud.feed(`<span class="fm-n red">${esc(p.name)}</span> left the sky`);
            },
            canRespawn: p => !p.diedAt || performance.now() - p.diedAt > 1200,
            respawn(p, pos) {
                p.spawn(pos, pos.clone().add(new fight.THREE.Vector3(0, 0, -1)));
            },
            event(p, e) {
                const g = fight;
                if (!g || typeof e.ev !== "string") return;
                const who = id => (id && id === g.net.id ? g.player : g.net.byId(id));
                if (e.ev === "m" && p.alive) {
                    p.missiles = Math.max(1, p.missiles);
                    launch(p, who(e.tg));
                } else if (e.ev === "fl" && p.alive) {
                    p.flares = Math.max(1, p.flares);
                    dropFlares(p);
                } else if (e.ev === "hit" && g.player.alive && p.alive) {
                    onHit(p, g.player, Math.max(0, Math.min(80, Number(e.dmg) || 0)), e.k === "missile" ? "missile" : "gun", null, true);
                } else if (e.ev === "chat" && CHATS[e.i] && g.time - (p.chatAt || -9) > 1) {
                    p.chatAt = g.time;
                    g.hud.feed(`<span class="fm-n red">${esc(p.name)}</span>: ${CHATS[e.i]}`);
                } else if (e.ev === "lk" && g.player.alive) {
                    g.player.lockedBy = p;
                    g.player.lockedAt = g.time;
                } else if (e.ev === "dead" && p.alive) {
                    p.diedAt = performance.now();
                    destroy(p, who(e.by), ["gun", "missile", "crash", "collision", "eject"].includes(e.how) ? e.how : "crash", who(e.col) || undefined);
                }
            },
            lost() {
                const g = fight;
                if (!g) return;
                for (const p of g.planes.filter(x => x.remote)) this.remove(p);
                g.net = null;
                if (g.onLeave) {
                    g.onLeave("lost");
                    g.onLeave = null;
                }
                if (g.event) g.hud.message("<b>Lost the connection to the event.</b><br>You're out of this tournament. Leave from the menu (Esc).", 8000);
                else g.hud.message("<b>Lost the connection to the online sky.</b><br>You can keep flying here alone, or leave from the menu (Esc) and join again.", 8000);
            },
        };
    }

    async function start(setup) {
        if (fight) return;
        setup = Object.assign({map: "alpine", sky: "", mode: "team", size: 6, difficulty: "normal"}, setup || {});
        status("Loading 3D Flight Mode…");
        let THREE;
        try {
            [THREE] = await Promise.all([loadThree(), D.loadErosion ? D.loadErosion() : null, D.loadFlight ? D.loadFlight() : null]);
        } catch (e) {
            return status(e.message);
        }
        D.THREE = THREE;
        const root = document.createElement("div");
        root.className = "fm-root";
        const loading = document.createElement("div");
        loading.className = "fm-loading";
        const map = D.MAPS.find(m => m.id === setup.map) || D.MAPS[0];
        loading.innerHTML = `<div><span>${map.icon}</span><h2>${map.name}</h2><p>Building the world…</p></div>`;
        root.appendChild(loading);
        document.body.appendChild(root);
        await new Promise(r => setTimeout(r, 30));
        const quality = setting("dfQuality") || "high";
        const fancy = quality === "high" || quality === "ultra";
        if (THREE.ColorManagement) THREE.ColorManagement.legacyMode = false;
        let renderer;
        try {
            renderer = new THREE.WebGLRenderer({antialias: quality === "medium", powerPreference: "high-performance"});
        } catch (e) {
            root.remove();
            return status("Your browser or computer can't show 3D graphics (WebGL is off).");
        }
        status("");
        const dpr = window.devicePixelRatio || 1;
        const maxRatio = {low: Math.min(1, dpr) * 0.75, medium: Math.min(dpr, 1), high: Math.min(dpr, 1.5), ultra: Math.min(dpr, 2)}[quality] || 1;
        renderer.setPixelRatio(maxRatio);
        renderer.outputEncoding = THREE.sRGBEncoding;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.05;
        const hdr = fancy && renderer.capabilities.isWebGL2;
        if (fancy) {
            renderer.shadowMap.enabled = true;
            renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        }
        D.pbr = fancy;
        if (D.resetModelCache) D.resetModelCache();
        D.shadows = fancy;
        D.glow = hdr ? 4 : 1;
        root.appendChild(renderer.domElement);
        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(setting("dfFov") || 72, 1, 0.5, quality === "ultra" ? 38000 : 32000);
        const world = D.makeWorld(THREE, scene, map, {quality, sky: setup.sky || map.sky, renderer, hdr});
        const sky = D.SKIES[setup.sky || map.sky] || D.SKIES.day;
        const post = hdr ? D.makePost(THREE, renderer, {samples: quality === "ultra" ? 8 : 4, exposure: sky.stars ? 1.3 : 0.82, bloom: quality === "ultra" ? 0.95 : 0.8}) : null;
        const hud = D.makeHud(root);

        const shop = window.BitMarket;
        const selected = shop.selected();
        const lvl = id => shop.level(id);
        const extra = {boost: lvl("boost"), seeker: lvl("seeker"), radar: lvl("radar"), airframe: lvl("airframe"),
            rapidfire: lvl("rapidfire"), cooling: lvl("cooling"), gunmastery: lvl("gunmastery"), plating: lvl("plating"), rounds: lvl("rounds"), warhead: lvl("warhead"), guidance: lvl("guidance"), decoys: lvl("decoys"), gsuit: lvl("gsuit"), extinguisher: lvl("extinguisher")};
        const teams = setup.mode === "team";
        const player = makePlane(scene, selected, shop.colorOf(selected), cleanName(), {isPlayer: true, team: teams ? "blue" : setup.team || null, loadout: shop.loadout(), extra, pattern: shop.patternOf(selected)});
        player.setPilot(window.BitCustomization ? window.BitCustomization.selected() : null);
        // Bots never fly exclusive planes or planes with smart missiles (F-22, F-35).
        const pool = shop.planes.filter(p => !p.exclusive && !p.smartMissiles);
        const names = CALLSIGNS.slice().sort(() => Math.random() - 0.5);
        const [lo, hi] = SKILL[setup.difficulty] || SKILL.normal;
        // Bots wear shop pilots only: never Battle Pass (season) or admin suits.
        const skins = window.BitCustomization ? window.BitCustomization.list.filter(s => !s.season && !s.admin && !/season|pass/.test(s.rarity || "")) : [];
        const others = [];
        let botN = 0;
        const makeBot = (team, skill) => {
            const k = botN++;
            const p = pickPlane(pool, selected.skin || "");
            const e = makePlane(scene, p, p.color, names[k % names.length], {team, pattern: Math.random() < 0.3 ? ["camo", "tiger", "checkers"][k % 3] : ""});
            e.pilot = D.makePilot(THREE, e, skill === undefined ? lo + Math.random() * (hi - lo) : skill);
            e.setPilot(skins.length ? skins[Math.floor(Math.random() * skins.length)] : null);
            return e;
        };
        const count = teams ? setup.size * 2 - 1 : setup.size - 1;
        for (let k = 0; k < count; k++) others.push(makeBot(teams ? (k < setup.size - 1 ? "blue" : "red") : null));
        const planes = [player, ...others];

        const g = fight = {
            THREE, renderer, post, scene, camera, world, hud, root, player, others, planes, setup, map,
            keys: new Set(), held: new Set(), paused: false, time: 0, coins: 0, last: performance.now(), raf: 0,
            respawnAt: new Map(), lock: {target: null, progress: 0}, audio: D.makeAudio(), lastEnemyGun: new Map(),
            view: setting("dfView") === "cockpit" ? "cockpit" : "chase", look: {yaw: 0, pitch: 0}, stick: {x: 0, y: 0},
            shake: 0, chutes: [], camQuat: new THREE.Quaternion(), camPos: new THREE.Vector3(), camInit: false,
            match: {teams, goal: teams ? Math.max(15, setup.size * 4) : 15, timeLeft: MATCH_S, blue: 0, red: 0, over: false},
            area: world.size * 0.42, repairCd: 0, lastKills: [], blackout: 0, frame: 0, quality,
        };
        g.makeBot = makeBot;
        if (setup.mode === "survival") {
            g.survival = {wave: 0, lives: 3, nextAt: 4, best: survivalBest()};
            Object.assign(g.match, {goal: Infinity, timeLeft: Infinity});
            root.classList.add("fm-survival");
        } else if (setup.mode === "free") {
            g.free = true;
            g.area = world.size * 0.48;
            Object.assign(g.match, {goal: Infinity, timeLeft: Infinity, label: "Free Flight · explore at your own pace"});
            root.classList.add("fm-free");
        }
        g.combat = D.makeCombat(THREE, scene, world, {
            hit: onHit, flareSave,
            boom: (pos, scale) => {
                g.audio.boom(pos, scale, camera.position);
                const d = pos.distanceTo(camera.position);
                if (d < 600) g.shake = Math.max(g.shake, (1 - d / 600) * 1.4 * scale);
            },
        }, {quality});

        if (setup.mode === "race" && D.makeRace) {
            g.race = D.makeRace(THREE, scene, world, map.id);
            root.classList.add("fm-racing");
            g.raceEl = document.createElement("div");
            g.raceEl.className = "fm-race";
            root.appendChild(g.raceEl);
        }
        planes.forEach(p => (setup.spectate && p === player) || spawn(p));
        if (setup.spectate) player.hide();
        if (setup.mode === "online" && setup.conn && D.makeSkyLink) {
            g.online = true;
            Object.assign(g.match, {goal: Infinity, timeLeft: Infinity});
            root.classList.add("fm-online");
            const conn = setup.conn;
            delete setup.conn;
            g.net = D.makeSkyLink(THREE, conn, netHooks());
            g.onLeave = setup.onLeave || null;
            if (setup.event) {
                g.event = setup.event;
                g.matchN = setup.match;
                root.classList.add("fm-in-event");
                g.eventBar = document.createElement("div");
                g.eventBar.className = "fm-event";
                root.appendChild(g.eventBar);
                g.viewersEl = document.createElement("div");
                g.viewersEl.className = "fm-viewers";
                g.viewersEl.hidden = true;
                root.appendChild(g.viewersEl);
                if (setup.spectate) {
                    // Spectating: no plane of our own, a camera that follows pilots or flies free.
                    g.spectate = {free: false, target: null, keys: new Set(), yaw: 0, pitch: 0, zoom: 1, speed: 160,
                        pos: new THREE.Vector3(0, 900, 1200), q: new THREE.Quaternion(), camInit: false, drag: null};
                    root.classList.add("fm-spectate");
                    g.specEl = document.createElement("div");
                    g.specEl.className = "fm-spec";
                    root.appendChild(g.specEl);
                    g.specEl.addEventListener("click", ev => {
                        const b = ev.target.closest("button");
                        if (!b) return;
                        if (b.dataset.do === "free") specFree(!g.spectate.free);
                        else if (b.dataset.do === "next") specNext(1);
                        else if (b.dataset.do === "prev") specNext(-1);
                        else if (b.dataset.do === "leave") stop();
                        else if (b.dataset.do === "delete" && window.BitEvents && window.BitEvents.deleteEvent) window.BitEvents.deleteEvent();
                    });
                }
                eventUpdate(setup.event);
            }
            // Ping readout, so players can see their connection.
            g.pingEl = document.createElement("div");
            g.pingEl.className = "fm-ping";
            root.appendChild(g.pingEl);
            g.pingTimer = setInterval(() => {
                const n = g.net, ms = n && Math.round(n.rtt || 0);
                g.pingEl.textContent = n ? `${n.region && n.region.name !== "Main" ? n.region.name + " · " : ""}${ms ? ms + " ms" : "…"}` : "offline";
                g.pingEl.className = "fm-ping" + (ms > 180 ? " bad" : ms > 100 ? " ok" : "");
            }, 1000);
        }

        const st = stats();
        if (st) {
            st.matches++;
            st.dfMatches++;
            st.dfMaps[map.id] = 1;
        }

        bindInput();
        g.maxRatio = maxRatio;
        g.ratio = maxRatio;
        g.fps = {frames: 0, time: 0, value: 60, slow: 0, fast: 0};
        g.onResize = () => {
            renderer.setPixelRatio(g.ratio);
            renderer.setSize(window.innerWidth, window.innerHeight);
            if (post) post.setSize(window.innerWidth, window.innerHeight);
            camera.aspect = window.innerWidth / window.innerHeight;
            camera.updateProjectionMatrix();
        };
        window.addEventListener("resize", g.onResize);
        g.onResize();
        hud.onResume(() => setPaused(false));
        hud.onLeave(stop);
        hud.onSettings(() => window.BitSettings && window.BitSettings.show("general"));
        g.offSettings = window.BitSettings && window.BitSettings.onChange(applySettings);
        applySettings();
        loading.remove();
        if (g.spectate) {
            hud.message(`<b>👁 Watching ${esc(g.event.name)} live</b><br>Follow a pilot or fly a free camera. Nobody can see or hit you.<br><small>← → change pilot · F free camera · Esc menu</small>`, 6000);
        } else if (g.event) {
            hud.message(`<b>🏆 ${esc(g.event.name)}</b><br>First to ${g.event.kills} kills wins, or the most kills in ${g.event.minutes} minutes.<br><small>Leaving the match or the website takes you out of the event.</small>`, 7000);
        } else if (g.online) {
            const n = g.net.count();
            hud.message(`<b>Online Sky · ${world.theme.name}</b><br>${n ? `${n} other pilot${n > 1 ? "s are" : " is"} flying here.` : "You're the first pilot here. Others join as they come in."} Free-for-all, no time limit.<br><small>Esc opens the menu (the sky keeps going) · ${keyName("camera")} cockpit view</small>`, 7000);
        } else if (g.survival) {
            hud.message(`<b>3D Survival · ${world.theme.name}</b><br>Waves of enemy planes, each one bigger and sharper. You have 3 lives.${g.survival.best ? ` Your best: wave ${g.survival.best}.` : ""}<br><small>Esc pauses · ${keyName("repair")} repair between waves · ${keyName("photo")} photo mode</small>`, 6000);
        } else if (g.free) {
            hud.message(`<b>Free Flight · ${world.theme.name}</b><br>No enemies, no timer. Fly anywhere and take pictures.<br><small>${keyName("photo")} photo mode · ${keyName("camera")} cockpit view · Esc to leave</small>`, 6000);
        } else if (g.race) hud.message(`<b>Ring Race · ${world.theme.name}</b><br>Fly through all ${g.race.count} rings as fast as you can. Follow the yellow ring and its light beam.<br><small>Esc pauses · ${keyName("camera")} cockpit view</small>`, 6000);
        else hud.message(`<b>${world.theme.name}</b> · ${(((D.DIFFICULTIES || []).find(d => d.id === setup.difficulty)) || {name: "Normal"}).name} bots<br>${teams ? `You fly for the <span class="fm-blue-t">blue team</span>. First to ${g.match.goal} eliminations wins.` : `Open Flight: first to ${g.match.goal} eliminations.`}<br><small>Esc pauses · ${keyName("camera")} cockpit view · ${setting("dfMouse") ? "click to fly with the mouse" : "keys to fly"}</small>`, 6000);
        loop();
    }

    function cleanName() {
        let n = "";
        try {
            n = (document.querySelector('input[name="nickname"]') || {}).value || localStorage.getItem("nickname") || "";
        } catch (e) {}
        return n.trim().slice(0, 16) || "You";
    }

    function keyName(action) {
        const S = window.BitSettings;
        if (!S) return "";
        const k = S.keys("keysDf")[action];
        return k && k[0] ? S.keyName(k[0]) : "";
    }

    function applySettings() {
        const g = fight;
        if (!g) return;
        g.camera.fov = setting("dfFov") || 72;
        g.binds = window.BitSettings ? window.BitSettings.keys("keysDf") : {};
    }

    function spawn(plane) {
        const g = fight, T = g.THREE, w = g.world;
        let pos, look;
        if (g.match.teams) {
            const side = plane.team === "blue" ? 1 : -1;
            const mates = g.planes.filter(p => p.team === plane.team), i = mates.indexOf(plane);
            pos = new T.Vector3((i - mates.length / 2) * 260 + (Math.random() - 0.5) * 300, 0, side * w.size * 0.15 + (Math.random() - 0.5) * 600);
            look = new T.Vector3(pos.x * 0.3, 0, 0);
        } else {
            const a = Math.random() * Math.PI * 2, d = w.size * (0.12 + Math.random() * 0.2);
            pos = new T.Vector3(Math.cos(a) * d, 0, Math.sin(a) * d);
            look = new T.Vector3((Math.random() - 0.5) * 2000, 0, (Math.random() - 0.5) * 2000);
        }
        pos.y = w.ground(pos.x, pos.z) + 900 + Math.random() * 400;
        look.y = pos.y;
        if (g.race && plane.isPlayer) ({pos, look} = g.race.spawnPoint());
        plane.spawn(pos, look);
        if (plane.isPlayer) {
            plane.setCockpit(g.view === "cockpit");
            g.killcam = null;
            g.hud.killcam(null);
            g.camInit = false;
            g.blackout = 0;
        }
    }


    function bindInput() {
        const g = fight;
        const actionOf = code => {
            for (const [id, keys] of Object.entries(g.binds || {})) if (keys.includes(code)) return id;
            return null;
        };
        const press = (action, down) => {
            if (down) {
                if (g.held.has(action)) return;
                g.held.add(action);
                if (g.paused || g.match.over) return;
                if (action === "missile") fireMissile();
                else if (action === "flare") dropFlares(g.player);
                else if (action === "camera") toggleView();
                else if (action === "eject") eject();
                else if (action === "photo") togglePhoto();
                else if (/^chat[1-4]$/.test(action)) quickChat(Number(action.slice(4)) - 1);
            } else g.held.delete(action);
        };
        g.onKey = ev => {
            if (!fight) return;
            if (window.BitSettings && window.BitSettings.isOpen()) return;
            if (/INPUT|TEXTAREA|SELECT/.test((ev.target && ev.target.tagName) || "")) return;
            const down = ev.type === "keydown";
            if (g.photo && (ev.code === "Escape" || ev.code === "Enter")) {
                if (down) ev.code === "Enter" ? savePhoto() : togglePhoto();
            } else if (ev.code === "Escape") {
                if (down && !g.match.over) setPaused(!g.paused);
            } else if (g.spectate) {
                if (!g.paused) specKey(ev, down);
            } else {
                const action = actionOf(ev.code);
                if (!action) return;
                if (!ev.repeat) press(action, down);
            }
            ev.preventDefault();
            ev.stopImmediatePropagation();
        };
        window.addEventListener("keydown", g.onKey, true);
        window.addEventListener("keyup", g.onKey, true);
        const canvas = g.renderer.domElement;
        g.onMouse = ev => {
            if (!fight || g.paused) return;
            if (g.spectate) {
                if (ev.target === canvas || ev.type === "mouseup") g.spectate.drag = ev.type === "mousedown" ? {x: ev.clientX, y: ev.clientY} : null;
                return;
            }
            if (g.photo) {
                if (ev.target === canvas) g.photo.drag = ev.type === "mousedown" ? {x: ev.clientX, y: ev.clientY} : null;
                return;
            }
            if (window.BitSettings && window.BitSettings.isOpen()) return;
            if (ev.target !== canvas && document.pointerLockElement !== canvas) return;
            const down = ev.type === "mousedown";
            if (down && setting("dfMouse") && document.pointerLockElement !== canvas && canvas.requestPointerLock) {
                try {
                    canvas.requestPointerLock();
                } catch (e) {}
            }
            const action = actionOf("Mouse" + ev.button);
            if (action) press(action, down);
            ev.preventDefault();
        };
        g.onMove = ev => {
            if (g.spectate && g.spectate.drag) {
                const s = g.spectate;
                s.yaw -= (ev.clientX - s.drag.x) * 0.005;
                s.pitch = Math.max(-1.45, Math.min(1.45, s.pitch - (ev.clientY - s.drag.y) * 0.005));
                s.drag = {x: ev.clientX, y: ev.clientY};
                return;
            }
            if (g.photo && g.photo.drag) {
                g.photo.yaw -= (ev.clientX - g.photo.drag.x) * 0.006;
                g.photo.pitch = Math.max(-0.4, Math.min(1.45, g.photo.pitch + (ev.clientY - g.photo.drag.y) * 0.005));
                g.photo.drag = {x: ev.clientX, y: ev.clientY};
                return;
            }
            if (!fight || g.paused || document.pointerLockElement !== canvas) return;
            const sens = (setting("dfMouseSens") || 1) * 0.0045;
            if (g.held.has("look")) {
                g.look.yaw = Math.max(-2.6, Math.min(2.6, g.look.yaw - ev.movementX * 0.004));
                g.look.pitch = Math.max(-1.2, Math.min(1.2, g.look.pitch - ev.movementY * 0.004));
                return;
            }
            if (!setting("dfMouse")) return;
            g.stick.x = Math.max(-1.4, Math.min(1.4, g.stick.x + ev.movementX * sens));
            g.stick.y = Math.max(-1.4, Math.min(1.4, g.stick.y + ev.movementY * sens * (setting("dfInvertMouse") ? -1 : 1)));
        };
        g.onWheel = ev => {
            if (!fight || g.paused) return;
            if (g.photo) {
                g.photo.dist = Math.max(12, Math.min(400, g.photo.dist * (ev.deltaY > 0 ? 1.12 : 0.89)));
                return;
            }
            if (g.spectate) {
                const s = g.spectate, k = ev.deltaY > 0 ? 1.12 : 0.89;
                if (s.free) s.speed = Math.max(30, Math.min(1500, s.speed / k));
                else s.zoom = Math.max(0.4, Math.min(6, s.zoom * k));
                return;
            }
            g.player.throttle = Math.max(0, Math.min(1, g.player.throttle - Math.sign(ev.deltaY) * 0.08));
        };
        g.onMenu = ev => ev.preventDefault();
        g.onLockChange = () => {
            if (!fight || document.pointerLockElement === canvas) return;
            g.stick.x = g.stick.y = 0;
            if (!g.unlocking && !g.paused && !g.match.over && !g.photo && !g.spectate) setPaused(true);
            g.unlocking = false;
        };
        window.addEventListener("mousedown", g.onMouse, true);
        window.addEventListener("mouseup", g.onMouse, true);
        window.addEventListener("mousemove", g.onMove);
        canvas.addEventListener("wheel", g.onWheel, {passive: true});
        canvas.addEventListener("contextmenu", g.onMenu);
        document.addEventListener("pointerlockchange", g.onLockChange);
        g.onBlur = () => g.held.clear();
        window.addEventListener("blur", g.onBlur);
    }

    function toggleView() {
        const g = fight;
        g.view = g.view === "chase" ? "cockpit" : "chase";
        g.player.setCockpit(g.view === "cockpit" && g.player.alive);
        g.camInit = false;
    }


    function onHit(by, target, dmg, kind, at, fromNet) {
        const g = fight;
        if (!target.alive || g.match.over) return;
        if (g.online && !fromNet) {
            // Online, every pilot counts their own hits on others and is told about hits on them.
            if (by !== g.player || !target.remote || (by.team && by.team === target.team)) return;
            if (g.net) g.net.event({ev: "hit", to: target.netId, dmg: Math.round(dmg * 10) / 10, k: kind});
            g.hud.hit();
            g.audio.hitTick();
            const st = stats();
            if (st && kind === "gun") st.hits++;
            if (kind === "missile") g.hud.ribbon(0, "Missile hit");
            return;
        }
        if (by && by.team && by.team === target.team) return;
        target.health -= dmg;
        target.lastHitBy = by;
        target.lastHitAt = g.time;
        if (by && by !== target) {
            const d = target.damageBy.get(by) || {dmg: 0, t: 0};
            d.dmg += dmg;
            d.t = g.time;
            target.damageBy.set(by, d);
        }
        const st = stats();
        if (by === g.player) {
            g.hud.hit();
            g.audio.hitTick();
            if (st && kind === "gun") st.hits++;
            if (kind === "missile") g.hud.ribbon(0, "Missile hit");
        }
        if (target === g.player) {
            g.audio.clang();
            g.shake = Math.max(g.shake, kind === "missile" ? 1.6 : 0.35);
            let ang;
            if (by && by.pos) {
                const to = by.pos.clone().sub(target.pos);
                const x = to.dot(target.right), z = -to.dot(target.forward);
                ang = Math.atan2(x, -z);
            }
            g.hud.hurt(ang);
        }
        if (target.health <= 0) destroy(target, by, kind);
        else if (target.health < target.maxHealth * 0.18) target.burning = true;
    }

    function flareSave(plane) {
        const g = fight;
        if (plane === g.player) {
            g.hud.ribbon(25, "Missile evaded");
            g.player.score += 25;
            const st = stats();
            if (st) st.dfFlareSaves++;
        }
    }

    function destroy(plane, by, how, collidedWith) {
        const g = fight;
        if (!plane.alive) return;
        const T = g.THREE;
        if (g.online && plane === g.player && g.net) g.net.event({ev: "dead", by: (by && by.netId) || null, how, col: (collidedWith && collidedWith.netId) || null});
        g.combat.breakUp(plane);
        if (how !== "eject") spawnChute(plane, plane.pos.clone().add(new T.Vector3(0, 6, 0)), plane.velocity.multiplyScalar(0.3));
        plane.hide();
        if (plane.isPlayer) plane.setCockpit(false);
        plane.deaths++;
        const st = stats();
        const killer = by && by !== plane && !(by.team && by.team === plane.team) ? by : null;
        const name = p => `<span class="fm-n ${p.team || (p.isPlayer ? "blue" : "red")}">${p === g.player ? "You" : p.name}</span>`;
        const icon = {gun: "▬▸", missile: "🚀", crash: "💥", collision: "💥", eject: "🪂"}[how] || "✈";
        if (killer) {
            killer.kills++;
            killer.score += 100;
            if (g.match.teams) g.match[killer.team]++;
            g.hud.feed(`${name(killer)} <span class="fm-feed-icon">${icon}</span> ${name(plane)}`);
        } else if (collidedWith) g.hud.feed(`${name(plane)} 💥 ${name(collidedWith)}`);
        else g.hud.feed(`${name(plane)} ${how === "eject" ? "ejected 🪂" : "crashed 💥"}`);
        for (const [p, d] of plane.damageBy || []) {
            if (p === killer || !p || d.dmg < plane.maxHealth * 0.25 || g.time - d.t > 15) continue;
            p.score += 50;
            if (p === g.player) g.hud.ribbon(50, `Assist · ${plane.name}`);
        }
        if (killer === g.player) {
            const pay = Math.round(COINS_PER_KILL * ((D.DIFFICULTIES || []).find(d => d.id === g.setup.difficulty) || {pay: 1}).pay * (plane.ace ? 3 : 1));
            g.coins += pay;
            window.BitMarket && window.BitMarket.addCoins(pay);
            g.hud.kill();
            g.audio.killConfirm();
            g.hud.ribbon(100, `${how === "collision" ? "Collision kill" : "Target down"} · ${plane.name}`, true);
            if (st) {
                st.killed++;
                st.dfKills++;
                st.planeKills = st.planeKills || {};
                st.planeKills[g.player.planeId] = (st.planeKills[g.player.planeId] || 0) + 1;
                if (how === "missile") st.dfMissileKills++;
                if (how === "gun") st.dfGunKills++;
                st.coinsEarned += COINS_PER_KILL;
                st.streak++;
                st.bestStreak = Math.max(st.bestStreak, st.streak);
                if (g.player.lastHitBy === plane && g.time - (g.player.lastHitAt || 0) < 30) {
                    g.player.score += 50;
                    g.hud.ribbon(50, "Revenge");
                }
            }
            g.lastKills = g.lastKills.filter(t => g.time - t < 5).concat(g.time);
            if (g.lastKills.length >= 2) {
                g.player.score += 50 * (g.lastKills.length - 1);
                g.hud.ribbon(50 * (g.lastKills.length - 1), g.lastKills.length === 2 ? "Double elimination" : g.lastKills.length === 3 ? "Triple elimination" : "Multi elimination", true);
            }
            if (how === "missile") {
                g.player.score += 20;
                g.hud.ribbon(20, "Missile elimination");
            }
        }
        if (plane === g.player) {
            if (st) {
                st.deaths++;
                st.dfDeaths++;
                st.streak = 0;
            }
            g.killcam = killer ? {target: killer, until: g.time + 3.5} : null;
            const dist = killer ? Math.round(killer.pos.distanceTo(plane.pos)) : 0;
            const hit = how === "collision";
            // Their plane goes down too, so the card shows a picture of it instead of the follow camera.
            const pic = hit && killer && window.bitPlaneImage ? `<img class="fm-kc-plane" src="${window.bitPlaneImage(killer.color, true, killer.shape, killer.pattern)}" alt="">` : "";
            g.hud.killcam(killer
                ? `${window.BitBadge ? window.BitBadge.html(window.BitBadge.levelOf(killer), 64) : ""}${pic}<small>${hit ? "Collided with" : "Shot down by"}</small><b class="fm-n ${killer.team || "red"}">${killer.name}</b>${window.BitBadge ? window.BitBadge.label(window.BitBadge.levelOf(killer)) : ""}<span>${hit ? `${killer.label} · both planes went down` : `${killer.label} · ${dist} m · ${Math.max(0, Math.ceil(100 * killer.health / killer.maxHealth))}% health left`}</span><em class="fm-respawn"></em>`
                : `<b>${how === "eject" ? "You ejected" : collidedWith ? `You collided with ${collidedWith.name}` : "You crashed"}</b><em class="fm-respawn"></em>`);
        }
        if (g.survival && plane === g.player) {
            g.survival.lives--;
            if (g.survival.lives <= 0) {
                g.survival.endAt = g.time + 3;
                return;
            }
        }
        if (g.survival && plane !== g.player) return;
        if (!plane.remote) g.respawnAt.set(plane, g.time + (plane === g.player ? PLAYER_RESPAWN : AI_RESPAWN));
        checkEnd();
    }

    function spawnChute(plane, pos, vel) {
        const g = fight;
        const c = D.makeChute(g.THREE, plane.skin);
        c.position.copy(pos);
        c.scale.setScalar(0.01);
        g.scene.add(c);
        g.chutes.push({mesh: c, vel: vel.clone().setY(Math.max(10, vel.y + 15)), t: 0, sway: Math.random() * 6, plane});
    }

    function updateChutes(dt) {
        const g = fight;
        for (let i = g.chutes.length - 1; i >= 0; i--) {
            const c = g.chutes[i];
            c.t += dt;
            const open = c.t > 0.8;
            c.vel.multiplyScalar(1 - (open ? 2.5 : 0.4) * dt);
            c.vel.y += (open ? -6 - c.vel.y : -9.8) * dt * (open ? 2 : 1);
            c.mesh.position.addScaledVector(c.vel, dt);
            c.mesh.scale.setScalar(Math.min(1, open ? (c.t - 0.8) * 2 + 0.25 : 0.25));
            c.mesh.userData.canopy.visible = open;
            c.mesh.rotation.z = Math.sin(c.t * 1.3 + c.sway) * 0.12;
            c.mesh.rotation.y += dt * 0.2;
            const ground = g.world.ground(c.mesh.position.x, c.mesh.position.z);
            if (c.mesh.position.y < ground || c.t > 40) {
                g.scene.remove(c.mesh);
                g.chutes.splice(i, 1);
            }
        }
    }

    function eject() {
        const g = fight, p = g.player;
        if (!p.alive) return;
        const st = stats();
        if (st && p.health < p.maxHealth * 0.4) st.dfEjects++;
        spawnChute(p, p.pos.clone().addScaledVector(p.up, 4), p.velocity.multiplyScalar(0.4).addScaledVector(p.up, 25));
        const credit = p.lastHitBy && g.time - (p.lastHitAt || 0) < 8 ? p.lastHitBy : null;
        destroy(p, credit, credit ? "gun" : "eject");
        g.chuteCam = g.chutes[g.chutes.length - 1];
    }

    function lockCandidate() {
        const g = fight, p = g.player;
        const range = 2800 * (1 + 0.2 * (p.stats.radar || 0));
        let best = null, bestDot = Math.cos(20 * Math.PI / 180);
        for (const e of g.planes) {
            if (e === p || !e.alive || (p.team && e.team === p.team)) continue;
            const to = e.pos.clone().sub(p.pos), d = to.length();
            if (d > range || d < 150) continue;
            const dot = to.normalize().dot(p.forward);
            if (dot > bestDot) [best, bestDot] = [e, dot];
        }
        return best;
    }

    function updateLock(dt) {
        const g = fight, p = g.player, L = g.lock;
        const c = p.alive ? lockCandidate() : null;
        if (c !== L.target) {
            L.target = c;
            L.progress = 0;
        }
        if (c) {
            const time = 1.8 / (1 + 0.15 * (p.stats.seeker || 0)) * (p.smartMissiles ? 0.6 : 1);
            L.progress = Math.min(1, L.progress + dt / time);
            if (L.progress >= 1) {
                c.lockedBy = p;
                c.lockedAt = g.time;
                if (c.remote && g.net && g.time - (L.sentAt || -9) > 0.25) {
                    L.sentAt = g.time;
                    g.net.event({ev: "lk", to: c.netId});
                }
            }
        }
    }

    function launch(plane, target) {
        const g = fight;
        g.combat.launch(plane, target);
        if (g.online && plane === g.player && g.net) g.net.event({ev: "m", tg: (target && target.netId) || null});
        plane.missiles--;
        if (plane.missiles <= 0 && !plane.missileReloadAt) plane.missileReloadAt = g.time + (plane.isPlayer ? 12 * (plane.stats.missileReload || 1) : 20);
        g.audio.missileLaunch(plane.pos, plane === g.player);
    }

    function fireMissile() {
        const g = fight, p = g.player;
        if (!p.alive || p.missiles <= 0) return;
        const locked = g.lock.target && g.lock.progress >= 1 ? g.lock.target : null;
        launch(p, locked);
        if (!locked) g.hud.ribbon(0, "No lock: missile fired straight");
        const st = stats();
        if (st) st.missiles++;
    }

    function dropFlares(plane) {
        const g = fight;
        if (!plane.alive || plane.flares <= 0) return;
        plane.flares--;
        g.combat.dropFlares(plane, Math.min(0.97, (plane.isPlayer ? 0.85 : 0.65) + 0.05 * (plane.stats.decoys || 0)));
        if (g.online && plane === g.player && g.net) g.net.event({ev: "fl"});
        g.audio.flares(plane.pos, plane === g.player);
        if (plane.flares <= 0 && !plane.flareReloadAt) plane.flareReloadAt = g.time + 14;
    }

    function shoot(plane, dt) {
        const g = fight;
        plane.gunT = (plane.gunT || 0) - dt;
        if (plane.reloadAt && g.time >= plane.reloadAt) {
            plane.reloadAt = 0;
            plane.ammo = plane.maxAmmo;
        }
        if (plane.gunT > 0 || plane.reloadAt || plane.ammo <= 0) {
            if (plane.reloadAt || plane.ammo <= 0) plane.gunT = Math.max(0, plane.gunT);
            return;
        }
        const interval = gunInterval(plane);
        // The time left over carries to the next shot, so the rate is the same at any
        // frame rate (a slow frame can fire more than one shot).
        for (let n = 0; plane.gunT <= 0 && n < 4; n++) {
            plane.gunT += interval;
            plane.aimDir = plane === g.player && D.aimbot ? aimbotDir(plane) : null;
            if (!g.combat.fire(plane)) break;
            plane.ammo--;
            if (plane === g.player) {
                const st = stats();
                if (st) st.bullets++;
                // For the rate-of-fire meter: when each shot went off, and when this burst began.
                const r = g.rof || (g.rof = {log: [], start: 0, shown: 0});
                if (!r.log.length || g.time - r.log[r.log.length - 1] > 0.3) [r.log.length, r.start] = [0, g.time];
                r.log.push(g.time);
            }
            if (plane.ammo <= 0) {
                plane.reloadAt = g.time + 3 * (plane.stats.reload || 1);
                break;
            }
        }
        plane.gunT = Math.max(0, plane.gunT);
        if (plane === g.player) {
            g.audio.gun(plane, true, null, interval);
            g.shake = Math.max(g.shake, 0.06);
        } else g.audio.gun(plane, false, g.camera.position, interval);
    }

    // Seconds between shots: the plane's reload (with Reload and Hair trigger, at most 33%
    // faster), heavy cannons 25% slower, then Rapid-fire guns, Barrel cooling and Gun mastery
    // make it faster. Never faster than MIN_GUN (about 1,330 rounds a minute), whatever stacks.
    const MIN_GUN = 0.045;
    function gunInterval(plane) {
        const s = plane.stats;
        const faster = (1 + 0.05 * (s.rapidfire || 0)) * (1 + 0.02 * (s.cooling || 0)) * (1 + 0.002 * (s.gunmastery || 0));
        return Math.max(MIN_GUN, 0.085 * Math.max(0.75, s.reload || 1) * (plane.heavyGun ? 1.25 : 1) / faster);
    }


    function checkEnd() {
        const g = fight, m = g.match;
        if (m.over) return;
        const leader = Math.max(...g.planes.map(p => p.kills));
        m.leader = leader;
        if (m.teams ? (m.blue >= m.goal || m.red >= m.goal) : leader >= m.goal) endMatch();
    }

    function endMatch() {
        const g = fight, m = g.match, p = g.player;
        if (m.over) return;
        m.over = true;
        g.held.clear();
        if (document.pointerLockElement && document.exitPointerLock) {
            g.unlocking = true;
            document.exitPointerLock();
        }
        let won, title;
        if (m.teams) {
            won = m.blue > m.red;
            title = m.blue === m.red ? "Draw" : won ? "Victory" : "Defeat";
        } else {
            const top = g.planes.slice().sort((a, b) => b.kills - a.kills || b.score - a.score);
            won = top[0] === p;
            title = won ? "You won!" : `${top[0].name} won`;
        }
        const winBonus = won ? 500 : 150;
        const xp = p.score + winBonus;
        const coins = won ? 300 : 0;
        if (coins && window.BitMarket) window.BitMarket.addCoins(coins);
        const st = stats();
        if (st) {
            if (won) st.dfWins++;
            if (coins) st.coinsEarned += coins;
        }
        if (window.BitProgress) window.BitProgress.addXp(xp);
        const ranked = g.planes.slice().sort((a, b) => b.score - a.score || b.kills - a.kills);
        const mvp = ranked[0];
        const esc = s => String(s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
        g.hud.results(`<div class="fm-results-box ${won ? "won" : "lost"}">
            <h1>${title}</h1>
            ${m.teams ? `<p class="fm-final"><span class="fm-blue-t">Blue ${m.blue}</span> · <span class="fm-red-t">${m.red} Red</span></p>` : ""}
            <div class="fm-res-grid">
                <div><b>${p.score}</b><small>Score</small></div>
                <div><b>${p.kills}</b><small>Eliminations</small></div>
                <div><b>${p.deaths}</b><small>Deaths</small></div>
                <div><b>+${xp.toLocaleString()}</b><small>XP</small></div>
                <div><b>+${(g.coins + coins).toLocaleString()}</b><small>Credits</small></div>
            </div>
            <p class="fm-mvp">MVP: <b>${esc(mvp === p ? "You" : mvp.name)}</b> (${esc(mvp.label)}) · ${mvp.kills} eliminations · ${mvp.score} score</p>
            <table class="fm-res-table"><tr><th>#</th><th>Pilot</th><th>Plane</th><th>E</th><th>D</th><th>Score</th></tr>
                ${ranked.slice(0, 8).map((x, i) => `<tr class="${x === p ? "me" : ""} ${x.team || ""}"><td>${i + 1}</td><td>${esc(x === p ? "You" : x.name)}</td><td>${esc(x.label)}</td><td>${x.kills}</td><td>${x.deaths}</td><td>${x.score}</td></tr>`).join("")}
            </table>
            <div class="fm-res-buttons"><button type="button" class="btn fm-again">Play again</button><button type="button" class="btn fm-out">Back to the lobby</button></div>
        </div>`, () => {
            const setup = g.setup;
            stop();
            start(setup);
        }, stop);
    }


    function survivalBest() {
        try {
            return Number(localStorage.getItem("survivalBest")) || 0;
        } catch (e) {
            return 0;
        }
    }

    function spawnWave() {
        const g = fight, sv = g.survival, T = g.THREE, p = g.player;
        for (const e of g.others.filter(x => !x.alive)) {
            g.scene.remove(e.mesh);
            g.respawnAt.delete(e);
        }
        g.others = g.others.filter(x => x.alive);
        g.planes = [p, ...g.others];
        sv.wave++;
        sv.nextAt = 0;
        // Waves get sharper from the difficulty's start; every 5th wave brings an Ace.
        const base = {easy: 0.2, normal: 0.3, hard: 0.45, ace: 0.6}[g.setup.difficulty] || 0.3;
        const n = Math.min(8, 1 + sv.wave), skill = Math.min(1, base + sv.wave * 0.07);
        const at = p.alive ? p.pos : new T.Vector3();
        const aceWave = sv.wave % 5 === 0;
        for (let k = 0; k < n; k++) {
            const ace = aceWave && k === 0;
            const e = g.makeBot("red", ace ? 1 : Math.min(1, skill + Math.random() * 0.08));
            if (ace) {
                e.ace = true;
                e.name = "Ace " + e.name;
                e.pilotLevel = Math.min(100 + Math.floor(sv.wave / 5), 199);
                e.maxHealth = e.health = Math.round(e.maxHealth * 1.8);
                e.maxMissiles += 2;
            }
            g.others.push(e);
            g.planes.push(e);
            const a = Math.random() * Math.PI * 2, d = 2200 + Math.random() * 800;
            const pos = new T.Vector3(at.x + Math.cos(a) * d, 0, at.z + Math.sin(a) * d);
            pos.y = g.world.ground(pos.x, pos.z) + 800 + Math.random() * 500;
            e.spawn(pos, at.clone().setY(pos.y));
        }
        g.hud.ribbon(0, aceWave ? `Wave ${sv.wave} · ${n} enemies · an Ace is with them!` : `Wave ${sv.wave} · ${n} enemies incoming`, true);
    }

    function survivalStep() {
        const g = fight, sv = g.survival, m = g.match;
        if (sv.endAt) {
            if (g.time >= sv.endAt) finishSurvival();
            return;
        }
        const left = g.others.filter(x => x.alive).length;
        if (sv.nextAt && g.time >= sv.nextAt) spawnWave();
        else if (!sv.nextAt && left === 0 && sv.wave > 0) {
            sv.nextAt = g.time + 6;
            const bonus = 100 + 50 * sv.wave;
            g.player.score += bonus;
            g.coins += bonus;
            if (window.BitMarket) window.BitMarket.addCoins(bonus);
            g.hud.ribbon(bonus, `Wave ${sv.wave} cleared · next wave in 6 s`, true);
        }
        const hearts = "❤".repeat(Math.max(0, sv.lives)) + "♡".repeat(Math.max(0, 3 - sv.lives));
        m.label = sv.wave ? `Wave ${sv.wave} · ${left} left · ${hearts}` : `Get ready · ${hearts}`;
    }

    function finishSurvival() {
        const g = fight, m = g.match, p = g.player, sv = g.survival;
        if (m.over) return;
        m.over = true;
        g.held.clear();
        if (document.pointerLockElement && document.exitPointerLock) {
            g.unlocking = true;
            document.exitPointerLock();
        }
        const reached = sv.wave, isBest = reached > sv.best;
        if (isBest) {
            try {
                localStorage.setItem("survivalBest", String(reached));
            } catch (e) {}
        }
        const xp = p.score + 150 * reached + (isBest ? 300 : 0);
        if (window.BitProgress) window.BitProgress.addXp(xp);
        g.hud.results(`<div class="fm-results-box ${isBest ? "won" : "lost"}">
            <h1>${isBest ? "New best wave!" : "Shot down"}</h1>
            <p class="fm-final">${g.world.theme.name} · 3D Survival</p>
            <div class="fm-res-grid">
                <div><b>${reached}</b><small>Wave reached</small></div>
                <div><b>${Math.max(reached, sv.best)}</b><small>Best wave</small></div>
                <div><b>${p.kills}</b><small>Eliminations</small></div>
                <div><b>+${xp.toLocaleString()}</b><small>XP</small></div>
                <div><b>+${g.coins.toLocaleString()}</b><small>Credits</small></div>
            </div>
            <div class="fm-res-buttons"><button type="button" class="btn fm-again">Try again</button><button type="button" class="btn fm-out">Back to the lobby</button></div>
        </div>`, () => {
            const setup = Object.assign({}, g.setup);
            stop();
            start(setup);
        }, stop);
    }

    const CHATS = ["Nice shot!", "Follow me!", "Help!", "Good flight!"];

    function quickChat(i) {
        const g = fight;
        if (!g.online || !g.net || g.time - (g.chatAt || -9) < 1.2) return;
        g.chatAt = g.time;
        g.net.event({ev: "chat", i});
        g.hud.feed(`<span class="fm-n blue">You</span>: ${CHATS[i]}`);
    }

    function togglePhoto() {
        const g = fight;
        if (g.photo) {
            g.photo = null;
            g.root.classList.remove("fm-photo");
            if (g.photoEl) g.photoEl.remove();
            g.last = performance.now();
            return;
        }
        if (document.pointerLockElement && document.exitPointerLock) {
            g.unlocking = true;
            document.exitPointerLock();
        }
        const back = new g.THREE.Vector3().copy(g.camera.position).sub(g.player.alive ? g.player.pos : g.lastDeathPos || g.player.pos);
        g.photo = {yaw: Math.atan2(back.x, back.z), pitch: 0.2, dist: 45, drag: null};
        g.held.clear();
        g.root.classList.add("fm-photo");
        g.photoEl = document.createElement("div");
        g.photoEl.className = "fm-photo-bar";
        g.photoEl.innerHTML = `<b>📷 Photo mode</b><span>Drag to move the camera · scroll to zoom${g.online ? " · the sky keeps going" : ""}</span>
            <button type="button" class="fm-photo-save">Save picture (Enter)</button><button type="button" class="fm-photo-exit">Back (${keyName("photo") || "P"})</button>`;
        g.photoEl.querySelector(".fm-photo-save").addEventListener("click", savePhoto);
        g.photoEl.querySelector(".fm-photo-exit").addEventListener("click", togglePhoto);
        g.root.appendChild(g.photoEl);
    }

    function savePhoto() {
        const g = fight;
        if (!g || !g.photo) return;
        render(0);
        let url = "";
        try {
            url = g.renderer.domElement.toDataURL("image/png");
        } catch (e) {}
        if (!url) return;
        const a = document.createElement("a");
        a.href = url;
        a.download = `bitplanes-${g.map.id}-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-")}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        const st = stats();
        if (st) st.dfPhotos = (st.dfPhotos || 0) + 1;
        g.photoEl.querySelector("b").textContent = "📷 Saved!";
        setTimeout(() => fight && g.photoEl && (g.photoEl.querySelector("b").textContent = "📷 Photo mode"), 1500);
    }

    function raceStep(dt) {
        const g = fight, r = g.race, ev = r.update(dt, g.player);
        if (ev === "ring") {
            g.hud.ribbon(50, `Ring ${r.index} / ${r.count}`, true);
            g.player.score += 50;
        } else if (ev === "miss") g.hud.ribbon(0, "Missed the ring: turn back!");
        else if (ev === "finish") return finishRace();
        const best = r.best > 0 ? D.raceClock(r.best) : "–";
        const dist = r.dist ? Math.round(r.dist) : 0;
        g.raceEl.innerHTML = `<b>${D.raceClock(r.time)}</b><span>Ring ${Math.min(r.index + 1, r.count)} / ${r.count} · ${dist} m</span><small>Best ${best}</small>`;
    }

    function finishRace() {
        const g = fight, m = g.match, p = g.player, r = g.race;
        m.over = true;
        g.held.clear();
        if (document.pointerLockElement && document.exitPointerLock) {
            g.unlocking = true;
            document.exitPointerLock();
        }
        const res = r.finish();
        const coins = 250 + (res.isBest ? 250 : 0), xp = 500 + (res.isBest ? 250 : 0);
        if (window.BitMarket) window.BitMarket.addCoins(coins);
        const st = stats();
        if (st) st.coinsEarned += coins;
        if (window.BitProgress) window.BitProgress.addXp(xp);
        g.raceEl.innerHTML = "";
        g.hud.results(`<div class="fm-results-box won">
            <h1>${res.isBest ? "New best time!" : "Finished"}</h1>
            <p class="fm-final">${g.world.theme.name}</p>
            <div class="fm-res-grid">
                <div><b>${D.raceClock(res.time)}</b><small>Time</small></div>
                <div><b>${D.raceClock(res.best)}</b><small>Best</small></div>
                <div><b>${r.misses}</b><small>Missed rings</small></div>
                <div><b>+${xp.toLocaleString()}</b><small>XP</small></div>
                <div><b>+${coins.toLocaleString()}</b><small>Credits</small></div>
            </div>
            ${res.previous > 0 && res.isBest ? `<p class="fm-mvp">${(res.previous - res.time).toFixed(2)} s faster than your old best</p>` : ""}
            <div class="fm-res-buttons"><button type="button" class="btn fm-again">Race again</button><button type="button" class="btn fm-out">Back to the lobby</button></div>
        </div>`, () => {
            const setup = Object.assign({}, g.setup);
            stop();
            start(setup);
        }, stop);
    }

    function loop() {
        const g = fight;
        if (!g) return;
        g.raf = requestAnimationFrame(loop);
        const now = performance.now();
        const dt = Math.min(0.05, (now - g.last) / 1000);
        g.last = now;
        if ((!g.paused && !g.photo) || g.online) step(dt);
        render(dt);
        frameRate((now - (g.frameAt || now)) / 1000);
        g.frameAt = now;
    }

    function frameRate(dt) {
        const g = fight, f = g.fps;
        if (!(dt > 0) || dt > 0.5) return;
        f.frames++;
        f.time += dt;
        if (f.time < 1) return;
        f.value = f.frames / f.time;
        f.frames = f.time = 0;
        const el = g.root.querySelector(".fm-fps");
        if (el) {
            el.hidden = !setting("dfShowFps");
            el.textContent = `${Math.round(f.value)} FPS · ${Math.round(100 * g.ratio / g.maxRatio)}% res`;
        }
        if (g.paused || setting("dfAutoRes") === false) return;
        f.slow = f.value < 42 ? f.slow + 1 : 0;
        f.fast = f.value > 57 ? f.fast + 1 : 0;
        let next = g.ratio;
        if (f.slow >= 2) next = Math.max(g.maxRatio * 0.5, g.ratio * 0.85);
        else if (f.fast >= 4) next = Math.min(g.maxRatio, g.ratio * 1.1);
        if (Math.abs(next - g.ratio) > 0.01) {
            g.ratio = next;
            f.slow = f.fast = 0;
            g.onResize();
        }
    }

    function step(dt) {
        const g = fight, p = g.player, T = g.THREE, m = g.match;
        g.time += dt;
        if (g.race) {
            if (!m.over) raceStep(dt);
        } else if (g.survival) {
            if (!m.over) survivalStep();
        } else if (!m.over) {
            m.timeLeft -= dt;
            if (m.timeLeft <= 0) endMatch();
            else checkEnd();
        }
        m.leader = Math.max(...g.planes.filter(x => x !== p).map(x => x.kills), 0);

        const h = a => g.held.has(a) && !m.over;
        const inv = setting("dfInvertPitch") ? -1 : 1;
        const back = Math.exp(-dt * 7);
        g.stick.x *= back;
        g.stick.y *= back;
        p.input.pitch = Math.max(-1, Math.min(1, inv * ((h("pitchUp") ? 1 : 0) - (h("pitchDown") ? 1 : 0)) + g.stick.y));
        p.input.roll = Math.max(-1, Math.min(1, (h("rollRight") ? 1 : 0) - (h("rollLeft") ? 1 : 0) + g.stick.x));
        p.input.yaw = (h("yawRight") ? 1 : 0) - (h("yawLeft") ? 1 : 0);
        p.input.throttleDelta = (h("throttleUp") ? 0.7 : 0) - (h("throttleDown") ? 0.7 : 0);
        p.input.boost = h("boost");
        delete p.input.throttle;
        if (!h("look") && !h("lookBack")) {
            g.look.yaw *= Math.exp(-dt * 6);
            g.look.pitch *= Math.exp(-dt * 6);
        }

        let warning = "", alarm = false, threat = "";
        if (p.alive && !m.over) {
            const out = Math.hypot(p.pos.x, p.pos.z);
            if (out > g.area) {
                warning = `<span class="fm-warn-area">Return to the battle area</span>`;
                if (out > g.area * 1.08) {
                    const to = new T.Vector3(-p.pos.x, 0, -p.pos.z).normalize();
                    p.input.roll = Math.max(-1, Math.min(1, p.right.dot(to) * 2));
                    p.input.pitch = 0.6;
                }
            }
            const ahead = p.pos.clone().addScaledVector(p.forward, p.speed * 3);
            const below = g.world.ground(p.pos.x, p.pos.z);
            if ((ahead.y < g.world.ground(ahead.x, ahead.z) + 40 || p.pos.y - below < 120) && p.forward.y < 0.1) {
                warning = `<span class="fm-warn-pull">PULL UP</span>`;
                alarm = true;
            }
            if (p.stalling) {
                warning = `<span class="fm-warn-pull">STALL · nose down, throttle up</span>`;
                alarm = true;
            }
            const incoming = g.combat.missilesAt(p);
            if (incoming.length) {
                threat = "missile";
                const near = incoming.reduce((a, b) => (a.mesh.position.distanceTo(p.pos) < b.mesh.position.distanceTo(p.pos) ? a : b));
                warning = `<span class="fm-warn-missile">MISSILE · ${Math.round(near.mesh.position.distanceTo(p.pos))} m${p.flares > 0 ? ` · ${keyName("flare")} countermeasures` : " · break hard!"}</span>`;
            } else if (p.lockedAt && g.time - p.lockedAt < 0.3) {
                threat = "lock";
                warning = `<span class="fm-warn-lock">${p.lockedBy ? p.lockedBy.name + " is locking on" : "Locked on"}</span>`;
            }
        }
        g.warning = warning;
        g.alarm = alarm;
        g.threat = threat;

        if (p.alive && h("fire")) shoot(p, dt);
        else if (p.alive) p.gunT = Math.max(0, (p.gunT || 0) - dt);
        for (const pl of g.planes) {
            if (pl.missileReloadAt && g.time >= pl.missileReloadAt) [pl.missiles, pl.missileReloadAt] = [pl.maxMissiles, 0];
            if (pl.flareReloadAt && g.time >= pl.flareReloadAt) [pl.flares, pl.flareReloadAt] = [pl.maxFlares, 0];
            if (pl.reloadAt && g.time >= pl.reloadAt) [pl.ammo, pl.reloadAt] = [pl.maxAmmo, 0];
            if (pl.alive && pl.burning && !pl.remote) {
                pl.health -= pl.maxHealth * 0.012 * (1 - 0.25 * (pl.stats.extinguisher || 0)) * dt;
                if (pl.health <= 0) destroy(pl, pl.lastHitBy, "gun");
            }
            if (pl.alive && !pl.isPlayer && !pl.remote && g.time - (pl.lastHitAt || -99) > 10 && pl.health < pl.maxHealth) {
                pl.health = Math.min(pl.maxHealth, pl.health + pl.maxHealth * 0.04 * dt);
                if (pl.health > pl.maxHealth * 0.25) pl.burning = false;
            }
        }
        updateLock(dt);
        g.repairCd = Math.max(0, g.repairCd - dt);
        g.repairText = "";
        if (p.alive) {
            const hurtRecently = g.time - (p.lastHitAt || -99) < 2.5;
            if (h("repair") && g.repairCd <= 0 && p.health < p.maxHealth) {
                if (hurtRecently) g.repairText = `<span class="bad">Can't repair under fire</span>`;
                else {
                    p.health = Math.min(p.maxHealth, p.health + p.maxHealth * 0.16 * dt);
                    p.burning = false;
                    g.repairing = true;
                    g.repairText = `<span class="on">🔧 Repairing… ${Math.round(100 * p.health / p.maxHealth)}%</span>`;
                    if (p.health >= p.maxHealth) [g.repairCd, g.repairing] = [20, false];
                }
            } else if (g.repairing) [g.repairCd, g.repairing] = [20, false];
            if (!g.repairText) g.repairText = g.repairCd > 0 ? `🔧 Repair in ${Math.ceil(g.repairCd)}s` : p.health < p.maxHealth ? `🔧 Hold ${keyName("repair")} to repair` : "";
        }

        const ctx = {
            planes: g.planes, player: p, world: g.world, combat: g.combat, time: g.time,
            focusPlayer: {easy: 0.2, normal: 0.35, hard: 0.45, ace: 0.5}[g.setup.difficulty] || 0.35,
            flare: pl => dropFlares(pl), launch: (pl, t) => launch(pl, t),
        };
        if (!m.over) for (const e of g.others) {
            if (!e.alive) continue;
            if (e.remote) {
                e.ammo = e.maxAmmo;
                e.reloadAt = 0;
                if (e.net.fire) shoot(e, dt);
                else e.gunT = Math.max(0, (e.gunT || 0) - dt);
                continue;
            }
            e.pilot.think(dt, ctx);
            if (e.pilot.wantFire) shoot(e, dt);
            else e.gunT = Math.max(0, (e.gunT || 0) - dt);
        }
        for (const plane of g.planes) {
            if (plane.update(dt, g.world) === "crash" && !plane.remote) {
                const by = plane.lastHitBy && g.time - (plane.lastHitAt || 0) < 6 ? plane.lastHitBy : null;
                destroy(plane, by, by ? "gun" : "crash");
            }
        }
        for (let a = 0; a < g.planes.length; a++) for (let b = a + 1; b < g.planes.length; b++) {
            const A = g.planes[a], B = g.planes[b];
            if (g.online && A !== p && B !== p) continue;
            if (A.alive && B.alive && A.pos.distanceTo(B.pos) < (A.radius * A.scale + B.radius * B.scale) * 0.55) {
                // A mid-air collision is a kill and a death for both pilots (enemies only, no team kills).
                if (g.online) {
                    destroy(p, A === p ? B : A, "collision", A === p ? B : A);
                    continue;
                }
                destroy(A, B, "collision", B);
                destroy(B, A, "collision", A);
            }
        }
        if (g.net) g.net.update(dt, g.spectate ? null : p, p.alive && h("fire") && !p.reloadAt && p.ammo > 0);
        g.combat.update(dt, g.planes, g.camera);
        updateChutes(dt);
        for (const [plane, t] of g.respawnAt) {
            if (plane.isPlayer) {
                const left = Math.max(0, Math.ceil(t - g.time));
                const r = g.hud.el.querySelector(".fm-respawn");
                if (r) r.textContent = m.over ? "" : `Back in the air in ${left}…`;
            }
            if (g.time >= t && !m.over) {
                g.respawnAt.delete(plane);
                spawn(plane);
                if (plane.isPlayer) g.chuteCam = null;
            }
        }
        g.secT = (g.secT || 0) + dt;
        if (g.secT >= 1) {
            g.secT -= 1;
            const st = stats();
            if (st && p.alive) {
                st.flySeconds++;
                st.planeSeconds[p.planeId] = (st.planeSeconds[p.planeId] || 0) + 1;
            }
        }
        const gs = p.stats.gsuit || 0, gMax = 8 + 0.5 * gs;
        if (p.alive && p.g > gMax) g.blackout = Math.min(1, g.blackout + (p.g - gMax) * 0.06 * (1 - 0.2 * gs) * dt);
        else g.blackout = Math.max(0, g.blackout - dt * 0.6);
    }


    // Spectating: the pilots in the sky, in a steady order.
    function specTargets() {
        return fight.planes.filter(x => x.remote).sort((a, b) => String(a.netId).localeCompare(String(b.netId), undefined, {numeric: true}));
    }

    function specNext(d) {
        const g = fight, s = g.spectate, list = specTargets();
        if (!list.length) return;
        const live = list.filter(x => x.alive), pool = live.length ? live : list;
        const i = pool.indexOf(s.target);
        s.target = pool[((i < 0 ? (d > 0 ? -1 : 0) : i) + d + pool.length) % pool.length];
        s.camInit = false;
        specFree(false);
    }

    function specFree(on) {
        const g = fight, s = g.spectate, cam = g.camera;
        if (on && !s.free) {
            // Start the free camera where the camera is now, looking the same way.
            s.pos.copy(cam.position);
            const e = new g.THREE.Euler().setFromQuaternion(cam.quaternion, "YXZ");
            [s.pitch, s.yaw] = [e.x, e.y];
        } else if (!on && s.free) [s.pitch, s.yaw] = [0, 0];
        s.free = on;
    }

    function specKey(ev, down) {
        const s = fight.spectate;
        if (down) s.keys.add(ev.code);
        else s.keys.delete(ev.code);
        if (!down || ev.repeat) return;
        if (ev.code === "KeyF") specFree(!s.free);
        else if (["ArrowRight", "KeyE", "Tab"].includes(ev.code) && !s.free) specNext(1);
        else if (["ArrowLeft", "KeyQ"].includes(ev.code) && !s.free) specNext(-1);
        else if (/^Digit[1-9]$/.test(ev.code)) {
            const list = specTargets(), t = list[Number(ev.code.slice(5)) - 1];
            if (t) {
                s.target = t;
                s.camInit = false;
                specFree(false);
            }
        } else if (ev.code === "KeyR") [s.yaw, s.pitch, s.zoom] = [0, 0, 1];
    }

    // The spectator camera. Returns the plane the HUD should show (the pilot being
    // followed, or our hidden plane parked at the free camera).
    function specCam(dt) {
        const g = fight, s = g.spectate, cam = g.camera, T = g.THREE, me = g.player;
        const list = specTargets();
        if (!s.free && (!s.target || !list.includes(s.target))) {
            s.target = list.find(x => x.alive) || list[0] || null;
            s.camInit = false;
        }
        const t = s.free ? null : s.target;
        cam.fov = setting("dfFov") || 72;
        if (s.free) {
            const k = s.keys, fast = k.has("ShiftLeft") || k.has("ShiftRight") ? 4 : 1;
            cam.quaternion.setFromEuler(new T.Euler(s.pitch, s.yaw, 0, "YXZ"));
            const fwd = new T.Vector3(0, 0, -1).applyQuaternion(cam.quaternion), right = new T.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
            const mv = new T.Vector3();
            if (k.has("KeyW") || k.has("ArrowUp")) mv.add(fwd);
            if (k.has("KeyS") || k.has("ArrowDown")) mv.sub(fwd);
            if (k.has("KeyD") || k.has("ArrowRight")) mv.add(right);
            if (k.has("KeyA") || k.has("ArrowLeft")) mv.sub(right);
            if (k.has("Space")) mv.y += 1;
            if (k.has("KeyC") || k.has("ControlLeft")) mv.y -= 1;
            if (mv.lengthSq()) s.pos.addScaledVector(mv.normalize(), s.speed * fast * dt);
            const floor = g.world.ground(s.pos.x, s.pos.z) + 4;
            if (s.pos.y < floor) s.pos.y = floor;
            cam.position.copy(s.pos);
        } else if (t && t.alive) {
            if (!s.camInit) {
                s.q.copy(t.quat);
                s.camInit = true;
            } else s.q.slerp(t.quat, 1 - Math.exp(-dt * 5));
            const q = s.q.clone().multiply(new T.Quaternion().setFromEuler(new T.Euler(s.pitch, s.yaw, 0, "YXZ")));
            const dist = (24 + 10 * t.scale + t.speed * 0.03) * (t.shape === "bomber" ? 1.5 : 1) * s.zoom;
            cam.position.copy(t.pos).add(new T.Vector3(0, 6 * t.scale + 2, dist).applyQuaternion(q));
            cam.quaternion.copy(q);
            cam.rotateX(-0.06);
            s.last = t.pos.clone();
        } else {
            // The pilot went down (or nobody is flying yet): circle where they were.
            const focus = s.last || new T.Vector3(0, g.world.ground(0, 0) + 600, 0), orbit = g.time * 0.25 + s.yaw;
            cam.position.set(focus.x + Math.cos(orbit) * 70 * s.zoom, focus.y + 20 * s.zoom, focus.z + Math.sin(orbit) * 70 * s.zoom);
            cam.lookAt(focus);
        }
        const floor = g.world.ground(cam.position.x, cam.position.z) + 3;
        if (cam.position.y < floor) cam.position.y = floor;
        specBar(t);
        if (t && t.alive) return t;
        me.pos.copy(cam.position);
        me.quat.copy(cam.quaternion);
        return me;
    }

    function specBar(t) {
        const g = fight, s = g.spectate, ev = g.event || {};
        g.root.classList.toggle("fm-spec-free", s.free || !(t && t.alive));
        const list = specTargets(), n = t ? list.indexOf(t) + 1 : 0;
        const who = s.free ? `<b>Free camera</b><span>WASD move · drag to look · Space / C up and down · Shift faster · scroll: speed</span>`
            : t ? `<b>Following <span class="fm-n ${t.team || "red"}">${esc(t.name)}</span></b><span>${esc(t.label)} · ${t.kills} kill${t.kills === 1 ? "" : "s"}${t.alive ? "" : " · shot down"} · pilot ${n} of ${list.length}</span>`
            : `<b>Waiting for pilots…</b><span></span>`;
        const html = `<i>👁 Spectating</i>${who}<div>
            ${s.free ? "" : `<button type="button" data-do="prev" title="Previous pilot (←)">◀</button><button type="button" data-do="next" title="Next pilot (→)">▶</button>`}
            <button type="button" data-do="free">${s.free ? "Follow a pilot (F)" : "Free camera (F)"}</button>
            ${ev.host ? `<button type="button" data-do="delete" class="danger">Delete event</button>` : ""}
            <button type="button" data-do="leave">Stop watching</button></div>`;
        if (g.specHtml !== html) g.specEl.innerHTML = g.specHtml = html;
    }

    function render(dt) {
        const g = fight, p = g.player, cam = g.camera, T = g.THREE;
        let deadView = false, view = p;
        if (g.spectate) {
            view = specCam(dt);
            deadView = true;
        } else if (g.photo) {
            const ph = g.photo, focus = p.alive ? p.pos : g.lastDeathPos || p.pos;
            cam.position.set(focus.x + Math.sin(ph.yaw) * Math.cos(ph.pitch) * ph.dist, focus.y + Math.sin(ph.pitch) * ph.dist, focus.z + Math.cos(ph.yaw) * Math.cos(ph.pitch) * ph.dist);
            const floor = g.world.ground(cam.position.x, cam.position.z) + 3;
            if (cam.position.y < floor) cam.position.y = floor;
            cam.lookAt(focus);
            cam.fov = setting("dfFov") || 72;
        } else if (p.alive) {
            const lookBack = g.held.has("lookBack");
            const yaw = g.look.yaw + (lookBack ? Math.PI : 0);
            const look = new T.Quaternion().setFromEuler(new T.Euler(g.look.pitch, yaw, 0, "YXZ"));
            if (g.view === "cockpit") {
                cam.position.copy(p.eye).applyQuaternion(p.quat).add(p.pos);
                cam.quaternion.copy(p.quat).multiply(look);
                cam.position.addScaledVector(p.up, -Math.min(0.15, Math.max(0, p.g - 1) * 0.015));
            } else {
                if (!g.camInit) {
                    g.camQuat.copy(p.quat);
                    g.camInit = true;
                } else g.camQuat.slerp(p.quat, 1 - Math.exp(-dt * 6));
                const q = g.camQuat.clone().multiply(look);
                const dist = (24 + 10 * p.scale + p.speed * 0.03) * (p.shape === "bomber" ? 1.5 : 1);
                const offset = new T.Vector3(0, 6 * p.scale + 2, dist).applyQuaternion(q);
                cam.position.copy(p.pos).add(offset);
                cam.quaternion.copy(q);
                cam.rotateX(-0.06);
            }
            cam.fov = (setting("dfFov") || 72) + 8 * Math.min(1.2, p.speed / p.topSpeed) + (p.boosting ? 6 : 0);
        } else {
            deadView = true;
            const kc = g.killcam && g.time < g.killcam.until && g.killcam.target.alive ? g.killcam.target : null;
            const chute = g.chuteCam && g.chutes.includes(g.chuteCam) ? g.chuteCam.mesh : null;
            const focus = kc ? kc.pos : chute ? chute.position : g.lastDeathPos || p.pos;
            const orbit = g.time * 0.25;
            const dist = kc ? 70 : 40;
            cam.position.set(focus.x + Math.cos(orbit) * dist, focus.y + (kc ? 18 : 10), focus.z + Math.sin(orbit) * dist);
            cam.lookAt(focus);
            cam.fov = 55;
        }
        if (p.alive) g.lastDeathPos = p.pos.clone();
        if (g.shake > 0.001 && !g.photo && !g.spectate && setting("dfShake") !== false) {
            const s = g.shake * 0.02;
            cam.rotateX((Math.random() - 0.5) * s);
            cam.rotateY((Math.random() - 0.5) * s);
        }
        g.shake *= Math.exp(-dt * 8);
        cam.updateProjectionMatrix();
        g.world.update(dt, cam, p.alive ? p.pos : cam.position);
        if (D.tickPaints) D.tickPaints(g.time);
        if (p.alive && g.view === "cockpit") p.updateInstruments({dt, time: g.time, sky: g.world.sky, lock: g.lock, threat: g.threat, planes: g.planes, timeLeft: g.match.timeLeft});
        if (g.post) g.post.render(g.scene, cam, dt);
        else g.renderer.render(g.scene, cam);

        let lead = null;
        if (p.alive) {
            const t = g.lock.target || nearestAhead();
            if (t) {
                const d = t.pos.distanceTo(p.pos);
                if (d < 1400) {
                    const tof = d / (1000 * (p.stats.bulletSpeed || 1) + p.speed);
                    lead = t.pos.clone().addScaledVector(t.velocity, tof).addScaledVector(p.velocity, -tof * 0).add(new T.Vector3(0, 0.5 * 9.8 * tof * tof, 0));
                }
            }
        }
        const m = g.match;
        // Rate-of-fire meter: shots in the last second (or since the burst began), in rounds a minute.
        const r = g.rof || (g.rof = {log: [], start: 0, shown: 0}), iv = gunInterval(p);
        let rpm = 0;
        const firing = r.log.length > 0 && g.time - r.log[r.log.length - 1] < Math.max(0.3, iv * 2);
        if (firing) {
            while (r.log.length && r.log[0] < g.time - 1) r.log.shift();
            rpm = r.log.length / Math.min(1, g.time - r.start + iv) * 60;
        }
        r.shown += (rpm - r.shown) * Math.min(1, dt * (firing ? 10 : 4));
        if (!firing && r.shown < 5) r.shown = 0;
        g.hud.update(dt, {
            player: view, planes: g.planes, camera: cam, width: window.innerWidth, height: window.innerHeight,
            lock: p.alive ? g.lock : null, time: g.time, cockpit: g.view === "cockpit" && p.alive, coins: g.coins, warning: g.warning, repair: g.repairText, lead, deadView,
            match: {teams: m.teams, blue: m.blue, red: m.red, goal: m.goal, timeLeft: m.timeLeft, leader: m.leader || 0, label: m.label || ""},
            rof: {rpm: r.shown, max: 60 / iv, firing},
            radarRange: g.spectate ? 6000 : 4000 * (1 + 0.2 * (p.stats.radar || 0)), area: g.area, missiles: g.combat.missiles(), blackout: g.blackout,
        });
        if (g.held.has("scores") || m.over) {
            if (!m.over) g.hud.scoreboard(true, scoreTeams());
        } else g.hud.scoreboard(false);
        g.audio.frame(dt, {
            camera: cam, player: p, planes: g.planes, cockpit: g.view === "cockpit" && p.alive,
            lock: p.alive && g.lock.target ? g.lock.progress : 0, threat: g.threat, alarm: g.alarm, paused: g.paused || m.over,
        });
    }

    // Admin aimbot (console: aimbot): points your bullets at where the
    // nearest enemy ahead will be when they arrive.
    function aimbotDir(p) {
        const g = fight, S = 1000 * (p.stats.bulletSpeed || 1);
        let best = g.lock.target && g.lock.target.alive ? g.lock.target : null, bestDot = Math.cos(40 * Math.PI / 180);
        if (!best) {
            for (const e of g.planes) {
                if (e === p || !e.alive || (p.team && e.team === p.team)) continue;
                const to = e.pos.clone().sub(p.pos), d = to.length();
                if (d > 1800) continue;
                const dot = to.divideScalar(d || 1).dot(p.forward);
                if (dot > bestDot) [best, bestDot] = [e, dot];
            }
        }
        if (!best) return null;
        let aim = best.pos.clone();
        for (let i = 0; i < 3; i++) {
            const tof = aim.distanceTo(p.pos) / (S + p.speed);
            aim = best.pos.clone().addScaledVector(best.velocity, tof);
            aim.y += 0.5 * 9.8 * tof * tof;
        }
        const tof = aim.distanceTo(p.pos) / (S + p.speed);
        // Bullets also carry the plane's own speed, so take it back out.
        const want = aim.sub(p.pos).divideScalar(tof || 1).addScaledVector(p.forward, -p.speed);
        return want.lengthSq() > 1 ? want.normalize() : null;
    }

    function nearestAhead() {
        const g = fight, p = g.player;
        let best = null, bestDot = Math.cos(15 * Math.PI / 180);
        for (const e of g.planes) {
            if (e === p || !e.alive || (p.team && e.team === p.team)) continue;
            const to = e.pos.clone().sub(p.pos);
            if (to.length() > 1500) continue;
            const dot = to.normalize().dot(p.forward);
            if (dot > bestDot) [best, bestDot] = [e, dot];
        }
        return best;
    }

    function scoreTeams() {
        const g = fight;
        const row = x => ({name: x === g.player ? x.name + " (you)" : x.name, label: x.label, kills: x.kills, deaths: x.deaths, score: x.score, isPlayer: x === g.player});
        if (!g.match.teams) return [{name: g.online ? "Online Sky" : g.survival ? `3D Survival · wave ${g.survival.wave}` : g.free ? "Free Flight" : "Open Flight", list: g.planes.map(row)}];
        return [{name: `Blue · ${g.match.blue}`, list: g.planes.filter(x => x.team === "blue").map(row)},
            {name: `Red · ${g.match.red}`, list: g.planes.filter(x => x.team === "red").map(row)}];
    }

    function setPaused(on) {
        const g = fight;
        g.paused = on;
        g.held.clear();
        g.hud.pause(on);
        if (on && document.pointerLockElement && document.exitPointerLock) {
            g.unlocking = true;
            document.exitPointerLock();
        }
        g.last = performance.now();
    }

    function stop() {
        const g = fight;
        if (!g) return;
        cancelAnimationFrame(g.raf);
        clearInterval(g.pingTimer);
        if (g.net) g.event ? g.net.detach() : g.net.close();
        if (g.onLeave) g.onLeave("stop");
        g.onLeave = null;
        if (g.online && window.BitProgress && g.player.score > 0) window.BitProgress.addXp(g.player.score);
        window.removeEventListener("keydown", g.onKey, true);
        window.removeEventListener("keyup", g.onKey, true);
        window.removeEventListener("mousedown", g.onMouse, true);
        window.removeEventListener("mouseup", g.onMouse, true);
        window.removeEventListener("mousemove", g.onMove);
        window.removeEventListener("resize", g.onResize);
        window.removeEventListener("blur", g.onBlur);
        document.removeEventListener("pointerlockchange", g.onLockChange);
        if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
        g.audio.stop();
        g.scene.traverse(o => {
            if (o.geometry) o.geometry.dispose();
            if (o.material) [].concat(o.material).forEach(mm => mm.dispose());
        });
        if (g.post) g.post.dispose();
        if (g.scene.environment) g.scene.environment.dispose();
        g.renderer.dispose();
        g.root.remove();
        fight = null;
    }


    function init() {
        document.addEventListener("submit", ev => {
            const form = ev.target;
            if (!form || form.id !== "activity") return;
            const mode = form.querySelector('input[name="mode"]:checked');
            if (!mode || !["flightmode", "flightrace", "flightonline", "flightsurvival", "flightfree"].includes(mode.value)) return;
            ev.preventDefault();
            ev.stopImmediatePropagation();
            open({flightrace: "race", flightonline: "online", flightsurvival: "survival", flightfree: "free"}[mode.value] || "");
        }, true);
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else init();

    D.open = open;
    D.access = access;
    D.start = start;
    D.startEvent = startEvent;
    D.eventUpdate = eventUpdate;
    D.eventNotice = eventNotice;
    D.stop = stop;
    D.state = () => fight;
    D.aimbotDir = p => aimbotDir(p);
    D.gunInterval = p => gunInterval(p);
    D.shoot = (p, dt) => shoot(p, dt);
    D.hit = (target, dmg, by) => fight && onHit(by, target, dmg, "gun", target.pos.clone());
    D.advance = seconds => {
        for (let t = 0; fight && t < seconds; t += 1 / 60) step(1 / 60);
    };
})();
