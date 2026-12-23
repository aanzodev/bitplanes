// Events: tournaments for prizes. Admins host them (name, prize, player limits, kill
// target, time limit); the server gives a join code to share. Players join with the
// code and stay on the website until it starts; leaving the website (or the match)
// takes them out. The winner gets the prize the moment they win.
window.BitEvents = (function () {
    const PRIZES_KEY = "eventPrizes";
    let el, ws = null, ev = null, last = null, note = "", flying = false, connecting = false;

    const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
    const D = () => window.BitFlightMode;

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
        "busy": "You're already in an event. Leave it first.",
        "full": "The server has too many events right now. Try again later.",
        "too-few": "Not enough players yet.",
        "not-host": "Only the admin who made the event can do that.",
        "not-set": "No admin code is set on the server (ADMIN_CODE).",
        "slow-down": "Too many tries. Wait a minute.",
        "wrong": "Wrong admin code. Type admin <code> in the console (`) again.",
    };

    // One connection for the whole event: it stays open while the player waits on the
    // website, and the match runs over it too.
    function connect() {
        if (ws && ws.readyState === 1) return Promise.resolve(ws);
        const url = serverUrl();
        if (!url) return Promise.reject(new Error("Events need the online server."));
        connecting = true;
        render();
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
            sock.onopen = () => {
                clearTimeout(timer);
                connecting = false;
                ws = sock;
                resolve(sock);
            };
            sock.onerror = () => {};
            sock.onmessage = e => {
                try {
                    handle(JSON.parse(e.data));
                } catch (x) {}
            };
            sock.onclose = () => {
                clearTimeout(timer);
                if (connecting) {
                    connecting = false;
                    reject(new Error("Couldn't reach the online server."));
                }
                if (ws === sock) lost("The connection to the event server closed, so you're out of the event.");
            };
        });
    }

    function sendMsg(o) {
        if (ws && ws.readyState === 1) ws.send(JSON.stringify(o));
    }

    function lost(why) {
        ws = null;
        if (ev && ev.state !== "done") note = why;
        if (ev && ev.state === "done") last = ev;
        ev = null;
        flying = false;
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

    function handle(m) {
        if (m.op === "ev-state") {
            ev = m.ev;
            note = "";
            if (flying && D() && D().eventUpdate) D().eventUpdate(ev);
        } else if (m.op === "ev-end") {
            ev = m.ev;
            last = ev;
            if (flying && D() && D().eventUpdate) D().eventUpdate(ev);
        } else if (m.op === "ev-prize") givePrize(m);
        else if (m.op === "ev-go") go(m);
        else if (m.op === "ev-err") note = WHY[m.why] || "Something went wrong.";
        else if (m.op === "ev-kicked") {
            note = m.why || "You're out of the event.";
            ev = null;
        } else if (m.op === "ev-closed") {
            ev = null;
            note = "Event closed.";
        }
        render();
        dot();
    }

    // The admin started the event: everyone in it flies straight into its sky.
    async function go(m) {
        if (!ev || !ev.you || !D() || !D().startEvent) return;
        flying = true;
        el.hidden = true;
        document.querySelectorAll(".panel-backdrop").forEach(p => p.classList.contains("events") || (p.hidden = true));
        const ok = await D().startEvent(Object.assign({}, ev, {id: m.id}), ws, handle, () => {
            // Leaving the match takes the pilot out of the event (the connection closes).
            flying = false;
            if (ev && ev.state === "done") last = ev;
            ws = null;
            ev = null;
            el.hidden = false;
            render();
            dot();
        });
        if (!ok) {
            flying = false;
            sendMsg({op: "ev-leave"});
            note = "Couldn't start the 3D match, so you left the event.";
            el.hidden = false;
            render();
        }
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
        sendMsg({op: "ev-create", admin: code, name: f.get("name"), coins: Number(f.get("coins")) || 0, plane: f.get("plane") || "",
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
        sendMsg({op: "ev-join", code, pilot: me()});
    }

    function leave() {
        sendMsg({op: "ev-leave"});
        ev = null;
        note = "You left the event.";
        render();
        dot();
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

    function playersHtml(e, host) {
        return `<ol class="ev-players">${e.players.map(p => `<li class="${p.id === e.you ? "me" : ""}${p.left ? " gone" : ""}">
            <span class="ev-p-name">${esc(p.name)}${p.id === e.you ? " (you)" : ""}</span><small>LV ${p.level}</small>
            ${e.state !== "lobby" ? `<b>${p.kills} kill${p.kills === 1 ? "" : "s"}</b>` : ""}${p.left ? "<small>left</small>" : ""}
            ${host && e.state === "lobby" && p.id !== e.you ? `<button type="button" class="pill ev-kick" data-id="${esc(p.id)}">Remove</button>` : ""}</li>`).join("")
            || `<li class="ev-empty">Nobody has joined yet.</li>`}</ol>`;
    }

    function eventHtml(e) {
        const host = e.host, n = e.players.filter(p => !p.left).length;
        const mm = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
        let status;
        if (e.state === "lobby") status = n >= e.min ? `Ready: ${n} of ${e.max} pilots.` : `Waiting for pilots: ${n} joined, ${e.min} needed (max ${e.max}).`;
        else if (e.state === "live") status = `Live · ${e.left != null ? mm(e.left) + " left" : ""}`;
        else status = e.winner ? `🏆 ${esc(e.winner.name)} won with ${e.winner.kills} kill${e.winner.kills === 1 ? "" : "s"}.`
            : e.why === "cancelled" ? "The admin ended the event." : "It ended with no winner.";
        return `<div class="ev-card ev-${e.state}">
            <div class="ev-head"><h3>🏆 ${esc(e.name)}</h3><span class="ev-state">${e.state === "lobby" ? "Lobby" : e.state === "live" ? "Live" : "Finished"}</span></div>
            <div class="ev-facts">
                <div><small>Prize</small><b>${prizeText(e.prize)}</b></div>
                <div><small>To win</small><b>First to ${e.kills} kills, or most kills in ${e.minutes} min</b></div>
                <div><small>Pilots</small><b>${e.min}–${e.max}</b></div>
                ${mapName(e.map) ? `<div><small>Map</small><b>${esc(mapName(e.map))}</b></div>` : ""}
            </div>
            ${host && e.code ? `<div class="ev-code"><small>Join code: share it with the players</small><b>${esc(e.code)}</b><button type="button" class="pill ev-copy" data-code="${esc(e.code)}">Copy</button></div>` : ""}
            <p class="ev-status">${status}</p>
            ${playersHtml(e, host)}
            ${e.state === "lobby" && e.you ? `<p class="shop-note">Stay on the website: leaving it takes you out of the event. The match starts by itself when the admin starts it.</p>` : ""}
            <div class="ev-actions">
                ${host && e.state === "lobby" ? `<button type="button" class="btn ev-start" ${n >= e.min ? "" : "disabled"}>Start the event</button>` : ""}
                ${host && e.state !== "done" ? `<button type="button" class="pill ev-cancel">${e.state === "live" ? "End it now" : "Close the event"}</button>` : ""}
                ${!host && e.state === "lobby" ? `<button type="button" class="pill ev-leave">Leave</button>` : ""}
                ${e.state === "done" ? `<button type="button" class="pill ev-done">OK</button>` : ""}
            </div>
        </div>`;
    }

    function formHtml() {
        const shop = window.BitMarket, maps = (D() && D().MAPS) || [];
        return `<form class="ev-form">
            <h3>Host an event <small>(admin)</small></h3>
            <label>Name<input name="name" maxlength="40" value="Friday Tournament" required></label>
            <div class="ev-row">
                <label>Prize credits<input name="coins" type="number" min="0" max="1000000" step="1" value="10000"></label>
                <label>Prize plane<select name="plane"><option value="">None</option>${shop.planes.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join("")}</select></label>
            </div>
            <div class="ev-row">
                <label>Min players<input name="min" type="number" min="2" max="16" value="2"></label>
                <label>Max players<input name="max" type="number" min="2" max="16" value="8"></label>
            </div>
            <div class="ev-row">
                <label>Kills to win<input name="kills" type="number" min="1" max="100" value="10"></label>
                <label>Time limit (min)<input name="minutes" type="number" min="1" max="60" value="10"></label>
            </div>
            <label>Map<select name="map"><option value="">Random</option>${maps.map(m => `<option value="${m.id}">${esc(m.name)}</option>`).join("")}</select></label>
            <label class="ev-check"><input type="checkbox" name="fly"> I'll fly in it too</label>
            <button type="submit" class="btn">Create the event</button>
        </form>`;
    }

    function render() {
        if (!el || el.hidden) return;
        const body = el.querySelector(".ev-body");
        const shown = ev || last;
        let html = note ? `<p class="ev-note">${esc(note)}</p>` : "";
        if (connecting) html += `<p class="shop-note">Connecting to the event server…</p>`;
        if (shown) html += eventHtml(shown);
        if (!ev) {
            html += `<form class="ev-join">
                <h3>Join a tournament</h3>
                <p class="shop-note">Events are for players with a code. Ask the host for it.</p>
                <div class="ev-join-row"><input name="code" maxlength="8" placeholder="CODE" autocomplete="off" spellcheck="false"><button type="submit" class="btn">Join</button></div>
            </form>`;
            if (adminCode()) html += formHtml();
        }
        if (!serverUrl()) html = `<p class="shop-note">Events need the online server.</p>`;
        body.innerHTML = html;
    }

    function dot() {
        const d = document.querySelector(".open-events .nav-dot");
        if (d) d.hidden = !(ev && ev.state === "live" && ev.you && !flying);
    }

    function open() {
        el.hidden = false;
        document.querySelectorAll(".lobby-nav .nav-tab").forEach(t => t.classList.toggle("active", t.classList.contains("open-events")));
        render();
    }

    function close(keepTabs) {
        el.hidden = true;
        if (!keepTabs) document.querySelectorAll(".lobby-nav .nav-tab").forEach((t, i) => t.classList.toggle("active", i === 0));
        if (ev && ev.state === "done") ev = null;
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
            else if (t.closest(".ev-leave")) leave();
            else if (t.closest(".ev-kick")) sendMsg({op: "ev-kick", id: t.closest(".ev-kick").dataset.id});
            else if (t.closest(".ev-done")) {
                last = null;
                if (ev && ev.state === "done") ev = null;
                render();
            } else if (t.closest(".ev-copy")) {
                const c = t.closest(".ev-copy").dataset.code;
                if (navigator.clipboard) navigator.clipboard.writeText(c).catch(() => {});
                t.textContent = "Copied";
            }
        });
        el.addEventListener("submit", e => {
            e.preventDefault();
            note = "";
            if (e.target.classList.contains("ev-join")) join(e.target.code.value);
            else if (e.target.classList.contains("ev-form")) create(e.target);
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
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else init();

    return {open, close, state: () => ev, join};
})();
