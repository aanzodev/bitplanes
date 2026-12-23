// 3D Flight Mode Online: shared skies. Each pilot flies their own plane and
// streams its state; the server passes it to the other pilots in the same sky.
const MAX_PILOTS = 10, MAX_SKIES = 300;
const ID = /^[a-z0-9]{1,24}$/;
const skies = new Map();
let nextSky = 1, nextPilot = 1;
// Tournament skies are private: only pilots the events module lets in can join, and it
// hears about deaths and departures there to keep score. Spectators can watch a
// tournament sky: they get everything the pilots send but can't send anything.
const hooks = {privateSky: () => null, watchSky: () => null, teamOf: () => "", dead: () => {}, left: () => {}};

function clean(s, n) {
    return String(s || "").replace(/[^\w .\-#]/g, "").slice(0, n);
}

function info(msg) {
    return {
        name: clean(msg.name, 16) || "Pilot", plane: ID.test(msg.plane || "") ? msg.plane : "",
        color: /^#[0-9a-fA-F]{6}$/.test(msg.color || "") ? msg.color : "#d33", pattern: ID.test(msg.pattern || "") ? msg.pattern : "",
        pilot: ID.test(msg.pilot || "") ? msg.pilot : "",
        level: Math.max(1, Math.min(1500, Math.floor(Number(msg.level) || 1))),
    };
}

function broadcast(sky, from, text) {
    for (const ws of sky.pilots.values()) if (ws !== from && ws.readyState === ws.OPEN) ws.send(text);
    if (sky.watchers) for (const ws of sky.watchers) if (ws.readyState === ws.OPEN) ws.send(text);
}

function leave(ws) {
    const sky = ws.sky && skies.get(ws.sky);
    ws.sky = null;
    if (ws.watching) {
        ws.watching = false;
        if (sky) sky.watchers.delete(ws);
        return;
    }
    if (!sky) return;
    sky.pilots.delete(ws.pilot);
    if (sky.event) hooks.left(sky, ws);
    if (!sky.pilots.size && !sky.event) skies.delete(sky.id);
    else broadcast(sky, ws, JSON.stringify({op: "sky-left", id: ws.pilot}));
}

function openPrivate(event, map, weather, max) {
    const sky = {id: "t" + nextSky++, map: ID.test(map || "") ? map : "alpine", weather: ID.test(weather || "") ? weather : "", pilots: new Map(), watchers: new Set(), event, max};
    skies.set(sky.id, sky);
    return sky;
}

function closePrivate(sky) {
    if (!sky) return;
    skies.delete(sky.id);
    for (const ws of sky.pilots.values()) ws.sky = null;
    for (const ws of sky.watchers) [ws.sky, ws.watching] = [null, false];
    sky.pilots.clear();
    sky.watchers.clear();
}

function handle(ws, msg, send) {
    const op = msg.op;
    if (typeof op !== "string" || !op.startsWith("sky-")) return false;
    if (op === "sky-join") {
        leave(ws);
        const map = ID.test(msg.map || "") ? msg.map : "alpine";
        let sky = null;
        if (msg.watch) {
            sky = hooks.watchSky(ws, msg.watch, msg.match);
            if (!sky) return send(ws, {op: "sky-err", type: "watch"}), true;
            ws.sky = sky.id;
            ws.watching = true;
            sky.watchers.add(ws);
            const peers = [...sky.pilots.values()].map(p => ({id: p.pilot, info: p.pilotInfo, s: p.lastState || null}));
            send(ws, {op: "sky-in", id: null, watch: true, sky: sky.id, map: sky.map, weather: sky.weather, peers});
            return true;
        }
        if (msg.event) {
            sky = hooks.privateSky(ws, msg.event);
            if (!sky || sky.pilots.size >= sky.max) return send(ws, {op: "sky-err", type: "event"}), true;
        } else for (const s of skies.values()) {
            if (s.event || s.pilots.size >= MAX_PILOTS) continue;
            if (!sky || s.pilots.size > sky.pilots.size) sky = s;
        }
        if (!sky) {
            if (skies.size >= MAX_SKIES) return send(ws, {op: "sky-err", type: "full"}), true;
            sky = {id: "s" + nextSky++, map, weather: ID.test(msg.weather || "") ? msg.weather : "", pilots: new Map()};
            skies.set(sky.id, sky);
        }
        ws.pilot = "p" + nextPilot++;
        ws.pilotInfo = info(msg);
        if (sky.event) ws.pilotInfo.team = hooks.teamOf(ws) || "";
        ws.sky = sky.id;
        ws.skyRate = {t: 0, n: 0};
        const peers = [...sky.pilots.values()].map(p => ({id: p.pilot, info: p.pilotInfo, s: p.lastState || null}));
        sky.pilots.set(ws.pilot, ws);
        send(ws, {op: "sky-in", id: ws.pilot, sky: sky.id, map: sky.map, weather: sky.weather, peers});
        broadcast(sky, ws, JSON.stringify({op: "sky-new", id: ws.pilot, info: ws.pilotInfo}));
        return true;
    }
    const sky = ws.sky && skies.get(ws.sky);
    if (!sky) return true;
    if (op === "sky-leave") return leave(ws), true;
    if (ws.watching) return true;
    const now = Date.now(), r = ws.skyRate;
    if (now - r.t > 1000) [r.t, r.n] = [now, 0];
    if (++r.n > 60) return true;
    if (op === "sky-s") {
        if (!Array.isArray(msg.s) || msg.s.length > 24 || !msg.s.every(v => typeof v === "number" && isFinite(v))) return true;
        ws.lastState = msg.s;
        broadcast(sky, ws, JSON.stringify({op: "sky-s", id: ws.pilot, s: msg.s}));
    } else if (op === "sky-ev") {
        const e = msg.e;
        if (!e || typeof e !== "object" || JSON.stringify(e).length > 300) return true;
        if (sky.event && e.ev === "dead") hooks.dead(sky, ws, typeof e.by === "string" ? e.by : "");
        const out = JSON.stringify({op: "sky-ev", id: ws.pilot, e});
        if (typeof e.to === "string") {
            const t = sky.pilots.get(e.to);
            if (t && t.readyState === t.OPEN) t.send(out);
        } else broadcast(sky, ws, out);
    }
    return true;
}

function closed(ws) {
    leave(ws);
}

function summary() {
    let n = 0;
    for (const s of skies.values()) if (!s.event) n += s.pilots.size;
    return `3D skies: ${skies.size} (${n} pilots).`;
}

module.exports = {handle, closed, summary, hooks, openPrivate, closePrivate, leaveSky: leave};
