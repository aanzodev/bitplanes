// Events: tournaments for prizes. Admins host them (name, prize, format, player limits,
// kill target, time limit); the server gives a join code to share. Players join with the
// code and stay on the website until it starts; leaving the website (or the match)
// takes them out. The winner gets the prize the moment they win.
//
// Formats: free-for-all, random teams, teams (a player makes a team and shares its
// team code) and a 1v1 knockout bracket. Anyone can watch a live event with a
// spectator camera; everyone in it sees how many are watching. The admin can delete
// an event at any time, even while it's being flown.
window.BitEvents = (function () {
    const PRIZES_KEY = "eventPrizes";
    let el, ws = null, ev = null, last = null, note = "", flying = false, watching = false, connecting = false, live = [], pendingWatch = null, switching = false;

    const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
    const D = () => window.BitFlightMode;
    const FORMATS = {
        ffa: {name: "Free-for-all", text: "Everyone against everyone."},
        random: {name: "Random teams", text: "Two teams, picked at random when it starts."},
        teams: {name: "Teams", text: "Two teams. A player makes a team and shares its team code; teammates join with it."},
        bracket: {name: "Bracket", text: "1v1 knockout duels, round after round, until one pilot is left."},
    };

    function serverUrl() {
        const O = window.BitOnline;
        return O && O.serverUrl ? O.serverUrl() : window.BitOnlineServer || "";
    }

    function adminCode() {
        try {
            return localStorage.getItem("adminCode") || "";
        } catch (e) {
            return "";
        }
    }

    function me() {
        const shop = window.BitMarket, sel = shop.selected(), S = window.BitCustomization, P = window.BitProgress;
        let name = "";
        try {
            name = ((document.querySelector('input[name="nickname"]') || {}).value || localStorage.getItem("nickname") || "").trim();
        } catch (e) {}
        name = name || "Pilot";
        return {name: name.slice(0, 16), plane: sel.id, color: shop.colorOf(sel), pattern: shop.patternOf(sel) || "", pilot: S ? S.selected().id : "",
            level: P ? P.levelInfo().badge : 1};
    }

    const WHY = {
        "no-event": "No event has that code. Check it and try again.",
        "started": "That event has already started.",
        "full-event": "That event is full.",
        "team-full": "That team is full.",
        "teams-full": "Both teams are already made. Ask a team owner for their team code.",
        "teams-empty": "Both teams need at least one pilot before it can start.",
        "no-teams": "This event doesn't use teams you make.",
        "busy": "You're already in an event. Leave it first.",
        "full": "The server has too many events right now. Try again later.",
        "too-few": "Not enough players yet.",
        "not-host": "Only the admin who made the event can do that.",
        "not-live": "That event isn't live right now.",
        "playing": "You're flying in this match, so you can't watch it.",
        "watch-full": "Too many people are watching that event.",
        "between-rounds": "The next round starts in a few seconds. Try again then.",
        "not-set": "No admin code is set on the server (ADMIN_CODE).",
        "slow-down": "Too many tries. Wait a minute.",
        "wrong": "Wrong admin code. Type admin <code> in the console (`) again.",
    };

    function bind(sock) {
        sock.onmessage = e => {
            try {
                handle(JSON.parse(e.data));
            } catch (x) {}
        };
        sock.onclose = () => {
            if (ws === sock) lost("The connection to the event server closed, so you're out of the event.");
        };
    }

    // The 3D match borrows the connection; this gives it back to the panel.
    const restore = () => ws && bind(ws);

    // One connection for the whole event: it stays open while the player waits on the
    // website, and the matches (and watching) run over it too.
    function connect(quiet) {
        if (ws && ws.readyState === 1) return Promise.resolve(ws);
        const url = serverUrl();
        if (!url) return Promise.reject(new Error("Events need the online server."));
        if (!quiet) {
            connecting = true;
            render();
        }
        return new Promise((resolve, reject) => {
            let sock;
            try {
                sock = new WebSocket(url);
            } catch (e) {
                connecting = false;
                return reject(new Error("Couldn't reach the online server."));
            }
            const timer = setTimeout(() => {
                connecting = false;
                try {
                    sock.close();
                } catch (e) {}
                reject(new Error("The online server didn't answer. Try again in a minute (it may be waking up)."));
            }, 20000);
            sock.onerror = () => {};
            sock.onopen = () => {
                clearTimeout(timer);
                connecting = false;
                ws = sock;
                bind(sock);
                resolve(sock);
            };
            sock.onclose = () => {
                clearTimeout(timer);
                connecting = false;
                reject(new Error("Couldn't reach the online server."));
            };
        });
    }

    function sendMsg(o) {
        if (ws && ws.readyState === 1) ws.send(JSON.stringify(o));
    }

    function lost(why) {
        ws = null;
        if (ev && ev.state !== "done" && (ev.you || ev.host)) note = why;
        if (ev && ev.state === "done") last = ev;
        ev = null;
        flying = watching = false;
        live = [];
        render();
        dot();
    }

    function claimed() {
        try {
            return JSON.parse(localStorage.getItem(PRIZES_KEY) || "[]");
        } catch (e) {
            return [];
        }
    }

    function givePrize(m) {
        const key = `${m.id}|${m.name}|${new Date().toDateString()}`, list = claimed();
        if (list.includes(key)) return;
        try {
            localStorage.setItem(PRIZES_KEY, JSON.stringify(list.concat(key).slice(-50)));
        } catch (e) {}
        const shop = window.BitMarket, parts = [];
        if (m.coins > 0) {
            shop.addCoins(m.coins);
            parts.push(`${Number(m.coins).toLocaleString()} credits`);
        }
        const plane = m.plane && shop.planes.find(p => p.id === m.plane);
        if (plane) {
            shop.give(plane.id);
            parts.push(`the ${plane.name}`);
        }
        const P = window.BitProgress;
        if (P && P.toast) P.toast(`🏆 You won <b>${esc(m.name)}</b>!${parts.length ? ` Prize: ${esc(parts.join(" and "))}.` : ""}`, "level", 7000);
    }

    // Only someone flying in it, hosting it or watching it keeps an event's state.
    const mine = e => !!(e && (e.you || e.host || e.watching != null));

    function handle(m) {
        if (m.op === "ev-state" || m.op === "ev-end") {
            ev = mine(m.ev) || flying ? m.ev : null;
            if (m.op === "ev-end" || (ev && ev.state === "done")) last = m.ev;
            if (m.op === "ev-state") note = "";
            if (flying && D() && D().eventUpdate) D().eventUpdate(m.ev);
        } else if (m.op === "ev-prize") givePrize(m);
        else if (m.op === "ev-go") go(m);
        else if (m.op === "ev-watch-go") watch(m);
        else if (m.op === "ev-list") live = m.list || [];
        else if (m.op === "ev-duel-end") {
            if (flying && !watching && D()) D().eventNotice(m.won ? `<b>✅ You won the duel!</b><br>${m.why === "left" ? "Your opponent left. " : m.why === "coin" ? "It was a draw, so a coin toss picked you. " : ""}You're through to the next round.`
                : `<b>You're out of the bracket</b><br>${m.why === "coin" ? "It was a draw and the coin toss went the other way. " : ""}You can stay and watch the rest.`, 4500);
        } else if (m.op === "ev-watch-end") {
            if (flying && watching && D()) D().eventNotice("<b>That duel is over</b><br>Pick another match to watch in the Events tab.", 3500);
        } else if (m.op === "ev-err") {
            note = WHY[m.why] || "Something went wrong.";
            if (m.why === "started" && m.live) {
                note = "That event has already started, but you can watch it live.";
                pendingWatch = m.id;
            }
        } else if (m.op === "ev-kicked") {
            note = m.why || "You're out of the event.";
            if (m.deleted && last && ev && last.id === ev.id) last = null;
            ev = null;
            if (flying && D()) D().eventNotice(`<b>${esc(note)}</b>`, 3000);
        } else if (m.op === "ev-closed") {
            ev = null;
            if (m.deleted) last = null;
            note = m.deleted ? "Event deleted. The match stopped for everyone and nobody got the prize." : "Event closed.";
        }
        render();
        dot();
    }

    // Leaving a 3D match or the spectator camera. Leaving a live match on purpose takes
    // the pilot out of the event; after a duel or at the end, they stay.
    function landed(why) {
        if (switching) return;
        const wasWatching = watching;
        flying = watching = false;
        if (why === "lost") return lost("The connection to the event server closed, so you're out of the event.");
        if (wasWatching) {
            sendMsg({op: "ev-unwatch"});
            if (ev && !ev.you && !ev.host) ev = null;
        } else if (ev && ev.state === "live" && ev.match != null) {
            sendMsg({op: "ev-leave"});
            note = "You left the match, so you're out of the event.";
            ev = null;
        }
        if (ev && ev.state === "done") last = ev;
        el.hidden = false;
        document.querySelectorAll(".lobby-nav .nav-tab").forEach(t => t.classList.toggle("active", t.classList.contains("open-events")));
        render();
        dot();
        list();
    }

    // Going from one flight straight into another (watching, then the next duel).
    function endFlight() {
        if (!D() || !D().state || !D().state()) return;
        switching = true;
        try {
            D().stop();
        } finally {
            switching = false;
        }
    }

    function hideLobby() {
        el.hidden = true;
        document.querySelectorAll(".panel-backdrop").forEach(p => p.classList.contains("events") || (p.hidden = true));
    }

    // The admin started the event (or the next bracket round): fly straight into the sky.
    async function go(m) {
        if (!D() || !D().startEvent) return;
        const info = Object.assign({}, ev || {}, {id: m.id});
        endFlight();
        flying = true;
        watching = false;
        hideLobby();
        const ok = await D().startEvent(info, ws, handle, landed, {match: m.match, team: m.team, restore});
        if (!ok) {
            flying = false;
            sendMsg({op: "ev-leave"});
            note = "Couldn't start the 3D match, so you left the event.";
            ev = null;
            el.hidden = false;
            render();
        }
    }

    // Watch a live event with the spectator camera.
    async function watch(m) {
        if (!D() || !D().startEvent) return;
        const entry = live.find(x => x.id === m.id) || {};
        const info = Object.assign({name: "the event", format: entry.format, prize: entry.prize, players: [], teams: []}, entry.name ? {name: entry.name} : {},
            ev && ev.id === m.id ? ev : {}, {id: m.id});
        endFlight();
        flying = watching = true;
        hideLobby();
        const ok = await D().startEvent(info, ws, handle, landed, {watch: true, match: m.match, restore});
        if (!ok) {
            flying = watching = false;
            sendMsg({op: "ev-unwatch"});
            note = "Couldn't open the spectator camera.";
            el.hidden = false;
            render();
        }
    }

    async function askWatch(id, match) {
        try {
            await connect();
        } catch (e) {
            return ((note = e.message), render());
        }
        note = "";
        pendingWatch = null;
        sendMsg({op: "ev-watch", id, match});
    }

    async function create(form) {
        const code = adminCode();
        if (!code) return ((note = "Admin only."), render());
        const f = new FormData(form), maps = (D() && D().MAPS) || [];
        let map = f.get("map") || "";
        if (!map && maps.length) map = maps[Math.floor(Math.random() * maps.length)].id;
        try {
            await connect();
        } catch (e) {
            return ((note = e.message), render());
        }
        sendMsg({op: "ev-create", admin: code, name: f.get("name"), format: f.get("format") || "ffa", coins: Number(f.get("coins")) || 0, plane: f.get("plane") || "",
            min: Number(f.get("min")), max: Number(f.get("max")), kills: Number(f.get("kills")), minutes: Number(f.get("minutes")), map,
            fly: f.get("fly") === "on", pilot: me()});
    }

    async function join(code) {
        code = String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
        if (code.length < 4) return ((note = "Type the event code."), render());
        try {
            await connect();
        } catch (e) {
            return ((note = e.message), render());
        }
        pendingWatch = null;
        sendMsg({op: "ev-join", code, pilot: me()});
    }

    function leave() {
        sendMsg({op: "ev-leave"});
        ev = null;
        note = "You left the event.";
        render();
        dot();
    }

    function deleteEvent() {
        if (!ev || !ev.host) return;
        if (!confirm(`Delete "${ev.name}"?\n\nIt stops for everyone straight away${ev.state === "live" ? ", in the middle of the match," : ""} and nobody gets the prize.`)) return;
        sendMsg({op: "ev-delete"});
        if (flying && D()) D().stop();
    }

    function prizeText(p) {
        const shop = window.BitMarket, plane = p.plane && shop.planes.find(x => x.id === p.plane), parts = [];
        if (p.coins) parts.push(`${Number(p.coins).toLocaleString()} <i class="coin"></i>`);
        if (plane) parts.push(`✈️ ${esc(plane.name)}`);
        return parts.join(" + ") || "Bragging rights";
    }

    function mapName(id) {
        const m = D() && D().MAPS && D().MAPS.find(x => x.id === id);
        return m ? m.name : "";
    }

    const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

    function playersHtml(e, host) {
        const team = id => (e.teams || []).find(t => t.id === id);
        return `<ol class="ev-players">${e.players.map(p => `<li class="${p.id === e.you ? "me" : ""}${p.left ? " gone" : ""}${p.out ? " out" : ""}">
            ${p.team ? `<i class="ev-team-dot ${esc(p.team)}" title="${esc((team(p.team) || {}).name || p.team)}"></i>` : ""}
            <span class="ev-p-name">${esc(p.name)}${p.id === e.you ? " (you)" : ""}</span><small>LV ${p.level}</small>
            ${e.state !== "lobby" ? `<b>${plural(p.kills, "kill")}</b>` : ""}${p.left ? "<small>left</small>" : p.out ? "<small>out</small>" : ""}
            ${host && e.state === "lobby" && p.id !== e.you ? `<button type="button" class="pill ev-kick" data-id="${esc(p.id)}">Remove</button>` : ""}</li>`).join("")
            || `<li class="ev-empty">Nobody has joined yet.</li>`}</ol>`;
    }

    // Teams: who's on each, the team code for its owner, and making a team.
    function teamsHtml(e) {
        if (e.format === "random") return e.state === "lobby" ? `<p class="shop-note">🎲 Teams are picked at random when the event starts.</p>` : teamBoxes(e);
        if (e.format !== "teams") return "";
        const meP = e.players.find(p => p.id === e.you), owns = (e.teams || []).some(t => t.owner === e.you);
        let html = teamBoxes(e);
        if (e.state === "lobby" && meP) {
            if (!owns && (e.teams || []).length < 2) html += `<form class="ev-team-make"><input name="team" maxlength="20" placeholder="Team name" autocomplete="off"><button type="submit" class="pill">Make a team</button></form>`;
            if (!meP.team) html += `<form class="ev-team-join"><input name="code" maxlength="8" placeholder="TEAM CODE" autocomplete="off" spellcheck="false"><button type="submit" class="pill">Join a team</button></form>
                <p class="shop-note">Pilots without a team fill up the smaller team when it starts.</p>`;
        }
        return html;
    }

    function teamBoxes(e) {
        const ts = e.teams || [];
        if (!ts.length) return e.state === "lobby" ? `<p class="shop-note">No teams yet. A player makes a team and shares its team code with their teammates (up to ${e.teamCap} a team).</p>` : "";
        return `<div class="ev-teams">${ts.map(t => {
            const who = e.players.filter(p => p.team === t.id && !p.left);
            return `<div class="ev-team ${esc(t.id)}"><div class="ev-team-head"><b>${esc(t.name)}</b>${e.state !== "lobby" ? `<span>${plural(t.kills, "kill")}</span>` : `<small>${t.size} / ${e.teamCap}</small>`}</div>
                ${t.code ? `<div class="ev-code small"><small>${t.owner === e.you ? "Your team code: share it with your teammates" : "Team code"}</small><b>${esc(t.code)}</b><button type="button" class="pill ev-copy" data-code="${esc(t.code)}">Copy</button><button type="button" class="pill ev-copy ev-copy-link" data-code="${esc(linkFor(t.code))}">🔗 Copy link</button></div>` : ""}
                <small class="ev-team-list">${who.map(p => esc(p.name) + (p.id === t.owner ? " ★" : "")).join(", ") || "Nobody yet"}</small></div>`;
        }).join("")}</div>`;
    }

    // The bracket: each round's duels, with the scores and the winners.
    function bracketHtml(e) {
        if (e.format !== "bracket" || !e.matches || !e.matches.length) return e.format === "bracket" && e.state === "lobby" ? `<p class="shop-note">⚔️ Pilots are paired at random for 1v1 duels. Winners go through until one is left.</p>` : "";
        const rounds = [...new Set(e.matches.map(m => m.round))];
        const side = (m, x) => x ? `<span class="${m.winner === x.id ? "won" : m.state === "done" ? "lost" : ""}${x.id === e.you ? " me" : ""}">${esc(x.name)}<b>${m.bye ? "" : x.score}</b></span>` : "";
        return `<div class="ev-bracket">${rounds.map(r => `<div class="ev-round"><h4>${r === rounds[rounds.length - 1] && e.state === "done" && e.matches.filter(m => m.round === r && !m.bye).length === 1 ? "Final" : "Round " + r}</h4>
            ${e.matches.filter(m => m.round === r).map(m => `<div class="ev-duel ${m.state}${m.bye ? " bye" : ""}">${side(m, m.a)}${m.bye ? `<small>bye: straight through</small>` : side(m, m.b)}
                ${m.state === "live" ? `<small class="ev-duel-live">● Live${m.sudden ? " · sudden death" : ""}${m.left != null ? ` · ${Math.floor(m.left / 60)}:${String(m.left % 60).padStart(2, "0")}` : ""}</small>${e.match !== m.n ? `<button type="button" class="pill ev-watch" data-id="${e.id}" data-match="${m.n}">👁 Watch</button>` : ""}` : ""}
                ${m.why === "coin" ? `<small>draw: coin toss</small>` : m.why === "left" ? `<small>opponent left</small>` : ""}</div>`).join("")}</div>`).join("")}</div>`;
    }

    function statusText(e) {
        const n = e.players.filter(p => !p.left).length, mm = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
        if (e.state === "lobby") return n >= e.min ? `Ready: ${n} of ${e.max} pilots.` : `Waiting for pilots: ${n} joined, ${e.min} needed (max ${e.max}).`;
        if (e.state === "live") {
            if (e.format !== "bracket") return `Live · ${e.left != null ? mm(e.left) + " left" : ""}`;
            const meP = e.players.find(p => p.id === e.you), liveN = (e.matches || []).filter(m => m.state === "live").length;
            return `Live · round ${e.round}${liveN ? "" : " is over, the next one starts in a moment"}${meP ? (meP.out ? " · you're out, but you can watch" : e.match == null && liveN ? " · you're through, waiting for the others" : "") : ""}`;
        }
        if (e.winner) return e.winner.team ? `🏆 Team ${esc(e.winner.name)} won with ${plural(e.winner.kills, "kill")}.` : `🏆 ${esc(e.winner.name)} won with ${plural(e.winner.kills, "kill")}.`;
        return e.why === "cancelled" ? "The admin ended the event." : "It ended with no winner.";
    }

    function eventHtml(e) {
        const host = e.host, n = e.players.filter(p => !p.left).length, fmt = FORMATS[e.format] || FORMATS.ffa;
        const goal = e.format === "bracket" ? `Win duels: first to ${plural(e.kills, "kill")}, or the most in ${e.minutes} min (a draw goes to sudden death)`
            : e.format === "ffa" ? `First to ${e.kills} kills, or most kills in ${e.minutes} min` : `First team to ${e.kills} kills, or the most in ${e.minutes} min`;
        const canWatch = e.state === "live" && e.format !== "bracket" && e.match == null && e.watching == null;
        return `<div class="ev-card ev-${e.state}">
            <div class="ev-head"><h3>🏆 ${esc(e.name)}</h3>${e.viewers ? `<span class="ev-viewers">👁 ${e.viewers} watching</span>` : ""}<span class="ev-state">${e.state === "lobby" ? "Lobby" : e.state === "live" ? "Live" : "Finished"}</span></div>
            <div class="ev-facts">
                <div><small>Prize</small><b>${prizeText(e.prize)}</b></div>
                <div><small>Format</small><b>${fmt.name}</b></div>
                <div><small>To win</small><b>${goal}</b></div>
                <div><small>Pilots</small><b>${e.min}–${e.max}</b></div>
                ${mapName(e.map) ? `<div><small>Map</small><b>${esc(mapName(e.map))}</b></div>` : ""}
            </div>
            ${host && e.code ? `<div class="ev-code"><small>Join code: share it with the players</small><b>${esc(e.code)}</b><button type="button" class="pill ev-copy" data-code="${esc(e.code)}">Copy</button><button type="button" class="pill ev-copy ev-copy-link" data-code="${esc(linkFor(e.code))}">🔗 Copy link</button>
                <small class="ev-link">${e.state === "lobby" ? "The link opens BitPlanes and joins the event." : "The link opens BitPlanes; the event has started, so it offers to watch it live."}</small></div>` : ""}
            <p class="ev-status">${statusText(e)}</p>
            ${teamsHtml(e)}
            ${bracketHtml(e)}
            ${playersHtml(e, host)}
            ${e.state === "lobby" && e.you ? `<p class="shop-note">Stay on the website: leaving it takes you out of the event. The match starts by itself when the admin starts it.</p>` : ""}
            <div class="ev-actions">
                ${host && e.state === "lobby" ? `<button type="button" class="btn ev-start" ${n >= e.min ? "" : "disabled"}>Start the event</button>` : ""}
                ${canWatch ? `<button type="button" class="btn ev-watch" data-id="${e.id}">👁 Watch live</button>` : ""}
                ${host && e.state !== "done" ? `<button type="button" class="pill ev-cancel">${e.state === "live" ? "End it now" : "Close the event"}</button>` : ""}
                ${host && e.state !== "done" ? `<button type="button" class="pill danger ev-delete" title="Stops it for everyone; nobody gets the prize">Delete event</button>` : ""}
                ${!host && e.you && e.state === "lobby" ? `<button type="button" class="pill ev-leave">Leave</button>` : ""}
                ${!host && e.you && e.state === "live" && e.match == null ? `<button type="button" class="pill ev-leave">Leave the event</button>` : ""}
                ${e.state === "done" ? `<button type="button" class="pill ev-done">OK</button>` : ""}
            </div>
        </div>`;
    }

    // Events being flown right now: anyone can watch them.
    function liveHtml() {
        const list = live.filter(x => !ev || x.id !== ev.id);
        if (!list.length) return "";
        return `<div class="ev-livenow"><h3>🔴 Live now</h3>${list.map(x => `<div class="ev-livenow-row">
            <div><b>${esc(x.name)}</b><small>${(FORMATS[x.format] || FORMATS.ffa).name} · ${plural(x.players, "pilot")}${x.format === "bracket" && x.round ? ` · round ${x.round}` : ""} · ${prizeText(x.prize)}</small></div>
            ${x.viewers ? `<span class="ev-viewers">👁 ${x.viewers}</span>` : ""}
            <button type="button" class="pill ev-watch" data-id="${x.id}" ${x.matches.length ? "" : "disabled title=\"Between rounds\""}>👁 Watch</button></div>`).join("")}</div>`;
    }

    function formHtml() {
        const shop = window.BitMarket, maps = (D() && D().MAPS) || [];
        return `<form class="ev-form">
            <h3>Host an event <small>(admin)</small></h3>
            <label>Name<input name="name" maxlength="40" value="Friday Tournament" required></label>
            <label>Format<select name="format">${Object.entries(FORMATS).map(([id, f]) => `<option value="${id}">${f.name}: ${f.text}</option>`).join("")}</select></label>
            <div class="ev-row">
                <label>Prize credits<input name="coins" type="number" min="0" max="1000000" step="1" value="10000"></label>
                <label>Prize plane<select name="plane"><option value="">None</option>${shop.planes.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join("")}</select></label>
            </div>
            <div class="ev-row">
                <label>Min players<input name="min" type="number" min="2" max="16" value="2"></label>
                <label>Max players<input name="max" type="number" min="2" max="16" value="8"></label>
            </div>
            <div class="ev-row">
                <label><span class="ev-kills-label">Kills to win</span><input name="kills" type="number" min="1" max="100" value="10"></label>
                <label><span class="ev-time-label">Time limit (min)</span><input name="minutes" type="number" min="1" max="60" value="10"></label>
            </div>
            <label>Map<select name="map"><option value="">Random</option>${maps.map(m => `<option value="${m.id}">${esc(m.name)}</option>`).join("")}</select></label>
            <label class="ev-check"><input type="checkbox" name="fly"> I'll fly in it too</label>
            <p class="shop-note">Team events: the prize goes to every pilot on the winning team. Brackets: the kills and time are for each duel.</p>
            <button type="submit" class="btn">Create the event</button>
        </form>`;
    }

    function render() {
        if (!el || el.hidden) return;
        const body = el.querySelector(".ev-body");
        const shown = ev || last;
        // Don't rebuild a form someone is typing in.
        const typing = body.contains(document.activeElement) && /INPUT|SELECT/.test(document.activeElement.tagName);
        if (typing && body.dataset.view === (ev ? "event" : "home") && !note) {
            const card = body.querySelector(".ev-card");
            if (card && shown && !document.activeElement.closest(".ev-card")) card.outerHTML = eventHtml(shown);
            return;
        }
        let html = note ? `<p class="ev-note">${esc(note)}${pendingWatch ? ` <button type="button" class="pill ev-watch" data-id="${pendingWatch}">👁 Watch it</button>` : ""}</p>` : "";
        if (connecting) html += `<p class="shop-note">Connecting to the event server…</p>`;
        if (shown) html += eventHtml(shown);
        if (!ev) {
            html += liveHtml();
            html += `<form class="ev-join">
                <h3>Join a tournament</h3>
                <p class="shop-note">Events are for players with a code: the event code from the host, or a team code from a team owner.</p>
                <div class="ev-join-row"><input name="code" maxlength="8" placeholder="CODE" autocomplete="off" spellcheck="false"><button type="submit" class="btn">Join</button></div>
            </form>`;
            if (adminCode()) html += formHtml();
        }
        if (!serverUrl()) html = `<p class="shop-note">Events need the online server.</p>`;
        body.dataset.view = ev ? "event" : "home";
        body.innerHTML = html;
    }

    function dot() {
        const d = document.querySelector(".open-events .nav-dot");
        if (d) d.hidden = !((ev && ev.state === "live" && ev.you && !flying) || live.length);
    }

    // Ask the server which events are live, so anyone can watch them.
    function list() {
        if (!serverUrl() || el.hidden) return;
        connect(true).then(() => sendMsg({op: "ev-list"})).catch(() => {});
    }

    function open() {
        el.hidden = false;
        document.querySelectorAll(".lobby-nav .nav-tab").forEach(t => t.classList.toggle("active", t.classList.contains("open-events")));
        render();
        list();
    }

    function close(keepTabs) {
        el.hidden = true;
        if (!keepTabs) document.querySelectorAll(".lobby-nav .nav-tab").forEach((t, i) => t.classList.toggle("active", i === 0));
        if (ev && ev.state === "done") ev = null;
    }

    // A link that opens BitPlanes and joins the event (or team) with this code. It keeps a
    // custom server (?server=) so a link from a test server points at the same one.
    function linkFor(code) {
        const u = new URL(location.pathname, location.origin), server = new URLSearchParams(location.search).get("server");
        if (server) u.searchParams.set("server", server);
        u.searchParams.set("event", code);
        return u.toString();
    }

    function copy(text) {
        const fallback = () => {
            const ta = document.createElement("textarea");
            ta.value = text;
            ta.style.cssText = "position:fixed;opacity:0";
            document.body.appendChild(ta);
            ta.select();
            let ok = false;
            try {
                ok = document.execCommand("copy");
            } catch (e) {}
            ta.remove();
            return ok;
        };
        if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text).then(() => true, fallback);
        return Promise.resolve(fallback());
    }

    // Opened from an event link (?event=CODE): go to the Events tab and join it.
    function fromLink() {
        const params = new URLSearchParams(location.search), code = (params.get("event") || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
        if (!code) return;
        params.delete("event");
        try {
            history.replaceState(null, "", location.pathname + (params.toString() ? "?" + params : "") + location.hash);
        } catch (e) {}
        if (!serverUrl()) return;
        // Let the lobby fill in the pilot's name and plane first.
        setTimeout(() => {
            open();
            join(code);
        }, 400);
    }

    function init() {
        el = document.createElement("div");
        el.className = "events panel-backdrop";
        el.hidden = true;
        el.innerHTML = `<div class="panel" role="dialog" aria-label="Events">
            <div class="shop-header"><h2>Events</h2><button type="button" class="close-shop ev-close" aria-label="Close">×</button></div>
            <div class="ev-body"></div>
        </div>`;
        document.body.appendChild(el);
        el.addEventListener("click", e => {
            const t = e.target;
            if (t === el || t.closest(".ev-close")) return close();
            if (t.closest(".ev-start")) sendMsg({op: "ev-start"});
            else if (t.closest(".ev-cancel")) sendMsg({op: "ev-cancel"});
            else if (t.closest(".ev-delete")) deleteEvent();
            else if (t.closest(".ev-leave")) leave();
            else if (t.closest(".ev-kick")) sendMsg({op: "ev-kick", id: t.closest(".ev-kick").dataset.id});
            else if (t.closest(".ev-watch")) {
                const b = t.closest(".ev-watch");
                askWatch(Number(b.dataset.id), b.dataset.match != null ? Number(b.dataset.match) : undefined);
            } else if (t.closest(".ev-done")) {
                last = null;
                if (ev && ev.state === "done") {
                    if (ev.you || ev.host) sendMsg({op: "ev-leave"});
                    ev = null;
                }
                render();
            } else if (t.closest(".ev-copy")) {
                const b = t.closest(".ev-copy");
                copy(b.dataset.code).then(ok => {
                    b.textContent = ok ? "Copied!" : "Couldn't copy";
                    if (!ok) prompt("Copy this:", b.dataset.code);
                });
            }
        });
        el.addEventListener("submit", e => {
            e.preventDefault();
            note = "";
            const f = e.target;
            if (f.classList.contains("ev-join") || f.classList.contains("ev-team-join")) join(f.code.value);
            else if (f.classList.contains("ev-form")) create(f);
            else if (f.classList.contains("ev-team-make")) sendMsg({op: "ev-team", name: f.team.value});
        });
        el.addEventListener("change", e => {
            // Brackets: the kills and the time limit are for each duel.
            if (e.target.name !== "format") return;
            const f = e.target.form, duel = e.target.value === "bracket";
            f.querySelector(".ev-kills-label").textContent = duel ? "Kills to win a duel" : e.target.value === "ffa" ? "Kills to win" : "Team kills to win";
            f.querySelector(".ev-time-label").textContent = duel ? "Each duel (min)" : "Time limit (min)";
            if (duel && Number(f.kills.value) > 5) f.kills.value = "3";
            if (duel && Number(f.minutes.value) > 5) f.minutes.value = "4";
        });
        document.addEventListener("keydown", e => e.key === "Escape" && !el.hidden && close());
        document.addEventListener("click", e => {
            const t = e.target.closest && e.target.closest(".lobby-nav .nav-tab, .open-events");
            if (!t) return;
            if (t.classList.contains("open-events")) open();
            else if (!el.hidden) close(true);
        });
        // Closing the page takes the player out of the event straight away.
        window.addEventListener("pagehide", () => {
            if (ws) sendMsg({op: "ev-leave"});
        });
        setInterval(() => {
            if (ev && ev.state === "live" && !el.hidden) render();
        }, 1000);
        setInterval(() => {
            if (!ev || ev.state === "done") list();
        }, 5000);
    }

    const boot = () => {
        init();
        fromLink();
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
    else boot();

    return {open, close, state: () => ev, join, watch: askWatch, deleteEvent, live: () => live};
})();
