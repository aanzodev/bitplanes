// 3D Flight Mode Online: connects to a shared sky on the relay server and keeps
// the other pilots' planes in step with what they send.
(function () {
    const D = (window.BitFlightMode = window.BitFlightMode || {});
    const SEND_HZ = 20;

    function url() {
        const O = window.BitOnline;
        return O && O.serverUrl ? O.serverUrl() : "";
    }

    D.skyAvailable = () => !!url();

    // Sky servers in different parts of the world (js/online/config.js). With more than
    // one, players fly on the one with the lowest ping, or the one picked in Settings.
    D.skyServers = function () {
        const main = url(), list = (window.BitSkyServers || []).filter(s => s && /^wss?:\/\//.test(s.url || ""));
        if (!main) return [];
        if (new URLSearchParams(location.search).get("server")) return [{id: "main", name: "Main", url: main}];
        return list.length ? list : [{id: "main", name: "Main", url: main}];
    };

    // Round trip in ms to a server (Infinity when it doesn't answer in time).
    D.pingServer = function (u, wait = 6000) {
        return new Promise(resolve => {
            let ws, best = Infinity, n = 0;
            const done = () => {
                clearTimeout(timer);
                try {
                    ws.close();
                } catch (e) {}
                resolve(best);
            };
            const timer = setTimeout(done, wait);
            try {
                ws = new WebSocket(u);
            } catch (e) {
                return done();
            }
            const ping = () => ws.send(JSON.stringify({op: "ping", t: performance.now()}));
            ws.onopen = ping;
            ws.onerror = done;
            ws.onmessage = ev => {
                let m;
                try {
                    m = JSON.parse(ev.data);
                } catch (e) {
                    return;
                }
                if (m.op !== "pong") return;
                best = Math.min(best, performance.now() - m.t);
                if (++n < 3) ping();
                else done();
            };
        });
    };

    // The sky server to use: the one picked in Settings, else the lowest ping.
    D.pickSkyServer = async function () {
        const list = D.skyServers();
        if (list.length < 2) return list[0] ? Object.assign({ping: null}, list[0]) : null;
        const want = window.BitSettings ? window.BitSettings.get("skyRegion") || "auto" : "auto";
        const fixed = list.find(s => s.id === want);
        if (fixed) return Object.assign({ping: null}, fixed);
        // A sleeping free server can take a minute to wake: once one server has answered,
        // wait at most 1.5 s more for the rest (the ping still wakes the others up).
        const pings = list.map(() => Infinity);
        await new Promise(resolve => {
            let left = list.length, grace = null;
            list.forEach((s, i) => D.pingServer(s.url).then(ms => {
                pings[i] = ms;
                if (--left === 0) return resolve();
                if (isFinite(ms) && !grace) grace = setTimeout(resolve, 1500);
            }));
        });
        let best = 0;
        pings.forEach((p, i) => p < pings[best] && (best = i));
        return Object.assign({ping: isFinite(pings[best]) ? Math.round(pings[best]) : null}, list[best]);
    };

    // Opens a socket (or uses opts.ws, already open) and joins a sky. Resolves with what
    // the server sent. opts.event joins that tournament's private sky.
    D.skyConnect = function (info, opts = {}) {
        return new Promise((resolve, reject) => {
            const u = opts.url || url();
            if (!u && !opts.ws) return reject(new Error("Online play isn't set up here (no server)."));
            let ws = opts.ws, done = false;
            if (!ws) try {
                ws = new WebSocket(u);
            } catch (e) {
                return reject(new Error("Couldn't reach the online server."));
            }
            const fail = text => {
                if (done) return;
                done = true;
                try {
                    ws.close();
                } catch (e) {}
                reject(new Error(text));
            };
            const timer = setTimeout(() => fail("The online server didn't answer. Try again in a moment."), 12000);
            const join = () => ws.send(JSON.stringify(Object.assign({op: "sky-join"}, info, opts.event ? {event: opts.event} : {})));
            ws.onerror = () => fail("Couldn't reach the online server.");
            ws.onclose = () => fail("The online server closed the connection.");
            if (opts.ws) join();
            else ws.onopen = join;
            const early = [];
            ws.onmessage = ev => {
                let m;
                try {
                    m = JSON.parse(ev.data);
                } catch (e) {
                    return;
                }
                if (done) return early.push(m);
                if (m.op === "sky-err") fail(m.type === "event" ? "Couldn't join the event's sky." : "Every online sky is full right now. Try again soon.");
                if (m.op !== "sky-in") return opts.other && opts.other(m);
                done = true;
                clearTimeout(timer);
                ws.onerror = ws.onclose = null;
                ws.onmessage = e2 => {
                    try {
                        early.push(JSON.parse(e2.data));
                    } catch (e) {}
                };
                resolve({ws, id: m.id, sky: m.sky, map: m.map, weather: m.weather, peers: m.peers || [], early, other: opts.other, region: opts.region || null, event: opts.event || null});
            };
        });
    };

    const r2 = v => Math.round(v * 100) / 100;
    const r4 = v => Math.round(v * 10000) / 10000;

    // hooks: add(id, info) -> plane, remove(plane), event(plane, e), lost()
    D.makeSkyLink = function (THREE, conn, hooks) {
        const ws = conn.ws, planes = new Map();
        let sendT = 0, pingT = 0, closed = false;
        const link = {
            id: conn.id, planes, sky: conn.sky, count: () => planes.size, rtt: conn.region && conn.region.ping || 0, region: conn.region, event: conn.event,
            byId: id => planes.get(id) || null,
            send(o) {
                if (!closed && ws.readyState === 1) ws.send(JSON.stringify(o));
            },
            event(e) {
                link.send({op: "sky-ev", e});
            },
            close() {
                if (closed) return;
                link.send({op: "sky-leave"});
                closed = true;
                try {
                    ws.close();
                } catch (e) {}
            },
        };

        function add(id, info) {
            if (planes.has(id)) return planes.get(id);
            const p = hooks.add(id, info || {});
            if (!p) return null;
            p.remote = true;
            p.netId = id;
            p.net = {pos: new THREE.Vector3(), quat: new THREE.Quaternion(), speed: 0, at: 0, fire: false, alive: false, have: false};
            planes.set(id, p);
            return p;
        }

        function state(p, s) {
            const n = p.net;
            n.pos.set(s[0], s[1], s[2]);
            n.quat.set(s[3], s[4], s[5], s[6]).normalize();
            n.speed = s[7];
            n.alive = !!s[9];
            n.fire = !!s[10];
            n.at = performance.now();
            p.input = {pitch: s[16] || 0, roll: s[17] || 0, yaw: s[18] || 0, throttle: s[8], boost: !!s[11]};
            if (p.alive) p.health = Math.max(1, s[12] * p.maxHealth);
            p.kills = s[13] | 0;
            p.deaths = s[14] | 0;
            p.score = s[15] | 0;
            p.burning = !!s[19];
            if (!n.have || (n.alive && !p.alive && hooks.canRespawn(p))) {
                n.have = true;
                if (n.alive) {
                    hooks.respawn(p, n.pos);
                    p.quat.copy(n.quat);
                    p.health = Math.max(1, s[12] * p.maxHealth);
                }
            }
        }

        function onMessage(m) {
            if (m.op === "sky-new") add(m.id, m.info);
            else if (m.op === "sky-left") {
                const p = planes.get(m.id);
                if (p) {
                    planes.delete(m.id);
                    hooks.remove(p);
                }
            } else if (m.op === "sky-s") {
                const p = planes.get(m.id);
                if (p && Array.isArray(m.s)) state(p, m.s);
            } else if (m.op === "sky-ev") {
                const p = planes.get(m.id);
                if (p && m.e) hooks.event(p, m.e);
            } else if (m.op === "pong" && typeof m.t === "number") {
                const r = performance.now() - m.t;
                link.rtt = link.rtt ? link.rtt * 0.7 + r * 0.3 : r;
            } else if (conn.other) conn.other(m);
        }

        for (const peer of conn.peers) {
            const p = add(peer.id, peer.info);
            if (p && peer.s) state(p, peer.s);
        }
        ws.onmessage = ev => {
            try {
                onMessage(JSON.parse(ev.data));
            } catch (e) {}
        };
        ws.onclose = () => {
            if (!closed) {
                closed = true;
                hooks.lost();
            }
        };
        for (const m of conn.early) onMessage(m);

        // Every frame: stream our plane and steer remote planes to where their
        // pilots said they are (extrapolated by their speed).
        const want = new THREE.Vector3(), fwd = new THREE.Vector3();
        link.update = function (dt, me, firing) {
            sendT -= dt;
            pingT -= dt;
            if (pingT <= 0) {
                pingT = 2;
                link.send({op: "ping", t: performance.now()});
            }
            if (sendT <= 0) {
                sendT = 1 / SEND_HZ;
                const q = me.quat, i = me.input;
                link.send({op: "sky-s", s: [
                    r2(me.pos.x), r2(me.pos.y), r2(me.pos.z), r4(q.x), r4(q.y), r4(q.z), r4(q.w),
                    r2(me.speed || 0), r2(me.throttle || 0), me.alive ? 1 : 0, firing && me.alive ? 1 : 0, me.boosting ? 1 : 0,
                    r2(Math.max(0, me.health) / me.maxHealth), me.kills, me.deaths, me.score,
                    r2(i.pitch || 0), r2(i.roll || 0), r2(i.yaw || 0), me.burning ? 1 : 0,
                ]});
            }
            const now = performance.now();
            for (const p of planes.values()) {
                const n = p.net;
                if (!p.alive || !n.have) continue;
                // How old the update is, plus about half the round trip it spent on the way.
                const age = Math.min(0.5, (now - n.at) / 1000 + link.rtt / 2000);
                fwd.set(0, 0, -1).applyQuaternion(n.quat);
                want.copy(n.pos).addScaledVector(fwd, n.speed * age);
                if (p.pos.distanceTo(want) > 400) p.pos.copy(want);
                const k = 1 - Math.exp(-dt * 8);
                p.pos.lerp(want, k);
                p.quat.slerp(n.quat, k);
                p.speed = n.speed;
                p.mesh.position.copy(p.pos);
                p.mesh.quaternion.copy(p.quat);
            }
        };
        return link;
    };
})();
