(function () {
    const D = window.BitFlightMode = window.BitFlightMode || {};
    const KEY = "raceBest";
    const RINGS = 12, RADIUS = 48;

    function bestTimes() {
        try {
            return JSON.parse(localStorage.getItem(KEY) || "{}") || {};
        } catch (e) {
            return {};
        }
    }

    function saveBest(mapId, t) {
        const all = bestTimes();
        all[mapId] = t;
        try {
            localStorage.setItem(KEY, JSON.stringify(all));
        } catch (e) {}
    }

    function clock(t) {
        if (!(t >= 0)) return "–";
        const m = Math.floor(t / 60), s = t - m * 60;
        return `${m}:${s.toFixed(2).padStart(5, "0")}`;
    }

    D.raceClock = clock;
    D.raceBest = mapId => bestTimes()[mapId];

    D.makeRace = function (T, scene, world, mapId) {
        const size = world.size, start = new T.Vector3(0, 0, size * 0.15);
        start.y = world.ground(start.x, start.z) + 650;
        const rings = [];
        let pos = start.clone(), heading = Math.PI, climb = 0;
        let seed = 0;
        for (const ch of mapId) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
        const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
        for (let i = 0; i < RINGS; i++) {
            heading += (rand() - 0.5) * 1.1;
            const step = 750 + rand() * 350;
            const next = pos.clone().add(new T.Vector3(Math.sin(heading) * step, 0, Math.cos(heading) * step));
            const lim = size * 0.36, r = Math.hypot(next.x, next.z);
            if (r > lim) {
                heading += Math.PI * 0.6;
                next.copy(pos).add(new T.Vector3(Math.sin(heading) * step, 0, Math.cos(heading) * step));
            }
            const ground = Math.max(world.ground(next.x, next.z), world.water > -1000 ? world.water : -1e9);
            climb = Math.max(-200, Math.min(250, climb + (rand() - 0.5) * 220));
            next.y = Math.max(ground + 220, Math.min(ground + 900, pos.y + climb));
            rings.push({pos: next, normal: next.clone().sub(pos).normalize()});
            pos = next;
        }
        const group = new T.Group();
        const ringGeo = new T.TorusGeometry(RADIUS, 4.5, 12, 48);
        const mats = {
            next: new T.MeshBasicMaterial({color: new T.Color(0xffd23f).multiplyScalar(2.2), transparent: true, opacity: 0.95}),
            later: new T.MeshBasicMaterial({color: new T.Color(0x4fc3ff).multiplyScalar(1.4), transparent: true, opacity: 0.45}),
            last: new T.MeshBasicMaterial({color: new T.Color(0x6dff8f).multiplyScalar(2), transparent: true, opacity: 0.95}),
        };
        const beamMat = new T.MeshBasicMaterial({color: new T.Color(0xffd23f).multiplyScalar(1.5), transparent: true, opacity: 0.22, depthWrite: false, blending: T.AdditiveBlending});
        rings.forEach((r, i) => {
            const m = new T.Mesh(ringGeo, mats.later);
            m.position.copy(r.pos);
            m.lookAt(r.pos.clone().add(r.normal));
            group.add(m);
            r.mesh = m;
        });
        const beam = new T.Mesh(new T.CylinderGeometry(6, 6, 1400, 10, 1, true), beamMat);
        group.add(beam);
        scene.add(group);

        const race = {
            index: 0, time: 0, done: false, count: RINGS, misses: 0, mapId,
            best: bestTimes()[mapId],
            next: () => rings[race.index],
            spawnPoint() {
                const from = race.index > 0 ? rings[race.index - 1].pos : start;
                const to = rings[Math.min(race.index, RINGS - 1)].pos;
                return {pos: from.clone(), look: to.clone()};
            },
            paint() {
                rings.forEach((r, i) => {
                    r.mesh.visible = i >= race.index;
                    r.mesh.material = i === race.index ? (i === RINGS - 1 ? mats.last : mats.next) : mats.later;
                });
                const n = rings[race.index];
                beam.visible = !!n;
                if (n) beam.position.set(n.pos.x, n.pos.y + 700 + RADIUS, n.pos.z);
            },
            update(dt, plane) {
                if (race.done) return null;
                race.time += dt;
                const r = rings[race.index];
                r.mesh.rotation.z += dt * 0.6;
                if (!plane.alive) return null;
                const d = plane.pos.clone().sub(r.pos), along = d.dot(r.normal);
                const radial = d.clone().addScaledVector(r.normal, -along).length();
                const was = race.prevAlong === undefined ? along : race.prevAlong;
                race.prevAlong = along;
                race.dist = d.length();
                if (was < 0 && along >= 0 && Math.abs(along) < 120) {
                    if (radial <= RADIUS + 6) {
                        race.index++;
                        race.prevAlong = undefined;
                        if (race.index >= RINGS) {
                            race.done = true;
                            race.paint();
                            return "finish";
                        }
                        race.paint();
                        return "ring";
                    }
                    if (radial < RADIUS * 3) {
                        race.misses++;
                        return "miss";
                    }
                }
                return null;
            },
            finish() {
                const isBest = !(race.best > 0) || race.time < race.best;
                if (isBest) saveBest(mapId, race.time);
                return {time: race.time, best: isBest ? race.time : race.best, isBest, previous: race.best};
            },
            dispose() {
                scene.remove(group);
                ringGeo.dispose();
            },
        };
        race.paint();
        return race;
    };
})();
