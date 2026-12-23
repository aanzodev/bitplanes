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
    let adminOk = "";
    function asAdmin(fn) {
        const code = adminCode();
        if (!code) throw new Error("Admin only. Type: admin <code>");
        if (adminOk && adminOk === code) return fn();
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
            adminOk = code;
            try {
                fn();
            } catch (e) {
                print(e.message, "err");
            }
        });
    }

    // Everyone can use these; every other command is admin only.
    const PUBLIC = new Set(["help", "clear", "admin", "fps", "room", "ping", "mute", "unmute"]);

    const COMMANDS = {
        help: {
            help: "List commands",
            run() {
                const admin = !!adminCode();
                Object.entries(COMMANDS).filter(([name]) => admin || PUBLIC.has(name))
                    .forEach(([name, c]) => print(`${(name + " " + (c.args || "")).padEnd(22)} ${c.help}`, "dim"));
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
                    adminOk = code;
                    print("Admin commands unlocked on this device. Type help to see them, or adminpanel.", "ok");
                });
            },
        },
        setlevel: {
            args: "<level>", help: "Admin: set your pilot level",
            run(a) {
                const P = window.BitProgress, max = (P && P.maxLevel) || 100;
                const n = Math.floor(number(a[0], "setlevel"));
                if (n < 1 || n > max) throw new Error(`Level must be 1 to ${max}.`);
                asAdmin(() => {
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
            args: "<n>", help: "Admin: level 500 with this many prestiges",
            run(a) {
                const P = window.BitProgress, n = Math.floor(number(a[0], "setprestige"));
                if (n < 0 || n > 999) throw new Error("Prestige must be 0 to 999.");
                asAdmin(() => {
                    P.setLevel(P.maxLevel, n);
                    print(n ? `You are now Prestige ${n}.` : `You are now level ${P.maxLevel}.`, "ok");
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
            args: "<pattern>", help: "Pick a pattern you own (none, camo, tiger, checkers, shark, flames…)",
            run(a) {
                const q = String(a[0] || "").toLowerCase();
                const pat = shop().patterns.find(x => (x.id || "none") === q || x.name.toLowerCase().replace(/\s+/g, "") === q);
                if (!pat) throw new Error("Patterns: " + shop().patterns.map(x => x.id || "none").join(", "));
                if (!shop().ownsPattern(pat.id)) throw new Error(`You don't own ${pat.name} yet (${pat.season ? "Battle Pass" : "Item Shop"}).`);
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
        aimbot: {
            help: "Toggle: your guns aim themselves at the plane ahead (3D Flight Mode: bots and online)",
            run() {
                const D = window.BitFlightMode;
                if (!D) throw new Error("3D Flight Mode isn't loaded.");
                D.aimbot = !D.aimbot;
                print(`Aimbot ${D.aimbot ? "on" : "off"}. Works in every 3D Flight Mode match, bots and online.`, "ok");
            },
        },
        adminpanel: {help: "Open the admin panel", run: () => openPanel()},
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
            if (PUBLIC.has(name.toLowerCase())) cmd.run(args, text);
            else asAdmin(() => cmd.run(args, text));
        } catch (e) {
            print(e.message, "err");
        }
    }

    // Admin panel: buttons for the admin commands. Each one runs through
    // the console, so the server still checks the admin code.
    const PANEL = [
        {title: "Pilot", rows: [
            {label: "Level", cmd: "setlevel", input: "1–500", value: "500"},
            {label: "Prestige", cmd: "setprestige", input: "0–999", value: "1"},
            {label: "Battle Pass tier", cmd: "settier", input: "0–100", value: "100"},
            {label: "Unlock every plane, pilot and upgrade", cmd: "unlockall"},
            {label: "Admin paints", cmd: "adminpaint all", button: "Unlock all"},
        ]},
        {title: "Credits", rows: [
            {label: "Add credits", cmd: "addcoins", input: "amount", value: "10000"},
            {label: "Set credits", cmd: "setcoins", input: "amount", value: "100000"},
            {label: "Give a plane", cmd: "give", input: "plane id", value: "f22", button: "Give"},
            {label: "Daily reward again", cmd: "daily reset"},
            {label: "Reset credits, planes and upgrades", cmd: "reset", danger: true},
        ]},
        {title: "In flight", rows: [
            {label: "Aimbot (3D: bots and online)", cmd: "aimbot", button: "Toggle", state: () => !!(window.BitFlightMode && window.BitFlightMode.aimbot)},
            {label: "God mode (2D)", cmd: "god", button: "Toggle"},
            {label: "Repair (2D)", cmd: "heal"},
            {label: "Reload (2D)", cmd: "refill"},
            {label: "Weather (2D)", cmd: "weather", input: "clear, rain, fog, storm", value: "storm"},
            {label: "Map (2D)", cmd: "map", input: "map id", value: ""},
            {label: "Skip match phase (online host)", cmd: "match skip"},
        ]},
    ];
    let panel = null;

    function openPanel() {
        if (!panel) {
            panel = document.createElement("div");
            panel.className = "admin-panel";
            panel.setAttribute("role", "dialog");
            panel.setAttribute("aria-label", "Admin panel");
            document.body.appendChild(panel);
            panel.addEventListener("click", ev => {
                if (ev.target.closest(".ap-close")) return (panel.hidden = true);
                const b = ev.target.closest(".ap-run");
                if (!b) return;
                const inp = b.parentElement.querySelector("input");
                if (b.dataset.danger && !confirm("Reset credits, planes and upgrades on this device?")) return;
                run(b.dataset.cmd + (inp ? " " + inp.value.trim() : ""));
                setTimeout(drawPanel, 50);
                setTimeout(drawPanel, 1500);
            });
            panel.addEventListener("keydown", ev => {
                ev.stopPropagation();
                if (ev.key === "Enter" && ev.target.matches("input")) ev.target.parentElement.querySelector(".ap-run").click();
                if (ev.key === "Escape") panel.hidden = true;
            });
        }
        drawPanel();
        panel.hidden = false;
        hide();
        print("Admin panel open.", "ok");
    }

    function drawPanel() {
        if (!panel) return;
        const esc = s => String(s).replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));
        const P = window.BitProgress, info = P && P.levelInfo ? P.levelInfo() : null, M = window.BitMarket;
        const lines = [...(out ? out.querySelectorAll(".con-line") : [])].slice(-4).map(l => `<div class="con-line ${l.className.replace("con-line", "")}">${esc(l.textContent)}</div>`).join("");
        panel.innerHTML = `<div class="ap-head"><b>🛠 Admin panel</b>
                <span>${info ? `Level ${info.level}${info.prestige ? " · Prestige " + info.prestige : ""}` : ""}${M ? ` · ${M.state().coins.toLocaleString()} credits` : ""}${window.BitBattlePass ? ` · Tier ${window.BitBattlePass.tier()}` : ""}</span>
                <button type="button" class="ap-close" aria-label="Close">×</button></div>
            <div class="ap-cols">${PANEL.map(s => `<section><h3>${s.title}</h3>${s.rows.map(r => `
                <div class="ap-row"><span>${r.label}${r.state ? ` <i class="ap-state ${r.state() ? "on" : ""}">${r.state() ? "ON" : "OFF"}</i>` : ""}</span>
                    ${r.input ? `<input type="text" placeholder="${esc(r.input)}" value="${esc(r.value)}" aria-label="${esc(r.label)}">` : ""}
                    <button type="button" class="ap-run ${r.danger ? "danger" : ""}" data-cmd="${esc(r.cmd)}" ${r.danger ? 'data-danger="1"' : ""}>${r.button || (r.input ? "Set" : "Run")}</button></div>`).join("")}</section>`).join("")}</div>
            <div class="ap-log">${lines}</div>`;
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

    window.BitConsole = {run, show, hide, isOpen: () => open, openPanel};

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else init();
})();
