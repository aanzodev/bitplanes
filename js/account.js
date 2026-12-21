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

    function write(a) {
        acct = a;
        try {
            if (a) localStorage.setItem(KEY, JSON.stringify(a));
            else localStorage.removeItem(KEY);
        } catch (e) {}
        paint();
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
        "slow-down": "Too many tries. Wait a minute and try again.",
        "too-big": "Your progress is too big to save.",
        "signed-out": "You were signed out. Log in again.",
    };

    function onMessage(msg) {
        if (msg.op === "acct") {
            busy = false;
            if (msg.resumed) {
                write(Object.assign({}, acct, {user: msg.user}));
                if (msg.savedAt > (acct.syncedAt || 0) + 1000) send({op: "load", token: acct.token});
                else autosave(true);
                return;
            }
            if (msg.fresh) {
                write({user: msg.user, token: msg.token, syncedAt: msg.savedAt});
                lastSent = JSON.stringify(collect());
                note = `Account created. Your progress is saved to ${msg.user}.`;
                return paint();
            }
            write({user: msg.user, token: msg.token, syncedAt: msg.savedAt});
            apply(msg.save);
            lastSent = JSON.stringify(collect());
            location.reload();
        } else if (msg.op === "acct-data") {
            apply(msg.save);
            write(Object.assign({}, acct, {syncedAt: msg.savedAt}));
            location.reload();
        } else if (msg.op === "acct-stale") {
            send({op: "load", token: acct.token});
        } else if (msg.op === "saved") {
            if (acct) write(Object.assign({}, acct, {syncedAt: msg.savedAt}));
        } else if (msg.op === "logged-out") {
            write(null);
        } else if (msg.op === "acct-err") {
            busy = false;
            if (msg.type === "signed-out") write(null);
            note = ERRORS[msg.type] || "Something went wrong.";
            paint();
        }
    }

    function autosave(force) {
        if (!acct || !acct.token || !ready) return;
        const save = collect(), json = JSON.stringify(save);
        if (!force && json === lastSent) return;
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

    function paint() {
        document.querySelectorAll(".account-label").forEach(l => (l.textContent = acct ? acct.user : "Sign in"));
        document.querySelectorAll(".open-account").forEach(b => b.classList.toggle("signed-in", !!acct));
        if (!el || el.hidden) return;
        const body = el.querySelector(".account-body");
        if (!url()) {
            body.innerHTML = `<p class="social-note">Accounts need the online server.</p>`;
            return;
        }
        const net = `<span class="${ready ? "net-on" : "net-off"}">${ready ? "● Connected" : "Connecting… (the server can take up to a minute to wake up)"}</span>`;
        if (acct) {
            body.innerHTML = `
                <div class="acct-me"><div><small>Signed in as</small><b>${esc(acct.user)}</b></div>${net}</div>
                <p class="shop-note">Your credits, aircraft, skins, upgrades, level, challenges, settings and friends save to your account automatically.
                    Log in with the same username on any device to pick up where you left off.</p>
                <p class="acct-saved">Last saved: <b>${ago(acct.syncedAt)}</b></p>
                ${note ? `<p class="social-note">${esc(note)}</p>` : ""}
                <div class="acct-buttons"><button type="button" class="btn acct-save"${ready ? "" : " disabled"}>Save now</button>
                    <button type="button" class="pill acct-logout">Log out</button></div>`;
            return;
        }
        const typed = {user: (body.querySelector('input[name="user"]') || {}).value || "", pass: (body.querySelector('input[name="pass"]') || {}).value || ""};
        body.innerHTML = `
            <div class="set-tabs"><button type="button" class="set-tab${tab === "login" ? " active" : ""}" data-tab="login">Log in</button>
                <button type="button" class="set-tab${tab === "signup" ? " active" : ""}" data-tab="signup">Create account</button></div>
            <form class="acct-form">
                <label>Username<input type="text" name="user" maxlength="16" autocomplete="username" spellcheck="false" required></label>
                <label>Password<input type="password" name="pass" maxlength="72" autocomplete="${tab === "signup" ? "new-password" : "current-password"}" required></label>
                <p class="shop-note">${tab === "signup"
                    ? "Your progress on this device is saved to the new account. Then log in anywhere to play with it."
                    : "Logging in loads your account's progress on this device. This device's current progress is replaced."}</p>
                ${note ? `<p class="social-note">${esc(note)}</p>` : ""}
                <button class="btn acct-go"${ready && !busy ? "" : " disabled"}>${tab === "signup" ? "Create account" : "Log in"}</button>
                ${net}
            </form>`;
        body.querySelector('input[name="user"]').value = typed.user;
        body.querySelector('input[name="pass"]').value = typed.pass;
    }

    function show() {
        el.hidden = false;
        note = "";
        paint();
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
            const tb = t.closest(".set-tab");
            if (tb) {
                tab = tb.dataset.tab;
                note = "";
                return paint();
            }
            if (t.closest(".acct-save")) {
                autosave(true);
                note = "Saved.";
                return paint();
            }
            if (t.closest(".acct-logout")) {
                autosave(true);
                send({op: "logout", token: acct.token});
                write(null);
                note = "Logged out. Your progress stays on this device too.";
                return paint();
            }
        });
        el.addEventListener("submit", ev => {
            ev.preventDefault();
            const f = ev.target, user = f.user.value.trim(), pass = f.pass.value;
            if (!/^[A-Za-z0-9_]{3,16}$/.test(user)) return ((note = ERRORS["bad-user"]), paint());
            if (tab === "signup" && pass.length < 6) return ((note = ERRORS["bad-pass"]), paint());
            busy = true;
            note = "";
            send(tab === "signup" ? {op: "signup", user, pass, save: collect()} : {op: "login", user, pass});
            paint();
        });
        document.addEventListener("keydown", ev => ev.key === "Escape" && (el.hidden = true));
        document.querySelectorAll(".open-account").forEach(b => b.addEventListener("click", ev => {
            ev.stopPropagation();
            show();
        }));
        setInterval(() => autosave(false), 20000);
        setInterval(() => el && !el.hidden && acct && paint(), 10000);
        window.addEventListener("pagehide", () => autosave(false));
        document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && autosave(false));
        paint();
        setTimeout(connect, 800);
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else setTimeout(init, 0);

    return {show, user: () => acct && acct.user, signedIn: () => !!acct, keys: KEYS, saveNow: () => autosave(true), _collect: collect};
})();
