// Events: tournaments an admin hosts for a prize. The admin sets the name, the prize,
// the player limits, the kill target and the time limit; the server makes a join code.
// Players join with the code and must stay on the website: a closed connection is a
// player leaving the tournament. When the admin starts it, everyone flies in a private
// 3D sky. A kill counts when the plane that went down reports who shot it, so nobody can
// count kills for themselves. The winner's prize is sent to them the moment they win.
const crypto = require("crypto");
const admin = require("./admin");
const sky = require("./sky");

const MAX_EVENTS = 30, MAX_PLAYERS = 16, MAX_COINS = 1000000, KEEP_DONE_MS = 10 * 60000, SCORE_MS = 2000;
const ID = /^[a-z0-9]{1,24}$/;
const events = new Map(); // join code -> event
let nextId = 1;

function clean(s, n) {
    return String(s || "").replace(/[^\w .,!?'&+\-#]/g, "").trim().slice(0, n);
}

const int = (v, lo, hi, d) => {
    const n = Math.floor(Number(v));
    return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d;
};

function pilotInfo(msg) {
    msg = msg && typeof msg === "object" ? msg : {};
    return {
        name: clean(msg.name, 16) || "Pilot", plane: ID.test(msg.plane || "") ? msg.plane : "",
        level: int(msg.level, 1, 1500, 1),
    };
}

function newCode() {
    const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    for (;;) {
        let c = "";
        for (const b of crypto.randomBytes(6)) c += A[b % A.length];
        if (!events.has(c)) return c;
    }
}

function send(ws, msg) {
    if (ws && ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
}

function standings(ev) {
    return [...ev.players.values()].map(p => ({id: p.id, name: p.info.name, level: p.info.level, plane: p.info.plane, kills: p.kills}))
        .concat(ev.gone.map(p => ({id: p.id, name: p.name, level: p.level, plane: p.plane, kills: p.kills, left: true})))
        .sort((a, b) => b.kills - a.kills || (a.left ? 1 : 0) - (b.left ? 1 : 0));
}

function view(ev, ws) {
    const host = ws === ev.host;
    return {
        id: ev.id, name: ev.name, prize: ev.prize, min: ev.min, max: ev.max, kills: ev.kills, minutes: ev.minutes, map: ev.map,
        state: ev.state, code: host ? ev.code : undefined, host, hostFlies: ev.hostFlies, you: ev.players.has(ws) ? ev.players.get(ws).id : null,
        players: standings(ev), left: ev.endsAt ? Math.max(0, Math.round((ev.endsAt - Date.now()) / 1000)) : null,
        winner: ev.winner || null, why: ev.why || "",
    };
}

function everyone(ev) {
    const list = new Set(ev.players.keys());
    if (ev.host) list.add(ev.host);
    return list;
}

function tell(ev) {
    for (const ws of everyone(ev)) send(ws, {op: "ev-state", ev: view(ev, ws)});
}

function forget(ev) {
    clearTimeout(ev.timer);
    clearInterval(ev.ticker);
    sky.closePrivate(ev.sky);
    for (const ws of everyone(ev)) if (ws.event === ev) ws.event = null;
    events.delete(ev.code);
}

function finish(ev, why) {
    if (ev.state === "done") return;
    const order = [...ev.players.values()].sort((a, b) => b.kills - a.kills || a.at - b.at);
    const best = order[0];
    const winner = best && (best.kills > 0 || why === "last") ? best : null;
    ev.state = "done";
    ev.why = why;
    clearTimeout(ev.timer);
    clearInterval(ev.ticker);
    if (winner) {
        ev.winner = {id: winner.id, name: winner.info.name, kills: winner.kills};
        send(winner.ws, {op: "ev-prize", id: ev.id, name: ev.name, coins: ev.prize.coins, plane: ev.prize.plane});
    }
    tell(ev);
    for (const ws of everyone(ev)) send(ws, {op: "ev-end", ev: view(ev, ws)});
    console.log(`Event "${ev.name}" ended (${why}): ${winner ? winner.info.name + " won" : "no winner"}`);
    sky.closePrivate(ev.sky);
    ev.sky = null;
    ev.timer = setTimeout(() => forget(ev), KEEP_DONE_MS);
}

// A player is out: they left the website, left the match, or the admin removed them.
function drop(ev, ws, why) {
    const p = ev.players.get(ws);
    if (!p) return;
    ev.players.delete(ws);
    if (ws.event === ev && ws !== ev.host) ws.event = null;
    if (ev.state === "live") ev.gone.push({id: p.id, name: p.info.name, level: p.info.level, plane: p.info.plane, kills: p.kills});
    if (why === "kicked") send(ws, {op: "ev-kicked", why: "The admin removed you from the event."});
    if (ev.state === "live" && ev.players.size <= 1) return finish(ev, ev.players.size ? "last" : "empty");
    tell(ev);
}

function hostGone(ev) {
    ev.host = null;
    if (ev.state === "lobby") {
        for (const ws of ev.players.keys()) send(ws, {op: "ev-kicked", why: "The admin closed the event."});
        forget(ev);
    }
}

sky.hooks.privateSky = (ws, id) => {
    const ev = ws.event;
    return ev && ev.state === "live" && String(ev.id) === String(id) && ev.players.has(ws) ? ev.sky : null;
};

sky.hooks.dead = (s, ws, by) => {
    const ev = s.event;
    if (!ev || ev.state !== "live" || !by || by === ws.pilot) return;
    const killerWs = s.pilots.get(by), killer = killerWs && ev.players.get(killerWs);
    if (!killer || !ev.players.has(ws)) return;
    killer.kills++;
    killer.at = Date.now();
    if (killer.kills >= ev.kills) finish(ev, "kills");
};

sky.hooks.left = (s, ws) => {
    const ev = s.event;
    if (ev && ev.state === "live") drop(ev, ws, "left");
};

function join(ev, ws, msg) {
    ev.players.set(ws, {id: "e" + ev.nextPlayer++, ws, info: pilotInfo(msg.pilot), kills: 0, at: 0});
    ws.event = ev;
}

function handle(ws, msg) {
    const op = msg.op;
    if (typeof op !== "string" || !op.startsWith("ev-")) return false;
    const err = why => send(ws, {op: "ev-err", for: op, why});
    if (op === "ev-create") {
        const no = admin.check(ws, msg.admin);
        if (no) return err(no), true;
        if (ws.event) return err("busy"), true;
        if (events.size >= MAX_EVENTS) return err("full"), true;
        const max = int(msg.max, 2, MAX_PLAYERS, 8);
        const ev = {
            id: nextId++, code: newCode(), name: clean(msg.name, 40) || "Tournament",
            prize: {coins: int(msg.coins, 0, MAX_COINS, 0), plane: ID.test(msg.plane || "") ? msg.plane : ""},
            min: Math.min(max, int(msg.min, 2, MAX_PLAYERS, 2)), max, kills: int(msg.kills, 1, 100, 10), minutes: int(msg.minutes, 1, 60, 10),
            map: ID.test(msg.map || "") ? msg.map : "", weather: ID.test(msg.weather || "") ? msg.weather : "",
            state: "lobby", host: ws, hostFlies: !!msg.fly, players: new Map(), gone: [], nextPlayer: 1, sky: null, endsAt: 0,
        };
        events.set(ev.code, ev);
        ws.event = ev;
        if (ev.hostFlies) join(ev, ws, msg);
        console.log(`Event "${ev.name}" created (code ${ev.code})`);
        tell(ev);
        return true;
    }
    if (op === "ev-join") {
        const ev = events.get(String(msg.code || "").toUpperCase().replace(/[^A-Z0-9]/g, ""));
        if (!ev) return err("no-event"), true;
        if (ws.event && ws.event !== ev) return err("busy"), true;
        if (ev.players.has(ws)) return tell(ev), true;
        if (ev.state !== "lobby") return err("started"), true;
        if (ev.players.size >= ev.max) return err("full-event"), true;
        join(ev, ws, msg);
        tell(ev);
        return true;
    }
    const ev = ws.event;
    if (!ev) return err("no-event"), true;
    if (op === "ev-leave") {
        if (ws === ev.host) {
            drop(ev, ws, "left");
            hostGone(ev);
        } else drop(ev, ws, "left");
        ws.event = null;
        return true;
    }
    if (ws !== ev.host) return err("not-host"), true;
    if (op === "ev-kick") {
        for (const [pws, p] of ev.players) if (p.id === msg.id && pws !== ws) drop(ev, pws, "kicked");
    } else if (op === "ev-cancel") {
        if (ev.state === "live") return finish(ev, "cancelled"), true;
        for (const pws of ev.players.keys()) if (pws !== ws) send(pws, {op: "ev-kicked", why: "The admin closed the event."});
        forget(ev);
        ws.event = null;
        send(ws, {op: "ev-closed"});
    } else if (op === "ev-start") {
        if (ev.state !== "lobby") return err("started"), true;
        if (ev.players.size < ev.min) return err("too-few"), true;
        ev.state = "live";
        ev.sky = sky.openPrivate(ev, ev.map, ev.weather, ev.max);
        ev.endsAt = Date.now() + ev.minutes * 60000;
        ev.timer = setTimeout(() => finish(ev, "time"), ev.minutes * 60000);
        ev.ticker = setInterval(() => tell(ev), SCORE_MS);
        console.log(`Event "${ev.name}" started with ${ev.players.size} pilots`);
        for (const pws of ev.players.keys()) send(pws, {op: "ev-go", id: ev.id, map: ev.sky.map, weather: ev.sky.weather});
        tell(ev);
    }
    return true;
}

function closed(ws) {
    const ev = ws.event;
    if (!ev) return;
    drop(ev, ws, "left");
    if (ws === ev.host) hostGone(ev);
}

function summary() {
    return `Events: ${events.size}.`;
}

module.exports = {handle, closed, summary};
