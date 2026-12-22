(function () {
    const MAX_LINES = 200;
    let open = false, history = [], hpos = 0, el, out, input, fpsBox;


    function print(text, kind = "") {
        const line = document.createElement("div");
        line.className = "con-line " + kind;
        line.textContent = text;
        out.appendChild(line);
        while (out.children.length > MAX_LINES) out.firstChild.remove();
        out.scrollTop = out.scrollHeight;
    }

    function shop() {
        return window.BitMarket;
    }

    function online() {
        return window.BitOnline && window.BitOnline.role;
    }

    function inActivity() {
        const ui = document.querySelector(".ui");
        return ui && ui.style.display === "block";
    }

    function myPlane() {
        const p = window.BitEngine && window.BitEngine.player;
        return p && p.hasPlane();
    }

    function needSinglePlayer() {
        if (online()) throw new Error("Not available in online activities.");
        if (!inActivity()) throw new Error("Start an activity first.");
        const plane = myPlane();
        if (!plane) throw new Error("You don't have a plane right now.");
        return plane;
    }

    function findPlane(arg) {
        const q = String(arg || "").toLowerCase().replace(/[^a-z0-9]/g, "");
        return shop().planes.find(p => p.id === q || p.name.toLowerCase().replace(/[^a-z0-9]/g, "") === q);
    }

    function number(arg, name) {
        const n = Number(arg);
        if (!Number.isFinite(n)) throw new Error(`Usage: ${name} <number>`);
        return n;
    }


    // Asks the online server whether an admin code is right.
    function adminCheck(code) {
        return new Promise(resolve => {
            const url = window.BitOnline && window.BitOnline.serverUrl && window.BitOnline.serverUrl();
            if (!url) return resolve("no-server");
            let ws;
            try {
                ws = new WebSocket(url);
            } catch (e) {
                return resolve("no-server");
            }
            const done = r => {
                clearTimeout(timer);
                try {
                    ws.close();
                } catch (e) {}
                resolve(r);
            };
            const timer = setTimeout(() => done("no-answer"), 15000);
            ws.onopen = () => ws.send(JSON.stringify({op: "admin", code}));
            ws.onerror = () => done("no-server");
            ws.onmessage = ev => {
                let m;
                try {
                    m = JSON.parse(ev.data);
                } catch (e) {
                    return;
                }
                if (m.op === "admin") done(m.ok ? "ok" : m.why || "wrong");
            };
        });
    }

    const ADMIN_WHY = {
        "no-server": "Admin commands need the online server.",
        "no-answer": "The online server didn't answer. Try again in a minute (it may be waking up).",
        "not-set": "No admin code is set on the server (ADMIN_CODE).",
        "slow-down": "Too many tries. Wait a minute.",
        "wrong": "Wrong admin code.",
    };

    function adminCode() {
        try {
            return localStorage.getItem("adminCode") || "";
        } catch (e) {
            return "";
        }
    }

    // Runs fn only after the server confirms this device's admin code.
    function asAdmin(fn) {
        const code = adminCode();
        if (!code) throw new Error("Admin only. Type: admin <code>");
        print("Checking…", "dim");
        adminCheck(code).then(r => {
            if (r !== "ok") {
                if (r === "wrong") {
                    try {
                        localStorage.removeItem("adminCode");
                    } catch (e) {}
                }
                return print(ADMIN_WHY[r] || ADMIN_WHY.wrong, "err");
            }
            fn();
        });
    }

    const COMMANDS = {
        help: {
            help: "List commands",
            run() {
                Object.entries(COMMANDS).forEach(([name, c]) => print(`${(name + " " + (c.args || "")).padEnd(22)} ${c.help}`, "dim"));
            },
        },
        clear: {help: "Clear the console", run: () => (out.innerHTML = "")},
        admin: {
            args: "<code>", help: "Unlock admin commands on this device",
            run(a) {
                const code = String(a[0] || "");
                if (!code) throw new Error("Usage: admin <code>");
                print("Checking…", "dim");
                adminCheck(code).then(r => {
                    if (r !== "ok") return print(ADMIN_WHY[r] || ADMIN_WHY.wrong, "err");
                    try {
                        localStorage.setItem("adminCode", code);
                    } catch (e) {}
                    print("Admin commands unlocked on this device: setlevel, setprestige, settier, adminpaint", "ok");
                });
            },
        },
        setlevel: {
            args: "<level>", help: "Admin: set your pilot level",
            run(a) {
                const P = window.BitProgress, max = (P && P.maxLevel) || 100;
                const n = Math.floor(number(a[0], "setlevel"));
                if (n < 1 || n > max) throw new Error(`Level must be 1 to ${max}.`);
                const code = adminCode();
                if (!code) throw new Error("Admin only. Type: admin <code>");
                print("Checking…", "dim");
                adminCheck(code).then(r => {
                    if (r !== "ok") {
                        if (r === "wrong") {
                            try {
                                localStorage.removeItem("adminCode");
                            } catch (e) {}
                        }
                        return print(ADMIN_WHY[r] || ADMIN_WHY.wrong, "err");
                    }
                    print(`You are now level ${P.setLevel(n)}.`, "ok");
                    if (window.BitSocial && window.BitSocial.refreshMe) window.BitSocial.refreshMe();
                });
            },
        },
        adminpaint: {
            args: "<name|all>", help: "Admin: unlock an admin-only patterned chrome paint",
            run(a) {
                const list = window.BitCatalog.adminPaints || [];
                const q = a.join(" ").toLowerCase().trim();
                const pick = q === "all" ? list : list.filter(p => p.name.toLowerCase().replace(/\s+/g, "") === q.replace(/\s+/g, ""));
                if (!pick.length) throw new Error("Admin paints: all, " + list.map(p => p.name.toLowerCase().replace(/\s+/g, "")).join(", "));
                const code = adminCode();
                if (!code) throw new Error("Admin only. Type: admin <code>");
                print("Checking…", "dim");
                adminCheck(code).then(r => {
                    if (r !== "ok") return print(ADMIN_WHY[r] || ADMIN_WHY.wrong, "err");
                    pick.forEach(p => shop().givePaint(p.color));
                    print(`Unlocked: ${pick.map(p => p.name).join(", ")}. Find them in the Locker.`, "ok");
                });
            },
        },
        setprestige: {
            args: "<n>", help: "Admin: level 100 with this many prestiges",
            run(a) {
                const P = window.BitProgress, n = Math.floor(number(a[0], "setprestige"));
                if (n < 0 || n > 999) throw new Error("Prestige must be 0 to 999.");
                asAdmin(() => {
                    P.setLevel(P.maxLevel, n);
                    print(n ? `You are now Prestige ${n}.` : "You are now level 100.", "ok");
                    if (window.BitSocial && window.BitSocial.refreshMe) window.BitSocial.refreshMe();
                });
            },
        },
        settier: {
            args: "<tier>", help: "Admin: set your Battle Pass tier this season",
            run(a) {
                const B = window.BitBattlePass, max = B ? B.tiers.length : 100;
                const n = Math.floor(number(a[0], "settier"));
                if (!B) throw new Error("No Battle Pass.");
                if (n < 0 || n > max) throw new Error(`Tier must be 0 to ${max}.`);
                asAdmin(() => {
                    const got = B.setTier(n);
                    print(`Battle Pass: tier ${B.tier()} of ${max}${got.length ? `, ${got.length} reward${got.length === 1 ? "" : "s"} paid out` : ""}.`, "ok");
                });
            },
        },
        coins: {help: "Show your credits", run: () => print(`${shop().state().coins.toLocaleString()} credits`)},
        addcoins: {
            args: "<n>", help: "Add credits",
            run: a => print(`Credits: ${shop().addCoins(number(a[0], "addcoins")).toLocaleString()}`, "ok"),
        },
        setcoins: {
            args: "<n>", help: "Set your credits",
            run: a => print(`Credits: ${shop().setCoins(number(a[0], "setcoins")).toLocaleString()}`, "ok"),
        },
        planes: {
            help: "List planes (★ = special, ◆ = exclusive, ✓ = owned)",
            run() {
                const st = shop().state();
                shop().planes.forEach(p => print(`${st.owned.includes(p.id) ? "✓" : " "} ${p.special ? "★" : p.exclusive ? "◆" : " "} ${p.id.padEnd(9)} ${p.name.padEnd(16)} ${p.price.toLocaleString()}`, "dim"));
            },
        },
        give: {
            args: "<plane>", help: "Own a plane for free",
            run(a) {
                const p = findPlane(a[0]);
                if (!p) throw new Error("Unknown plane. Type: planes");
                shop().give(p.id);
                print(`You now own the ${p.name}.`, "ok");
            },
        },
        plane: {
            args: "<plane>", help: "Fly a plane you own (from your next plane)",
            run(a) {
                const p = findPlane(a[0]);
                if (!p) throw new Error("Unknown plane. Type: planes");
                if (!shop().state().owned.includes(p.id)) throw new Error(`You don't own the ${p.name}. Try: give ${p.id}`);
                shop().selectPlane(p.id);
                if (online() === "guest") window.BitOnline.sendToHost({t: "loadout", l: shop().loadout()});
                print(`Selected the ${p.name}.`, "ok");
            },
        },
        paint: {
            args: "<color>", help: "Paint your plane (red, blue, black, factory…)",
            run(a) {
                const name = String(a[0] || "").toLowerCase();
                const paint = shop().paints.find(x => x.name.toLowerCase() === name);
                if (!paint) throw new Error("Colors: " + shop().paints.map(x => x.name.toLowerCase()).join(", "));
                window.BitPause.paint(paint.color);
                print(`Painted your ${shop().selected().name} ${paint.name.toLowerCase()}.`, "ok");
            },
        },
        pattern: {
            args: "<pattern>", help: "Paint pattern (camo, tiger, checkers, shark, flames, none)",
            run(a) {
                const q = String(a[0] || "").toLowerCase();
                const pat = shop().patterns.find(x => (x.id || "none") === q || x.name.toLowerCase().replace(/\s+/g, "") === q);
                if (!pat) throw new Error("Patterns: " + shop().patterns.map(x => x.id || "none").join(", "));
                window.BitPause.paint(undefined, pat.id);
                print(`Pattern: ${pat.name}.`, "ok");
            },
        },
        weather: {
            args: "<type>", help: "Change the weather now (clear, rain, fog, storm)",
            run(a) {
                const W = window.BitWeather;
                const t = String(a[0] || "").toLowerCase();
                if (!W.types.includes(t)) throw new Error("Weather: " + W.types.join(", ") + `. Now: ${W.name()}`);
                if (online()) throw new Error("Not available in online activities.");
                W.set(t);
                print(`Weather: ${W.name()}.`, "ok");
            },
        },
        match: {
            args: "[skip]", help: "Online Multiplayer match phase and time (skip: next phase, host only)",
            run(a) {
                const M = window.BitOnline && window.BitOnline.match, st = M && M.state;
                if (!st || !st.phase) throw new Error("Not in an Online Multiplayer match.");
                if (String(a[0] || "").toLowerCase() === "skip") {
                    if (!M.skip()) throw new Error("Only the host can skip.");
                    return print("Skipping to the next phase.", "ok");
                }
                print(`${st.phase}: ${Math.ceil(Math.max(0, st.endsAt - performance.now()) / 1000)}s left`, "dim");
            },
        },
        stats: {
            help: "Your lifetime stats (or open the Stats page)",
            run() {
                const s = window.BitStatistics.get();
                if (!s) throw new Error("Stats aren't ready yet.");
                print(`Eliminations ${s.killed} · Deaths ${s.deaths} · Best streak ${s.bestStreak} · Hits ${s.hits}/${s.bullets} projectiles · Sessions ${s.matches}`, "dim");
            },
        },
        daily: {
            args: "[reset]", help: "Daily reward status (reset: claim again, for testing)",
            run(a) {
                const D = window.BitDaily;
                if (String(a[0] || "").toLowerCase() === "reset") {
                    D.reset();
                    D.offer();
                    return print("Today's daily reward can be claimed again.", "ok");
                }
                const st = D.status();
                print(st.next ? `Waiting: day ${st.next.day} reward, ${st.next.coins} credits (streak ${st.next.streak}).`
                    : `Claimed today. Streak: ${st.streak} days (best ${st.best}). Come back tomorrow!`, "dim");
            },
        },
        unlockall: {help: "Own every plane and skin, max every upgrade",
            run: () => (window.BitCustomization && window.BitCustomization.unlockAll(), print(shop().unlockAll() + " (and every skin)", "ok"))},
        skin: {
            args: "<skin>", help: "Wear a skin you own (skins: list them)",
            run(a) {
                const S = window.BitCustomization, q = String(a[0] || "").toLowerCase().replace(/[^a-z]/g, "");
                const list = S.list.map(s => `${s.id}${S.state().owned.includes(s.id) ? " ✓" : ""}`).join(", ");
                const s = S.list.find(x => x.id === q || x.name.toLowerCase().replace(/[^a-z]/g, "") === q);
                if (!s) throw new Error("Customization: " + list);
                if (!S.equip(s.id)) throw new Error(`You don't own ${s.name} yet (${s.price.toLocaleString()} credits in the Customization tab).`);
                print(`Wearing ${s.name}.`, "ok");
            },
        },
        reset: {help: "Reset credits, planes and upgrades", run: () => print(shop().resetShop(), "ok")},
        heal: {
            help: "Repair your plane (single player)",
            run() {
                const plane = needSinglePlayer();
                plane.life = Math.max(plane.life, plane.maxLife || window.BitEngine.consts.h);
                print("Plane repaired.", "ok");
            },
        },
        refill: {
            help: "Full ammo, missiles and countermeasures (single player)",
            run() {
                const plane = needSinglePlayer();
                plane.ammo = plane.maxAmmo;
                plane.missiles = plane.maxMissiles;
                if (plane.maxFlares) plane.flares = plane.maxFlares;
                window.BitEngine.cockpit(plane);
                print("Reloaded.", "ok");
            },
        },
        god: {
            help: "Toggle: projectiles can't shoot you down (single player)",
            run() {
                const plane = needSinglePlayer();
                plane.godMode = !plane.godMode;
                if (plane.godMode) {
                    plane.savedLife = plane.life;
                    plane.life = 1e9;
                } else plane.life = plane.maxLife || window.BitEngine.consts.h;
                print(`God mode ${plane.godMode ? "on" : "off"} (until your next plane).`, "ok");
            },
        },
        maps: {help: "List maps", run: () => window.BitMaps.list.forEach(m => print(`${m.id.padEnd(12)} ${m.name}`, "dim"))},
        map: {
            args: "<map>", help: "Switch map now (single player)",
            run(a) {
                needSinglePlayer();
                const def = window.BitMaps.list.find(m => m.id === String(a[0] || "").toLowerCase());
                if (!def) throw new Error("Maps: " + window.BitMaps.list.map(m => m.id).join(", "));
                const W = window.BitEngine.world;
                W.map = window.BitMaps.get(def.id);
                W.terrainEntities.clear();
                W.atmosphere.length = 0;
                window.BitEngine.decorate(W);
                window.BitMaps.announce(W.map);
                print(`Map: ${def.name}`, "ok");
            },
        },
        mute: {help: "Sound off", run: () => (window.BitSound.setMuted(true), print("Sound off.", "ok"))},
        unmute: {help: "Sound on", run: () => (window.BitSound.setMuted(false), print("Sound on.", "ok"))},
        fps: {help: "Toggle the FPS counter", run: () => print(`FPS counter ${toggleFps() ? "on" : "off"}.`, "ok")},
        room: {
            help: "Show the online room code",
            run() {
                const b = document.querySelector(".room-banner");
                print(online() && b ? b.textContent : "Not in an online room.");
            },
        },
        ping: {
            help: "Your ping to the host (guests)",
            run() {
                const g = window.BitOnline && window.BitOnline.guestState;
                print(online() === "guest" && g && typeof g.rtt === "number" ? `${Math.round(g.rtt)} ms` : "Only players who joined a room have a ping.");
            },
        },
        js: {
            args: "<code>", help: "Run JavaScript",
            run(a, raw) {
                const code = raw.replace(/^\s*js\s+/i, "");
                const result = (0, eval)(code);
                print(String(result instanceof Object ? JSON.stringify(result) ?? result : result), "dim");
            },
        },
    };

    function run(raw) {
        const text = raw.trim();
        if (!text) return;
        print("> " + text, "cmd");
        history.push(text);
        if (history.length > 50) history.shift();
        hpos = history.length;
        const [name, ...args] = text.split(/\s+/);
        const cmd = COMMANDS[name.toLowerCase()];
        if (!cmd) return print(`Unknown command "${name}". Type: help`, "err");
        try {
            cmd.run(args, text);
        } catch (e) {
            print(e.message, "err");
        }
    }


    let fpsOn = false;

    function toggleFps() {
        fpsOn = !fpsOn;
        fpsBox.hidden = !fpsOn;
        if (fpsOn) {
            let frames = 0, last = performance.now();
            (function tick(t) {
                if (!fpsOn) return;
                frames++;
                if (t - last >= 500) {
                    fpsBox.textContent = Math.round(frames * 1000 / (t - last)) + " FPS";
                    frames = 0;
                    last = t;
                }
                requestAnimationFrame(tick);
            })(last);
        }
        return fpsOn;
    }


    function show() {
        open = true;
        el.hidden = false;
        input.focus();
    }

    function hide() {
        open = false;
        el.hidden = true;
        input.blur();
    }

    function complete() {
        const v = input.value.trim().toLowerCase();
        const matches = Object.keys(COMMANDS).filter(c => c.startsWith(v));
        if (matches.length === 1) input.value = matches[0] + " ";
        else if (matches.length > 1) print(matches.join("  "), "dim");
    }

    function init() {
        el = document.createElement("div");
        el.className = "activity-console";
        el.hidden = true;
        el.innerHTML = `<div class="con-out"></div><div class="con-in"><span>&gt;</span><input type="text" spellcheck="false" autocomplete="off" aria-label="Console command"></div>`;
        document.body.appendChild(el);
        out = el.querySelector(".con-out");
        input = el.querySelector("input");
        fpsBox = document.createElement("div");
        fpsBox.className = "fps-counter";
        fpsBox.hidden = true;
        document.body.appendChild(fpsBox);
        print('BitPlanes console. Type "help". Ctrl+Shift+K or ` to close.', "dim");

        window.addEventListener("keydown", ev => {
            const toggle = (ev.code === "KeyK" && ev.ctrlKey && ev.shiftKey) || (ev.code === "Backquote" && !ev.ctrlKey && !ev.altKey);
            if (toggle) {
                ev.preventDefault();
                ev.stopImmediatePropagation();
                open ? hide() : show();
                return;
            }
            if (!open) return;
            ev.stopImmediatePropagation();
            if (ev.code === "Escape") {
                ev.preventDefault();
                hide();
            } else if (ev.code === "Enter") {
                ev.preventDefault();
                run(input.value);
                input.value = "";
            } else if (ev.code === "ArrowUp" || ev.code === "ArrowDown") {
                ev.preventDefault();
                hpos = Math.max(0, Math.min(history.length, hpos + (ev.code === "ArrowUp" ? -1 : 1)));
                input.value = history[hpos] || "";
            } else if (ev.code === "Tab") {
                ev.preventDefault();
                complete();
            }
            if (document.activeElement !== input) input.focus();
        }, true);
    }

    window.BitConsole = {run, show, hide, isOpen: () => open};

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else init();
})();
