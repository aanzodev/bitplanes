window.BitAccount = (function () {
    const KEY = "account";
    const KEYS = ["shop", "skins", "settings", "quests", "progress", "daily", "dailySpin", "raceBest", "stats", "nickname",
        "uid", "friendCode", "friendsCache", "muted", "dfLastMap", "battlePass", "survivalBest", "redeemed", "masterySeen"];
    let ws = null, ready = false, el, tab = "login", note = "", busy = false, lastSent = "", retry = 1000;
    let acct = read();

    function read() {
        try {
            return JSON.parse(localStorage.getItem(KEY) || "null");
        } catch (e) {
            return null;
        }
    }

    function store(a) {
        acct = a;
        try {
            if (a) localStorage.setItem(KEY, JSON.stringify(a));
            else localStorage.removeItem(KEY);
        } catch (e) {}
    }

    function write(a) {
        store(a);
        paint();
    }

    function tickAgo() {
        if (el && acct) el.querySelectorAll(".acct-ago").forEach(b => (b.textContent = ago(acct.syncedAt)));
    }

    function collect() {
        const save = {};
        for (const k of KEYS) {
            try {
                const v = localStorage.getItem(k);
                if (v !== null) save[k] = v;
            } catch (e) {}
        }
        return save;
    }

    function apply(save) {
        try {
            for (const k of KEYS) {
                if (save && typeof save[k] === "string") localStorage.setItem(k, save[k]);
                else localStorage.removeItem(k);
            }
        } catch (e) {}
    }

    function url() {
        return window.BitOnline && window.BitOnline.serverUrl ? window.BitOnline.serverUrl() : window.BitOnlineServer || "";
    }

    function send(msg) {
        if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg));
    }

    function connect() {
        const u = url();
        if (!u || typeof WebSocket === "undefined") return;
        try {
            ws = new WebSocket(u);
        } catch (e) {
            return;
        }
        ws.onopen = () => {
            ready = true;
            retry = 1000;
            if (acct && acct.token) send({op: "resume", token: acct.token});
            paint();
        };
        ws.onmessage = ev => {
            let msg;
            try {
                msg = JSON.parse(ev.data);
            } catch (e) {
                return;
            }
            onMessage(msg);
        };
        ws.onclose = () => {
            ready = false;
            busy = false;
            ws = null;
            paint();
            setTimeout(connect, retry);
            retry = Math.min(30000, retry * 2);
        };
    }

    const ERRORS = {
        "bad-user": "Usernames are 3 to 16 letters, numbers or _.",
        "bad-pass": "Passwords need at least 6 characters.",
        taken: "That username is taken. Try another one.",
        wrong: "Wrong username or password.",
        "wrong-old": "Your current password isn't right.",
        "slow-down": "Too many tries. Wait a minute and try again.",
        "too-big": "Your progress is too big to save.",
        "signed-out": "You were signed out. Log in again.",
        mismatch: "The two passwords don't match.",
    };

    let kind = "", security = false, showPass = false, check = {user: "", free: null, bad: false}, checkT = null;

    function say(text, k) {
        note = text;
        kind = k || "";
    }

    // A short fingerprint of a save, so a page that just loaded the account's progress
    // knows it has nothing new to send (sending it anyway made two open tabs reload each
    // other over and over).
    function sum(text) {
        let h = 0x811c9dc5;
        for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
        return (h >>> 0).toString(16);
    }

    // Reload to pick up the account's progress, but never twice in a row by itself.
    function reloadOnce(why) {
        let last = 0;
        try {
            last = Number(sessionStorage.getItem("acctReload") || 0);
            sessionStorage.setItem("acctReload", String(Date.now()));
        } catch (e) {}
        if (why !== "login" && Date.now() - last < 60000) return newer(true);
        location.reload();
    }

    // Another device or tab saved newer progress: ask instead of reloading mid-flight.
    let waiting = false;
    function newer(on) {
        waiting = on;
        let bar = document.querySelector(".acct-newer");
        if (!on) return bar && bar.remove();
        if (bar) return;
        bar = document.createElement("div");
        bar.className = "acct-newer";
        bar.innerHTML = `<span>Your account was saved on another device or tab.</span>
            <button type="button" class="acct-newer-load">Load it</button><button type="button" class="acct-newer-keep">Keep this one</button>`;
        bar.addEventListener("click", ev => {
            if (ev.target.closest(".acct-newer-load")) {
                newer(false);
                try {
                    sessionStorage.removeItem("acctReload");
                } catch (e) {}
                send({op: "load", token: acct.token, why: "user"});
            } else if (ev.target.closest(".acct-newer-keep")) {
                newer(false);
                const save = collect(), json = JSON.stringify(save);
                lastSent = json;
                send({op: "save", token: acct.token, save, base: Date.now() + 3600000});
            }
        });
        document.body.appendChild(bar);
    }

    function synced(at) {
        lastSent = JSON.stringify(collect());
        store(Object.assign({}, acct, {syncedAt: at, sum: sum(lastSent)}));
    }

    function onMessage(msg) {
        if (msg.op === "acct") {
            busy = false;
            if (msg.resumed) {
                write(Object.assign({}, acct, {user: msg.user}));
                if (msg.savedAt > (acct.syncedAt || 0) + 1000) send({op: "load", token: acct.token});
                else autosave(false);
                return;
            }
            if (msg.fresh) {
                write({user: msg.user, token: msg.token, syncedAt: msg.savedAt});
                synced(msg.savedAt);
                say(`Account created. This device's progress now saves to ${msg.user}.`, "ok");
                return paint();
            }
            write({user: msg.user, token: msg.token, syncedAt: msg.savedAt});
            apply(msg.save);
            synced(msg.savedAt);
            reloadOnce("login");
        } else if (msg.op === "acct-data") {
            apply(msg.save);
            synced(msg.savedAt);
            reloadOnce("data");
        } else if (msg.op === "acct-stale") {
            newer(true);
        } else if (msg.op === "saved") {
            // Only the "Last saved" time changes: don't redraw the panel under the player's mouse.
            if (acct) store(Object.assign({}, acct, {syncedAt: msg.savedAt, sum: sum(lastSent)}));
            tickAgo();
        } else if (msg.op === "logged-out") {
            write(null);
        } else if (msg.op === "user-free") {
            const input = el && el.querySelector('.acct-form input[name="user"]');
            if (input && input.value.trim() === msg.user) {
                check = {user: msg.user, free: msg.free, bad: msg.bad};
                hints();
            }
        } else if (msg.op === "acct-ok") {
            busy = false;
            say(msg.what === "passwd" ? "Password changed. Other devices were logged out." : "Logged out on every other device.", "ok");
            if (msg.what === "passwd") security = false;
            paint();
        } else if (msg.op === "acct-err") {
            busy = false;
            if (msg.type === "signed-out") write(null);
            if (msg.type === "taken") check = {user: check.user, free: false, bad: false};
            say(ERRORS[msg.type] || "Something went wrong.", "err");
            paint();
        }
    }

    function autosave(force) {
        if (!acct || !acct.token || !ready || (waiting && !force)) return;
        const save = collect(), json = JSON.stringify(save);
        if (!force && (json === lastSent || sum(json) === acct.sum)) return;
        lastSent = json;
        send({op: "save", token: acct.token, save, base: acct.syncedAt || 0});
    }

    function esc(s) {
        return String(s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
    }

    function ago(t) {
        if (!t) return "never";
        const s = Math.round((Date.now() - t) / 1000);
        if (s < 10) return "just now";
        if (s < 60) return `${s} s ago`;
        if (s < 3600) return `${Math.round(s / 60)} min ago`;
        return new Date(t).toLocaleString();
    }

    // This device's progress: level, credits and aircraft.
    function mine() {
        const out = {level: 1, coins: 0, planes: 1};
        try {
            out.level = window.BitProgress.levelInfo().level;
        } catch (e) {}
        try {
            const st = window.BitMarket.state();
            out.coins = st.coins || 0;
            out.planes = (st.owned || []).length || 1;
        } catch (e) {}
        return out;
    }

    function chips() {
        const m = mine(), badge = window.BitBadge ? window.BitBadge.html(m.level, 22) : "";
        return `<span class="acct-chips">${badge}<b>Level ${m.level}</b> · ${m.coins.toLocaleString()} credits · ${m.planes} aircraft</span>`;
    }

    // 0 to 4: length, mixed case, digits and symbols.
    function strength(p) {
        if (p.length < 6) return {score: 0, label: p ? "Too short" : ""};
        let n = 0;
        if (p.length >= 10) n++;
        if (/[a-z]/.test(p) && /[A-Z]/.test(p)) n++;
        if (/\d/.test(p)) n++;
        if (/[^A-Za-z0-9]/.test(p)) n++;
        if (p.length < 8) n = Math.min(n, 1);
        return {score: Math.max(1, n), label: ["Too short", "Weak", "Okay", "Good", "Strong"][Math.max(1, n)]};
    }

    const EYE = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5C6.5 5 2.7 9.4 1.5 12c1.2 2.6 5 7 10.5 7s9.3-4.4 10.5-7C21.3 9.4 17.5 5 12 5zm0 11.5a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9zm0-2.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4z"/></svg>`;
    function field(name, label, type, auto, extra) {
        const eye = type === "password" ? `<button type="button" class="acct-eye${showPass ? " on" : ""}" aria-label="${showPass ? "Hide" : "Show"} password" title="${showPass ? "Hide" : "Show"} password">${EYE}</button>` : "";
        return `<label class="acct-field"><span>${label}</span>
            <span class="acct-input"><input type="${type === "password" && showPass ? "text" : type}" name="${name}" maxlength="${type === "password" ? 72 : 16}"
                autocomplete="${auto}" spellcheck="false" autocapitalize="off" required>${eye}</span>
            ${extra || ""}</label>`;
    }

    // Keeps what was typed (and the cursor) when the panel is drawn again.
    function keep(body, fn) {
        const typed = {}, act = document.activeElement, focus = act && body.contains(act) && act.name ? {name: act.name, at: act.selectionStart} : null;
        body.querySelectorAll("input[name]").forEach(i => (typed[i.name] = i.value));
        fn();
        body.querySelectorAll("input[name]").forEach(i => typed[i.name] !== undefined && (i.value = typed[i.name]));
        if (focus) {
            const i = body.querySelector(`input[name="${focus.name}"]`);
            if (i) {
                i.focus();
                try {
                    i.setSelectionRange(focus.at, focus.at);
                } catch (e) {}
            }
        }
    }

    function paint() {
        document.querySelectorAll(".account-label").forEach(l => (l.textContent = acct ? acct.user : "Sign in"));
        document.querySelectorAll(".open-account").forEach(b => b.classList.toggle("signed-in", !!acct));
        if (!el || el.hidden) return;
        const body = el.querySelector(".account-body");
        if (!url()) {
            body.innerHTML = `<p class="acct-tip">Accounts need the online server. Turn on online play to save your progress to an account.</p>`;
            return;
        }
        const net = ready ? `<span class="acct-net on"><i></i>Connected</span>`
            : `<span class="acct-net"><i></i>Connecting… (the server can take a minute to wake up)</span>`;
        const msg = note ? `<p class="acct-msg ${kind}" role="${kind === "err" ? "alert" : "status"}">${esc(note)}</p>` : "";
        if (acct) return keep(body, () => (body.innerHTML = signedIn(net, msg)));
        const up = tab === "signup";
        keep(body, () => {
            body.innerHTML = `
            <div class="acct-tabs" role="tablist">
                <button type="button" class="set-tab${up ? "" : " active"}" data-tab="login" role="tab" aria-selected="${!up}">Log in</button>
                <button type="button" class="set-tab${up ? " active" : ""}" data-tab="signup" role="tab" aria-selected="${up}">Create account</button>
            </div>
            <form class="acct-form" novalidate>
                ${field("user", "Username", "text", "username", up ? `<small class="acct-hint" data-for="user">3 to 16 letters, numbers or _</small>` : "")}
                ${field("pass", "Password", "password", up ? "new-password" : "current-password",
                    up ? `<span class="acct-meter" data-score="0"><i></i><i></i><i></i><i></i></span><small class="acct-hint" data-for="pass">At least 6 characters</small>` : "")}
                ${up ? field("pass2", "Confirm password", "password", "new-password", `<small class="acct-hint" data-for="pass2"></small>`) : ""}
                <small class="acct-caps" hidden>Caps Lock is on</small>
                <p class="acct-carry ${up ? "" : "warn"}">${up ? "Progress on this device goes to the new account:" : "Logging in replaces this device's progress:"} ${chips()}</p>
                ${msg}
                <button class="btn acct-go${busy ? " busy" : ""}"${ready && !busy ? "" : " disabled"}>${busy ? (up ? "Creating…" : "Logging in…") : up ? "Create account" : "Log in"}</button>
                ${net}
            </form>`;
        });
        hints();
    }

    function signedIn(net, msg) {
        const user = acct.user;
        return `
            <div class="acct-card">
                <div class="acct-who"><small>Signed in as</small><b>${esc(user)}</b></div>
                ${net}
            </div>
            <p class="acct-carry">${chips()}</p>
            <p class="acct-tip">Saves automatically. Last saved: <b class="acct-ago">${ago(acct.syncedAt)}</b>.<br>Log in as ${esc(user)} on another device to play with the same progress.</p>
            ${msg}
            <div class="acct-buttons"><button type="button" class="btn acct-save"${ready ? "" : " disabled"}>Save now</button>
                <button type="button" class="pill acct-logout">Log out</button></div>
            <details class="acct-security"${security ? " open" : ""}>
                <summary>Password and devices</summary>
                <form class="acct-form acct-passwd" novalidate>
                    <input type="text" name="user" value="${esc(user)}" autocomplete="username" hidden>
                    ${field("old", "Current password", "password", "current-password")}
                    ${field("pass", "New password", "password", "new-password", `<span class="acct-meter" data-score="0"><i></i><i></i><i></i><i></i></span><small class="acct-hint" data-for="pass">At least 6 characters</small>`)}
                    ${field("pass2", "Confirm new password", "password", "new-password", `<small class="acct-hint" data-for="pass2"></small>`)}
                    <button class="btn acct-change"${ready && !busy ? "" : " disabled"}>Change password</button>
                </form>
                <div class="acct-others"><span>Logged in somewhere you don't use any more?</span>
                    <button type="button" class="pill acct-logout-others"${ready ? "" : " disabled"}>Log out other devices</button></div>
            </details>`;
    }

    // The little lines under the fields, updated as you type (no redraw, so typing isn't interrupted).
    function hints() {
        if (!el) return;
        const form = el.querySelector(".acct-form:not([hidden])");
        if (!form) return;
        const signup = !acct && tab === "signup", changing = !!acct;
        const get = n => (el.querySelector(`input[name="${n}"]:not([hidden])`) || {}).value || "";
        const set = (n, text, k) => el.querySelectorAll(`.acct-hint[data-for="${n}"]`).forEach(h => ((h.textContent = text), (h.className = "acct-hint " + (k || ""))));
        if (signup) {
            const u = get("user").trim();
            if (!u) set("user", "3 to 16 letters, numbers or _");
            else if (!/^[A-Za-z0-9_]{3,16}$/.test(u)) set("user", u.length < 3 ? "At least 3 characters" : "Only letters, numbers and _ (up to 16)", "bad");
            else if (check.user === u && check.free !== null) set("user", check.free ? "Available" : "Taken. Try another name.", check.free ? "good" : "bad");
            else set("user", "Checking…");
        }
        if (signup || changing) {
            const p = get("pass"), p2 = get("pass2"), st = strength(p);
            el.querySelectorAll(".acct-meter").forEach(m => (m.dataset.score = p ? st.score : 0));
            set("pass", p ? `Strength: ${st.label}` : "At least 6 characters", p ? (st.score >= 3 ? "good" : st.score <= 1 ? "bad" : "") : "");
            set("pass2", !p2 ? "" : p2 === p ? "Passwords match" : "Doesn't match yet", p2 === p ? "good" : "bad");
        }
    }

    function askUser() {
        clearTimeout(checkT);
        const input = el.querySelector('.acct-form input[name="user"]');
        const u = input ? input.value.trim() : "";
        if (acct || tab !== "signup" || !/^[A-Za-z0-9_]{3,16}$/.test(u) || check.user === u) return;
        check = {user: "", free: null, bad: false};
        checkT = setTimeout(() => send({op: "user-check", user: u}), 300);
    }

    function show() {
        el.hidden = false;
        say("");
        security = false;
        paint();
        setTimeout(() => {
            const i = el.querySelector('.acct-form input[name="user"]:not([hidden])');
            if (i && !acct && !("ontouchstart" in window)) i.focus();
        }, 0);
    }

    function init() {
        el = document.createElement("div");
        el.className = "account panel-backdrop";
        el.hidden = true;
        el.innerHTML = `<div class="panel" role="dialog" aria-label="Account">
            <div class="shop-header"><h2>Account</h2><button type="button" class="close-shop acct-close" aria-label="Close">×</button></div>
            <div class="account-body"></div></div>`;
        document.body.appendChild(el);
        el.addEventListener("click", ev => {
            const t = ev.target;
            if (t === el || t.closest(".acct-close")) return (el.hidden = true);
            const tb = t.closest("[data-tab]");
            if (tb) {
                ev.preventDefault();
                tab = tb.dataset.tab;
                say("");
                paint();
                return askUser();
            }
            if (t.closest(".acct-eye")) {
                showPass = !showPass;
                el.querySelectorAll(".acct-eye").forEach(b => {
                    b.classList.toggle("on", showPass);
                    b.title = b.ariaLabel = (showPass ? "Hide" : "Show") + " password";
                    const i = b.parentNode.querySelector("input");
                    if (i) i.type = showPass ? "text" : "password";
                });
                return;
            }
            if (t.closest(".acct-save")) {
                autosave(true);
                say("Saved.", "ok");
                return paint();
            }
            if (t.closest(".acct-logout-others")) {
                send({op: "logout-others", token: acct.token});
                return;
            }
            if (t.closest(".acct-logout")) {
                autosave(true);
                send({op: "logout", token: acct.token});
                write(null);
                tab = "login";
                say("Logged out. Your progress stays on this device too.", "ok");
                return paint();
            }
        });
        el.addEventListener("toggle", ev => ev.target.classList && ev.target.classList.contains("acct-security") && (security = ev.target.open), true);
        el.addEventListener("input", ev => {
            if (ev.target.name === "user") askUser();
            hints();
        });
        const caps = ev => {
            const c = el.querySelector(".acct-caps");
            if (c && ev.getModifierState) c.hidden = !ev.getModifierState("CapsLock");
        };
        el.addEventListener("keyup", caps);
        el.addEventListener("keydown", caps);
        el.addEventListener("submit", ev => {
            ev.preventDefault();
            const f = ev.target;
            if (f.classList.contains("acct-passwd")) {
                if (f.pass.value.length < 6) return say(ERRORS["bad-pass"], "err"), paint();
                if (f.pass.value !== f.pass2.value) return say(ERRORS.mismatch, "err"), paint();
                busy = true;
                say("");
                send({op: "passwd", token: acct.token, old: f.old.value, pass: f.pass.value});
                return paint();
            }
            const user = f.user.value.trim(), pass = f.pass.value;
            if (!/^[A-Za-z0-9_]{3,16}$/.test(user)) return say(ERRORS["bad-user"], "err"), paint();
            if (tab === "signup" && pass.length < 6) return say(ERRORS["bad-pass"], "err"), paint();
            if (tab === "signup" && pass !== f.pass2.value) return say(ERRORS.mismatch, "err"), paint();
            if (!pass) return say("Type your password.", "err"), paint();
            busy = true;
            say("");
            send(tab === "signup" ? {op: "signup", user, pass, save: collect()} : {op: "login", user, pass});
            paint();
        });
        document.addEventListener("keydown", ev => ev.key === "Escape" && (el.hidden = true));
        document.querySelectorAll(".open-account").forEach(b => b.addEventListener("click", ev => {
            ev.stopPropagation();
            show();
        }));
        setInterval(() => autosave(false), 20000);
        setInterval(tickAgo, 10000);
        window.addEventListener("pagehide", () => autosave(false));
        document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && autosave(false));
        paint();
        setTimeout(connect, 800);
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else setTimeout(init, 0);

    return {show, user: () => acct && acct.user, signedIn: () => !!acct, keys: KEYS, saveNow: () => autosave(true), _collect: collect};
})();
