const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const store = require("./store");

const FILE = process.env.ACCOUNTS_FILE || path.join(path.dirname(process.env.DATA_FILE || path.join(__dirname, "data.json")), "accounts.json");
const MAX_SAVE = 256 * 1024, MAX_TOKENS = 10;
const accounts = new Map();
const changed = new Set();
let dirty = false, soon = null;

async function load() {
    try {
        if (store.usingDb()) {
            for (const row of await store.getAll("acct:")) if (row.data && row.data.key) accounts.set(row.data.key, row.data);
            console.log(`Loaded ${accounts.size} accounts from the database`);
        } else {
            const data = JSON.parse(fs.readFileSync(FILE, "utf8"));
            for (const a of data.accounts || []) accounts.set(a.key, a);
            console.log(`Loaded ${accounts.size} accounts from ${FILE}`);
        }
    } catch (e) {}
}

async function saveNow() {
    clearTimeout(soon);
    soon = null;
    if (!dirty) return;
    dirty = false;
    try {
        if (store.usingDb()) {
            const keys = [...changed];
            changed.clear();
            for (const k of keys) {
                const a = accounts.get(k);
                if (a) await store.put("acct:" + k, a).catch(e => {
                    changed.add(k);
                    dirty = true;
                    throw e;
                });
            }
        } else {
            fs.writeFileSync(FILE + ".tmp", JSON.stringify({accounts: [...accounts.values()]}));
            fs.renameSync(FILE + ".tmp", FILE);
        }
    } catch (e) {
        dirty = true;
        console.log("Could not save accounts:", e.message);
    }
}

function touch(a) {
    changed.add(a.key);
    dirty = true;
    if (!soon) soon = setTimeout(saveNow, 2000);
}

setInterval(saveNow, 15000).unref();

const sha = s => crypto.createHash("sha256").update(s).digest("hex");
const hashPass = (pass, salt) => crypto.scryptSync(pass, salt, 32).toString("hex");
const validUser = u => typeof u === "string" && /^[A-Za-z0-9_]{3,16}$/.test(u);
const validPass = p => typeof p === "string" && p.length >= 6 && p.length <= 72;

function byToken(token) {
    if (typeof token !== "string" || token.length !== 64) return null;
    const h = sha(token);
    for (const a of accounts.values()) if (a.tokens.includes(h)) return a;
    return null;
}

function newToken(a) {
    const token = crypto.randomBytes(32).toString("hex");
    a.tokens = [sha(token)].concat(a.tokens).slice(0, MAX_TOKENS);
    touch(a);
    return token;
}

function validSave(s) {
    if (!s || typeof s !== "object" || Array.isArray(s)) return false;
    if (JSON.stringify(s).length > MAX_SAVE) return false;
    return Object.entries(s).every(([k, v]) => /^[A-Za-z0-9_]{1,32}$/.test(k) && typeof v === "string");
}

function limited(ws) {
    const now = Date.now();
    ws.authTries = (ws.authTries || []).filter(t => now - t < 60000);
    ws.authTries.push(now);
    return ws.authTries.length > 8;
}

function handle(ws, msg, send) {
    const op = msg.op;
    if (!["signup", "login", "resume", "save", "load", "logout", "user-check", "passwd", "logout-others"].includes(op)) return false;
    const err = type => send(ws, {op: "acct-err", type, for: op});
    if (op === "user-check") {
        // Is this username free? (Sign-up says "taken" anyway, so this shows it while typing.)
        const now = Date.now();
        ws.userChecks = (ws.userChecks || []).filter(t => now - t < 60000);
        if (ws.userChecks.push(now) > 40) return true;
        const ok = validUser(msg.user);
        send(ws, {op: "user-free", user: typeof msg.user === "string" ? msg.user.slice(0, 16) : "", free: ok && !accounts.has(msg.user.toLowerCase()), bad: !ok});
        return true;
    }
    if (op === "signup" || op === "login") {
        if (limited(ws)) return err("slow-down"), true;
        if (!validUser(msg.user)) return err("bad-user"), true;
        const key = msg.user.toLowerCase();
        if (op === "signup") {
            if (!validPass(msg.pass)) return err("bad-pass"), true;
            if (accounts.has(key)) return err("taken"), true;
            const salt = crypto.randomBytes(16).toString("hex");
            const save = validSave(msg.save) ? msg.save : {};
            const a = {key, user: msg.user, salt, hash: hashPass(msg.pass, salt), tokens: [], save, savedAt: Date.now(), created: Date.now()};
            accounts.set(key, a);
            const token = newToken(a);
            send(ws, {op: "acct", user: a.user, token, savedAt: a.savedAt, fresh: true});
            return true;
        }
        const a = accounts.get(key);
        if (!a || typeof msg.pass !== "string") return err("wrong"), true;
        const ok = crypto.timingSafeEqual(Buffer.from(hashPass(msg.pass, a.salt), "hex"), Buffer.from(a.hash, "hex"));
        if (!ok) return err("wrong"), true;
        const token = newToken(a);
        send(ws, {op: "acct", user: a.user, token, save: a.save, savedAt: a.savedAt});
        return true;
    }
    const a = byToken(msg.token);
    if (!a) return err("signed-out"), true;
    if (op === "resume") send(ws, {op: "acct", user: a.user, token: msg.token, savedAt: a.savedAt, resumed: true});
    else if (op === "load") send(ws, {op: "acct-data", save: a.save, savedAt: a.savedAt});
    else if (op === "passwd") {
        // Change the password: needs the current one. Every other device is signed out.
        if (limited(ws)) return err("slow-down"), true;
        if (typeof msg.old !== "string" || !crypto.timingSafeEqual(Buffer.from(hashPass(msg.old, a.salt), "hex"), Buffer.from(a.hash, "hex"))) return err("wrong-old"), true;
        if (!validPass(msg.pass)) return err("bad-pass"), true;
        a.salt = crypto.randomBytes(16).toString("hex");
        a.hash = hashPass(msg.pass, a.salt);
        a.tokens = [sha(msg.token)];
        touch(a);
        send(ws, {op: "acct-ok", what: "passwd"});
    } else if (op === "logout-others") {
        a.tokens = [sha(msg.token)];
        touch(a);
        send(ws, {op: "acct-ok", what: "others"});
    }
    else if (op === "save") {
        if (!validSave(msg.save)) return err("too-big"), true;
        if (typeof msg.base === "number" && a.savedAt > msg.base + 1000) return send(ws, {op: "acct-stale", savedAt: a.savedAt}), true;
        a.save = msg.save;
        a.savedAt = Date.now();
        touch(a);
        send(ws, {op: "saved", savedAt: a.savedAt});
    } else if (op === "logout") {
        a.tokens = a.tokens.filter(t => t !== sha(msg.token));
        touch(a);
        send(ws, {op: "logged-out"});
    }
    return true;
}

function summary() {
    return `Accounts: ${accounts.size}.`;
}

module.exports = {handle, saveNow, summary, load};
