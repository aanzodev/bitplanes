// Events: tournaments an admin hosts for a prize. The admin sets the name, the prize,
// the format, the player limits, the kill target and the time limit; the server makes a
// join code. Players join with the code and must stay on the website: a closed
// connection is a player leaving the tournament.
//
// Formats:
//   ffa     everyone against everyone in one sky.
//   random  two teams, picked at random when the event starts.
//   teams   two teams. A player makes a team and gets a team code; teammates join
//           the event and that team with it.
//   bracket 1v1 knockout duels, round after round, until one pilot is left.
//
// Anyone can watch a live event (spectate) without taking a player's place; everyone in
// the event sees how many people are watching. The admin can delete an event at any
// time, even while it is being flown: it stops for everyone and nobody gets the prize.
//
// A kill counts when the plane that went down reports who shot it, so nobody can count
// kills for themselves. The winner's prize is sent to them the moment they win.
const crypto = require("crypto");
const admin = require("./admin");
const sky = require("./sky");

const MAX_EVENTS = 30, MAX_PLAYERS = 16, MAX_COINS = 1000000, KEEP_DONE_MS = 10 * 60000, SCORE_MS = 2000;
const ROUND_BREAK_MS = 6000, SUDDEN_MS = 2 * 60000, MAX_WATCHERS = 200;
const FORMATS = ["ffa", "random", "teams", "bracket"];
const TEAM_IDS = ["blue", "red"], TEAM_NAMES = {blue: "Blue", red: "Red"};
const ID = /^[a-z0-9]{1,24}$/;
const events = new Map(); // join code -> event
const teamCodes = new Map(); // team code -> {ev, team}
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

function shuffle(list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
        const j = crypto.randomInt(i + 1);
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

function newCode() {
    const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    for (;;) {
        let c = "";
        for (const b of crypto.randomBytes(6)) c += A[b % A.length];
        if (!events.has(c) && !teamCodes.has(c)) return c;
    }
}

function send(ws, msg) {
    if (ws && ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
}

const isTeams = ev => ev.format === "random" || ev.format === "teams";
const teamCap = ev => Math.ceil(ev.max / 2);
const members = (ev, team) => [...ev.players.values()].filter(p => p.team === team);
const liveMatchOf = (ev, p) => ev.matches.find(m => m.state === "live" && m.players.includes(p)) || null;

function standings(ev) {
    return [...ev.players.values()].map(p => ({id: p.id, name: p.info.name, level: p.info.level, plane: p.info.plane, kills: p.kills, team: p.team, out: p.out}))
        .concat(ev.gone.map(p => ({id: p.id, name: p.name, level: p.level, plane: p.plane, kills: p.kills, team: p.team, left: true})))
        .sort((a, b) => b.kills - a.kills || (a.left ? 1 : 0) - (b.left ? 1 : 0));
}

function secondsLeft(m) {
    return m && m.endsAt ? Math.max(0, Math.round((m.endsAt - Date.now()) / 1000)) : null;
}

function matchView(ev, m) {
    const side = p => p && {id: p.id, name: p.info.name, score: m.score.get(p.id) || 0};
    return {n: m.n, round: m.round, bye: m.bye, state: m.state, sudden: m.sudden, left: m.state === "live" ? secondsLeft(m) : null, why: m.why,
        a: side(m.players[0]), b: side(m.players[1]) || null, winner: m.winner ? m.winner.id : null};
}

function view(ev, ws) {
    const host = ws === ev.host, me = ev.players.get(ws) || null, mine = me && liveMatchOf(ev, me);
    return {
        id: ev.id, name: ev.name, prize: ev.prize, min: ev.min, max: ev.max, kills: ev.kills, minutes: ev.minutes, map: ev.map, format: ev.format,
        state: ev.state, code: host ? ev.code : undefined, host, hostFlies: ev.hostFlies, you: me ? me.id : null,
        players: standings(ev), left: ev.state === "live" && ev.format !== "bracket" ? secondsLeft(ev.matches[0]) : null,
        winner: ev.winner || null, why: ev.why || "", viewers: ev.watchers.size,
        watching: ws.watchEv === ev ? ws.watchMatch : null, match: mine ? mine.n : null, out: !!(me && me.out),
        teams: ev.teams.map(t => ({id: t.id, name: t.name, owner: t.owner, kills: ev.teamKills[t.id] || 0, size: members(ev, t.id).length,
            code: t.code && (host || (me && me.id === t.owner)) ? t.code : undefined})),
        teamCap: teamCap(ev), round: ev.round,
        matches: ev.format === "bracket" ? ev.matches.map(m => matchView(ev, m)) : undefined,
    };
}

function everyone(ev) {
    const list = new Set(ev.players.keys());
    if (ev.host) list.add(ev.host);
    for (const ws of ev.watchers) list.add(ws);
    return list;
}

function tell(ev) {
    for (const ws of everyone(ev)) send(ws, {op: "ev-state", ev: view(ev, ws)});
}

// Stop watching an event (and leave the sky being watched).
function unwatch(ws) {
    const ev = ws.watchEv;
    if (!ev) return;
    ev.watchers.delete(ws);
    ws.watchEv = null;
    ws.watchMatch = null;
    if (ws.watching) sky.leaveSky(ws);
}

function closeMatches(ev) {
    for (const m of ev.matches) {
        clearTimeout(m.timer);
        if (m.sky) sky.closePrivate(m.sky);
        m.sky = null;
    }
}

function forget(ev) {
    clearTimeout(ev.timer);
    clearTimeout(ev.breakTimer);
    clearInterval(ev.ticker);
    closeMatches(ev);
    for (const ws of everyone(ev)) {
        if (ws.event === ev) ws.event = null;
        if (ws.watchEv === ev) [ws.watchEv, ws.watchMatch] = [null, null];
    }
    for (const t of ev.teams) if (t.code) teamCodes.delete(t.code);
    events.delete(ev.code);
}

function finish(ev, why, bracketWinner) {
    if (ev.state === "done") return;
    const left = [...ev.players.values()];
    let winners = [];
    if (ev.format === "bracket") {
        if (bracketWinner) winners = [bracketWinner];
        if (winners[0]) ev.winner = {id: winners[0].id, name: winners[0].info.name, kills: winners[0].kills};
    } else if (isTeams(ev)) {
        let best = null;
        if (why === "last") best = left[0] ? left[0].team : null;
        else best = TEAM_IDS.filter(t => ev.teamKills[t] > 0)
            .sort((a, b) => ev.teamKills[b] - ev.teamKills[a] || ev.teamAt[a] - ev.teamAt[b])[0] || null;
        if (best) {
            winners = left.filter(p => p.team === best);
            const t = ev.teams.find(x => x.id === best);
            ev.winner = {id: null, team: best, name: t ? t.name : TEAM_NAMES[best], kills: ev.teamKills[best]};
        }
    } else {
        const best = left.sort((a, b) => b.kills - a.kills || a.at - b.at)[0];
        if (best && (best.kills > 0 || why === "last")) {
            winners = [best];
            ev.winner = {id: best.id, name: best.info.name, kills: best.kills};
        }
    }
    ev.state = "done";
    ev.why = why;
    clearTimeout(ev.breakTimer);
    clearInterval(ev.ticker);
    for (const m of ev.matches) if (m.state === "live") m.state = "done";
    closeMatches(ev);
    for (const w of winners) send(w.ws, {op: "ev-prize", id: ev.id, name: ev.name, coins: ev.prize.coins, plane: ev.prize.plane});
    tell(ev);
    for (const ws of everyone(ev)) send(ws, {op: "ev-end", ev: view(ev, ws)});
    console.log(`Event "${ev.name}" ended (${why}): ${ev.winner ? ev.winner.name + " won" : "no winner"}`);
    ev.timer = setTimeout(() => forget(ev), KEEP_DONE_MS);
}

// The admin deleted the event: it stops for everyone, there's no winner and no prize.
function remove(ev) {
    for (const ws of everyone(ev)) if (ws !== ev.host) send(ws, {op: "ev-kicked", deleted: true, why: "The admin deleted the event."});
    console.log(`Event "${ev.name}" deleted by the admin (${ev.state})`);
    const host = ev.host;
    ev.state = "done";
    forget(ev);
    if (host) send(host, {op: "ev-closed", deleted: true});
}

// A match: some of the event's pilots in one private sky. Free-for-all and team events
// are one match; a bracket is rounds of 1v1 matches.
function openMatch(ev, players, round) {
    const m = {n: ev.matches.length, round, players, score: new Map(players.map(p => [p.id, 0])), state: "live", bye: false,
        sudden: false, winner: null, why: "", endsAt: Date.now() + ev.minutes * 60000};
    m.sky = sky.openPrivate(ev, ev.map, ev.weather, players.length);
    m.sky.match = m;
    m.timer = setTimeout(() => timeUp(ev, m), ev.minutes * 60000);
    ev.matches.push(m);
    for (const p of players) {
        if (p.ws.watchEv) unwatch(p.ws);
        send(p.ws, {op: "ev-go", id: ev.id, match: m.n, map: m.sky.map, weather: m.sky.weather, team: p.team || ""});
    }
    return m;
}

function timeUp(ev, m) {
    if (ev.state !== "live" || m.state !== "live") return;
    if (ev.format !== "bracket") return finish(ev, "time");
    const [a, b] = m.players, sa = m.score.get(a.id) || 0, sb = m.score.get(b.id) || 0;
    if (sa === sb && !m.sudden) {
        // A draw: sudden death, the next kill wins.
        m.sudden = true;
        m.endsAt = Date.now() + SUDDEN_MS;
        m.timer = setTimeout(() => timeUp(ev, m), SUDDEN_MS);
        return tell(ev);
    }
    if (sa === sb) return endMatch(ev, m, crypto.randomInt(2) ? a : b, "coin");
    endMatch(ev, m, sa > sb ? a : b, "time");
}

// A bracket duel is over: the winner goes through to the next round.
function endMatch(ev, m, winner, why) {
    if (m.state !== "live") return;
    m.state = "done";
    m.winner = winner || null;
    m.why = why;
    clearTimeout(m.timer);
    const round = ev.matches.filter(x => x.round === ev.round);
    if (round.every(x => x.state === "done") && round.map(x => x.winner).filter(p => p && ev.players.has(p.ws)).length <= 1) {
        // That was the final: the event is over now (everyone, watchers too, sees who won).
        for (const p of m.players) if (p !== winner) p.out = true;
        return nextRound(ev);
    }
    for (const p of m.players) {
        if (p !== winner) p.out = true;
        if (ev.players.has(p.ws)) send(p.ws, {op: "ev-duel-end", id: ev.id, match: m.n, won: p === winner, why});
    }
    if (m.sky) {
        for (const w of [...m.sky.watchers]) send(w, {op: "ev-watch-end", match: m.n});
        sky.closePrivate(m.sky);
        m.sky = null;
    }
    if (ev.matches.filter(x => x.round === ev.round).every(x => x.state === "done")) {
        clearTimeout(ev.breakTimer);
        ev.breakTimer = setTimeout(() => nextRound(ev), ROUND_BREAK_MS);
    }
    tell(ev);
}

function nextRound(ev) {
    if (ev.state !== "live") return;
    const alive = ev.round === 0 ? shuffle([...ev.players.values()])
        : ev.matches.filter(m => m.round === ev.round).map(m => m.winner).filter(p => p && ev.players.has(p.ws));
    if (alive.length <= 1) return finish(ev, alive.length ? "bracket" : "empty", alive[0]);
    ev.round++;
    for (let i = 0; i + 1 < alive.length; i += 2) openMatch(ev, [alive[i], alive[i + 1]], ev.round);
    if (alive.length % 2) {
        // An odd number left: the last pilot goes straight through (a bye).
        const p = alive[alive.length - 1];
        ev.matches.push({n: ev.matches.length, round: ev.round, players: [p], score: new Map(), state: "done", bye: true, sudden: false, winner: p, why: "bye"});
    }
    tell(ev);
}

function leaveTeam(ev, p) {
    const t = ev.teams.find(x => x.id === p.team);
    p.team = "";
    if (!t || ev.state !== "lobby" || t.owner !== p.id) return;
    const next = members(ev, t.id)[0];
    if (next) t.owner = next.id;
    else {
        teamCodes.delete(t.code);
        ev.teams = ev.teams.filter(x => x !== t);
    }
}

// A player is out: they left the website, left the match, or the admin removed them.
function drop(ev, ws, why) {
    const p = ev.players.get(ws);
    if (!p) return;
    ev.players.delete(ws);
    if (ws.event === ev && ws !== ev.host) ws.event = null;
    if (ev.state === "lobby") leaveTeam(ev, p);
    if (ev.state === "live") ev.gone.push({id: p.id, name: p.info.name, level: p.info.level, plane: p.info.plane, kills: p.kills, team: p.team});
    if (why === "kicked") send(ws, {op: "ev-kicked", why: "The admin removed you from the event."});
    if (ev.state === "live") {
        const m = liveMatchOf(ev, p);
        if (m && ws.sky) sky.leaveSky(ws);
        if (ev.format === "bracket") {
            // Leaving a duel hands it to the other pilot.
            if (m) endMatch(ev, m, m.players.find(x => x !== p && ev.players.has(x.ws)) || null, "left");
        } else {
            const left = [...ev.players.values()];
            const sides = isTeams(ev) ? new Set(left.map(x => x.team)).size : left.length;
            if (sides <= 1) return finish(ev, left.length ? "last" : "empty");
        }
    }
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
    const ev = ws.event, p = ev && ev.players.get(ws), m = p && ev.state === "live" && String(ev.id) === String(id) && liveMatchOf(ev, p);
    return m ? m.sky : null;
};

sky.hooks.watchSky = (ws, id, n) => {
    const ev = ws.watchEv;
    if (!ev || ev.state !== "live" || String(ev.id) !== String(id)) return null;
    const m = ev.matches.find(x => x.n === Number(n) && x.state === "live");
    return m ? m.sky : null;
};

sky.hooks.teamOf = ws => {
    const ev = ws.event, p = ev && ev.players.get(ws);
    return p ? p.team : "";
};

sky.hooks.dead = (s, ws, by) => {
    const ev = s.event, m = s.match;
    if (!ev || !m || ev.state !== "live" || m.state !== "live" || !by || by === ws.pilot) return;
    const killerWs = s.pilots.get(by), killer = killerWs && ev.players.get(killerWs), victim = ev.players.get(ws);
    if (!killer || !victim || !m.players.includes(killer)) return;
    if (killer.team && killer.team === victim.team) return;
    killer.kills++;
    killer.at = Date.now();
    m.score.set(killer.id, (m.score.get(killer.id) || 0) + 1);
    if (ev.format === "bracket") {
        if (m.sudden || m.score.get(killer.id) >= ev.kills) endMatch(ev, m, killer, m.sudden ? "sudden" : "kills");
    } else if (isTeams(ev)) {
        ev.teamKills[killer.team] = (ev.teamKills[killer.team] || 0) + 1;
        ev.teamAt[killer.team] = Date.now();
        if (ev.teamKills[killer.team] >= ev.kills) finish(ev, "kills");
    } else if (killer.kills >= ev.kills) finish(ev, "kills");
    // Scores show up straight away for the pilots and the people watching.
    if (ev.state === "live" && m.state === "live") tell(ev);
};

sky.hooks.left = (s, ws) => {
    const ev = s.event, m = s.match, p = ev && ev.players.get(ws);
    if (ev && ev.state === "live" && m && m.state === "live" && p && m.players.includes(p)) drop(ev, ws, "left");
};

function join(ev, ws, msg) {
    ev.players.set(ws, {id: "e" + ev.nextPlayer++, ws, info: pilotInfo(msg.pilot), kills: 0, at: 0, team: "", out: false});
    ws.event = ev;
}

// Someone still attached to a finished event can move on to another one.
function freeFrom(ws) {
    const ev = ws.event;
    if (!ev || ev.state !== "done") return;
    ev.players.delete(ws);
    if (ev.host === ws) ev.host = null;
    ws.event = null;
}

function findLive(msg) {
    const code = String(msg.code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (code) return events.get(code) || (teamCodes.get(code) || {}).ev || null;
    for (const ev of events.values()) if (String(ev.id) === String(msg.id)) return ev;
    return null;
}

function listView(ev) {
    return {id: ev.id, name: ev.name, format: ev.format, prize: ev.prize, viewers: ev.watchers.size, players: ev.players.size, round: ev.round,
        matches: ev.matches.filter(m => m.state === "live").map(m => ({n: m.n, names: m.players.map(p => p.info.name), score: m.players.map(p => m.score.get(p.id) || 0)}))};
}

function start(ev, ws, err) {
    if (ev.state !== "lobby") return err("started");
    if (ev.players.size < ev.min) return err("too-few");
    const list = [...ev.players.values()];
    if (ev.format === "random") {
        ev.teams = TEAM_IDS.map(id => ({id, name: TEAM_NAMES[id], owner: null, code: ""}));
        shuffle(list).forEach((p, i) => (p.team = TEAM_IDS[i % 2]));
    } else if (ev.format === "teams") {
        // Pilots without a team fill up the smaller team; both teams need someone.
        const count = TEAM_IDS.map(t => members(ev, t).length), free = list.filter(p => !p.team);
        const put = free.map(() => {
            const i = count[0] <= count[1] ? 0 : 1;
            count[i]++;
            return TEAM_IDS[i];
        });
        if (Math.min(...count) === 0) return err("teams-empty");
        free.forEach((p, i) => (p.team = put[i]));
        for (const id of TEAM_IDS) if (!ev.teams.find(t => t.id === id)) ev.teams.push({id, name: TEAM_NAMES[id], owner: null, code: ""});
        ev.teams.sort((a, b) => TEAM_IDS.indexOf(a.id) - TEAM_IDS.indexOf(b.id));
    }
    for (const t of ev.teams) if (t.code) [teamCodes.delete(t.code), (t.code = "")];
    ev.state = "live";
    if (ev.format === "bracket") nextRound(ev);
    else openMatch(ev, list, 1);
    ev.ticker = setInterval(() => tell(ev), SCORE_MS);
    console.log(`Event "${ev.name}" (${ev.format}) started with ${ev.players.size} pilots`);
    tell(ev);
}

function handle(ws, msg) {
    const op = msg.op;
    if (typeof op !== "string" || !op.startsWith("ev-")) return false;
    const err = why => send(ws, {op: "ev-err", for: op, why});
    if (op === "ev-list") {
        send(ws, {op: "ev-list", list: [...events.values()].filter(ev => ev.state === "live").map(listView)});
        return true;
    }
    if (op === "ev-create") {
        const no = admin.check(ws, msg.admin);
        if (no) return err(no), true;
        freeFrom(ws);
        if (ws.event) return err("busy"), true;
        if (events.size >= MAX_EVENTS) return err("full"), true;
        unwatch(ws);
        const max = int(msg.max, 2, MAX_PLAYERS, 8);
        const ev = {
            id: nextId++, code: newCode(), name: clean(msg.name, 40) || "Tournament", format: FORMATS.includes(msg.format) ? msg.format : "ffa",
            prize: {coins: int(msg.coins, 0, MAX_COINS, 0), plane: ID.test(msg.plane || "") ? msg.plane : ""},
            min: Math.min(max, int(msg.min, 2, MAX_PLAYERS, 2)), max, kills: int(msg.kills, 1, 100, 10), minutes: int(msg.minutes, 1, 60, 10),
            map: ID.test(msg.map || "") ? msg.map : "", weather: ID.test(msg.weather || "") ? msg.weather : "",
            state: "lobby", host: ws, hostFlies: !!msg.fly, players: new Map(), gone: [], nextPlayer: 1, watchers: new Set(),
            teams: [], teamKills: {blue: 0, red: 0}, teamAt: {blue: 0, red: 0}, matches: [], round: 0,
        };
        events.set(ev.code, ev);
        ws.event = ev;
        if (ev.hostFlies) join(ev, ws, msg);
        console.log(`Event "${ev.name}" (${ev.format}) created (code ${ev.code})`);
        tell(ev);
        return true;
    }
    if (op === "ev-join") {
        const code = String(msg.code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
        const byTeam = teamCodes.get(code), ev = byTeam ? byTeam.ev : events.get(code);
        if (!ev) return err("no-event"), true;
        freeFrom(ws);
        if (ws.event && ws.event !== ev) return err("busy"), true;
        if (ev.state !== "lobby") return send(ws, {op: "ev-err", for: op, why: "started", id: ev.id, live: ev.state === "live"}), true;
        const team = byTeam && ev.teams.find(t => t.code === code), mine = ev.players.get(ws);
        if (team && members(ev, team.id).length >= teamCap(ev) && !(mine && mine.team === team.id)) return err("team-full"), true;
        if (!mine) {
            if (ev.players.size >= ev.max) return err("full-event"), true;
            unwatch(ws);
            join(ev, ws, msg);
        }
        if (team) {
            const p = ev.players.get(ws);
            if (p.team !== team.id) {
                leaveTeam(ev, p);
                p.team = team.id;
            }
        }
        tell(ev);
        return true;
    }
    if (op === "ev-watch") {
        const ev = findLive(msg);
        if (!ev || ev.state !== "live") return err("not-live"), true;
        const p = ev.players.get(ws);
        if (p && liveMatchOf(ev, p)) return err("playing"), true;
        if (ws.event && ws.event !== ev && ws.event.state !== "done") return err("busy"), true;
        if (!ev.watchers.has(ws) && ev.watchers.size >= MAX_WATCHERS) return err("watch-full"), true;
        const live = ev.matches.filter(m => m.state === "live");
        const m = live.find(x => x.n === Number(msg.match)) || live[0];
        if (!m) return err("between-rounds"), true;
        if (ws.watchEv && ws.watchEv !== ev) unwatch(ws);
        if (ws.watching) sky.leaveSky(ws);
        ws.watchEv = ev;
        ws.watchMatch = m.n;
        ev.watchers.add(ws);
        send(ws, {op: "ev-watch-go", id: ev.id, match: m.n, map: m.sky.map, weather: m.sky.weather});
        tell(ev);
        return true;
    }
    if (op === "ev-unwatch") {
        const ev = ws.watchEv;
        unwatch(ws);
        if (ev) tell(ev);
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
    if (op === "ev-team") {
        const p = ev.players.get(ws);
        if (!p || ev.format !== "teams" || ev.state !== "lobby") return err("no-teams"), true;
        if (ev.teams.some(t => t.owner === p.id)) return tell(ev), true;
        const id = TEAM_IDS.find(t => !ev.teams.some(x => x.id === t));
        if (!id) return err("teams-full"), true;
        leaveTeam(ev, p);
        const t = {id, name: clean(msg.name, 20) || `${p.info.name}'s team`, owner: p.id, code: newCode()};
        ev.teams.push(t);
        ev.teams.sort((a, b) => TEAM_IDS.indexOf(a.id) - TEAM_IDS.indexOf(b.id));
        teamCodes.set(t.code, {ev, team: t.id});
        p.team = id;
        tell(ev);
        return true;
    }
    if (ws !== ev.host) return err("not-host"), true;
    if (op === "ev-kick") {
        for (const [pws, p] of ev.players) if (p.id === msg.id && pws !== ws) drop(ev, pws, "kicked");
    } else if (op === "ev-delete") {
        remove(ev);
    } else if (op === "ev-cancel") {
        if (ev.state === "live") return finish(ev, "cancelled"), true;
        for (const pws of ev.players.keys()) if (pws !== ws) send(pws, {op: "ev-kicked", why: "The admin closed the event."});
        forget(ev);
        ws.event = null;
        send(ws, {op: "ev-closed"});
    } else if (op === "ev-start") start(ev, ws, err);
    return true;
}

function closed(ws) {
    unwatch(ws);
    const ev = ws.event;
    if (!ev) return;
    drop(ev, ws, "left");
    if (ws === ev.host) hostGone(ev);
}

function summary() {
    let watching = 0;
    for (const ev of events.values()) watching += ev.watchers.size;
    return `Events: ${events.size} (${watching} watching).`;
}

module.exports = {handle, closed, summary};
