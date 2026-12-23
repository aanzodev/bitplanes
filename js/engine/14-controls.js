BitModules[14] = function (M, j, t) {
    "use strict";
    (t.d(j, "a", function () {
        return y;
    }),
        t.d(j, "c", function () {
            return T;
        }),
        t.d(j, "d", function () {
            return c;
        }),
        t.d(j, "e", function () {
            return o;
        }),
        t.d(j, "b", function () {
            return S;
        }),
        t.d(j, "f", function () {
            return F;
        }));
    var L = t(1),
        N = t(0),
        i = t(3),
        u = t(4);
    var e = t(15),
        I = t(5),
        D = t(8),
        g = t(7),
        a = t(9),
        P = t(10),
        Q = t(2),
        R = t(6);

    function y(M, j, t) {
        let N = Object(i.f)(() => {
                let M = j.hasPlane();
                M && Object(a.i)(M);
            }, 30),
            u = !1,
            e = !1,
            I = !1,
            D = !1,
            y = !1;
        return (
            setInterval(() => {
                let t = j.hasPlane();
                if (t)
                    (u && (c(M, t, !0), g.c.bullets++, N()),
                        e && ((t.thrust -= 2), t.thrust < 0 && (t.thrust = 0), N()),
                        I &&
                            ((t.thrust += 2),
                            t.thrust > (t.maxThrust || L.k) && (t.thrust = t.maxThrust || L.k),
                            N()),
                        (t.elevator = D && !y ? -1 : !D && y ? 1 : 0));
                else {
                    const M = j.hasPilot();
                    M &&
                        (M.landed && (D && !y ? (M.velocity.x = -10) : !D && y && (M.velocity.x = 10)),
                        M.parachute && (D && !y ? (M.velocity.x = -20) : !D && y && (M.velocity.x = 20)),
                        M.landed && I && ((M.landed = !1), (M.velocity.y = -10)));
                }
            }, L.c),
            document.addEventListener(
                "keydown",
                (L) => {
                    if (t.thrustLevers.up.includes(L.code)) I = !0;
                    else if (t.thrustLevers.down.includes(L.code)) e = !0;
                    else if (t.elevator.up.includes(L.code)) D = !0;
                    else if (t.elevator.down.includes(L.code)) y = !0;
                    else if (L.code === t.fire) u = !0;
                    else if (L.code === t.missile) {
                        let t = j.hasPlane();
                        t && (o(M, t), g.c.missiles++, N());
                    } else if (L.code === (t.flare || "KeyQ")) {
                        let t = j.hasPlane();
                        t && (F(M, t), N());
                    } else {
                        if (L.code !== t.catapult) return;
                        if (j.hasPlane()) S(M, j);
                        else {
                            let t = j.hasPilot();
                            t && t.deployParachute(M);
                        }
                    }
                    L.preventDefault();
                },
                !0,
            ),
            document.addEventListener(
                "keyup",
                (M) => {
                    if (t.thrustLevers.up.includes(M.code)) I = !1;
                    else if (t.thrustLevers.down.includes(M.code)) e = !1;
                    else if (t.elevator.up.includes(M.code)) D = !1;
                    else if (t.elevator.down.includes(M.code)) y = !1;
                    else {
                        if (M.code !== t.fire) return;
                        u = !1;
                    }
                    M.preventDefault();
                },
                !0,
            ),
            function (M) {
                j = M;
            }
        );
    }

    function T(M, j) {
        for (let t of M) t instanceof u.a ? A(t, j) : t instanceof I.a && n(t, j);
    }

    function A(M, j) {
        const t = Object(N.h)(M.velocity);
        let i = 1 - t / (L.l * L.d);
        (t > L.l && (i = 1 - 1 / L.d),
            (M.angle += i * L.e * (M.turnRate || 1) * M.elevator * j),
            M.angle < 0 && (M.angle += 2 * Math.PI),
            M.angle > 2 * Math.PI && (M.angle -= 2 * Math.PI));
    }

    function n(M, j) {
        const t = Object(N.h)(M.velocity);
        let i = 1 - t / (L.l * L.d);
        (t > L.l && (i = 1 - 1 / 1.5), (M.angle += 10 * (M.smart ? 1.8 : 1) * i * M.elevator * j));
    }

    // Admin aimbot (console: aimbot): where to point a shot so it meets the enemy plane
    // ahead. Bullets keep the shooter's speed and fall with gravity (9.81, in the same
    // time units as velocity), and the world wraps left to right.
    function aimAt(M, p, from) {
        const S = 120 * (p.bulletSpeed || 1), W = M.width || 0, G = 9.81, cone = Math.cos(Math.PI / 4);
        let best = null, bestDot = cone;
        for (const o of M) {
            if (!(o instanceof u.a) || o === p || (p.team && o.team === p.team)) continue;
            let dx = o.position.x - from.x;
            W && Math.abs(dx) > W / 2 && (dx -= Math.sign(dx) * W);
            const dy = o.position.y - from.y, d = Math.hypot(dx, dy);
            if (d < 1 || d > 900) continue;
            const dot = (dx * p.forward.x + dy * p.forward.y) / d;
            dot > bestDot && ((best = {o, dx, dy}), (bestDot = dot));
        }
        if (!best) return null;
        const vx = best.o.velocity.x - p.velocity.x, vy = best.o.velocity.y - p.velocity.y;
        let t = Math.hypot(best.dx, best.dy) / S, qx = 0, qy = 0;
        for (let k = 0; k < 5; k++) {
            qx = best.dx + vx * t;
            qy = best.dy + vy * t - 0.5 * G * t * t;
            t = Math.hypot(qx, qy) / S;
        }
        const q = Math.hypot(qx, qy);
        return q > 0 ? Object(N.s)(qx / q, qy / q) : null;
    }

    function c(M, j, aim) {
        if (M.frozen) return;
        if (M.has(j)) {
            if (j.ammo > 0) {
                (j.ammo--, window.BitSound && window.BitSound.gun(j));
                const t = (function (P) {
                    const j = new e.a(P),
                        from = Object(N.a)(P.position, Object(N.e)(P.forward, P.radius + 5)),
                        dir = (aim && window.BitAimbot && aimAt(M, P, from)) || P.forward;
                    return (
                        j.move(from),
                        (j.velocity = Object(N.a)(
                            Object(N.c)(P.velocity),
                            Object(N.e)(dir, 120 * (P.bulletSpeed || 1)),
                        )),
                        j
                    );
                })(j);
                M.add(t);
            }
            0 !== j.ammo ||
                j.gunReloading ||
                ((j.gunReloading = !0),
                j.setTimeout(
                    () => {
                        ((j.ammo = j.maxAmmo), (j.gunReloading = !1));
                    },
                    3 * L.n * (j.reloadRate || 1),
                ));
        }
    }

    function o(M, j) {
        if (M.frozen) return;
        if (M.has(j)) {
            if (j.missiles > 0) {
                (j.missiles--, window.BitSound && window.BitSound.missile(j));
                const t = (function (M) {
                    const j = new I.a(M);
                    return (
                        j.move(Object(N.a)(M.position, Object(N.e)(M.normal, -12))),
                        (j.angle = M.angle),
                        (j.velocity = Object(N.a)(Object(N.c)(M.velocity), Object(N.e)(M.normal, -20))),
                        (j.forward = Object(N.c)(M.forward)),
                        (j.normal = Object(N.c)(M.normal)),
                        j
                    );
                })(j);
                t.smart = !!j.smartMissiles;
                (j.timeout(L.n, () => (t.justDeployed = !1)),
                    (function (M, j) {
                        function t() {
                            var t, L;
                            if (M.has(j) && j.flared) return void K(M, j);
                            if (M.has(j))
                                if (void 0 !== j.target)
                                    if (M.has(j.target)) {
                                        let t = Object(i.c)(j.position, j.target.position, M);
                                        if (j.smart && Object(N.q)(j.position, t) < 50) return void (j.position = Object(N.c)(j.target.position));
                                        if (j.smart && j.target.velocity) {
                                            const k = Math.min(1, Object(N.q)(j.position, t) / Math.max(1, Object(N.h)(j.velocity)));
                                            t = Object(N.a)(t, Object(N.e)(j.target.velocity, k));
                                        }
                                        const L = Object(N.b)(Object(N.r)(t, j.position), j.forward);
                                        ((j.elevator = j.smart ? Math.max(-1, Math.min(1, 4 * L)) : Math.sign(L) > 0 ? 1 : -1),
                                            Object(N.a)(j.position, Object(N.e)(j.velocity, 4)).y >
                                                M.ground &&
                                                (j.elevator = Math.sign(j.forward.x) > 0 ? -1 : 1));
                                    } else ((j.target = void 0), (j.elevator = 0));
                                else {
                                    let i,
                                        e = j.smart ? 1600 : 700;
                                    for (let I of M)
                                        if (I instanceof u.a) {
                                            if (I === j.source) continue;
                                            if (I.flareUntil > performance.now()) {
                                                Object(N.q)(j.position, I.position) < 700 && (j.flared = !0);
                                                continue;
                                            }
                                            if (
                                                void 0 !==
                                                    (null === (t = I.player) || void 0 === t
                                                        ? void 0
                                                        : t.team) &&
                                                void 0 !==
                                                    (null === (L = j.source.player) || void 0 === L
                                                        ? void 0
                                                        : L.team) &&
                                                I.player.team === j.source.player.team
                                            )
                                                continue;
                                            const M = Object(N.q)(j.position, I.position);
                                            M < e && ((i = I), (e = M));
                                        }
                                    if (i) {
                                        const M = Object(N.b)(Object(N.r)(i.position, j.position), j.forward);
                                        (j.smart || Math.abs(M) < Math.PI / 5 || e < 100) && (j.target = i);
                                    }
                                }
                        }
                        (j.setTimeout(function () {
                            j.thrust = j.smart ? 11 : 8;
                            const M = j.setInterval(t, 30);
                            setTimeout(() => {
                                (clearInterval(M), (j.thrust = 0));
                            }, (j.smart ? 16 : 12) * L.n);
                        }, j.smart ? 120 : 500),
                            (j.target = void 0));
                    })(M, t),
                    M.add(t));
            }
            0 !== j.missiles ||
                j.missileReloading ||
                ((j.missileReloading = !0),
                j.setTimeout(
                    () => {
                        ((j.missiles = j.maxMissiles), (j.missileReloading = !1));
                    },
                    10 * L.n * (j.reloadRate || 1) * (j.missileReloadRate || 1),
                ));
        }
    }

    function S(M, j) {
        let t = j.hasPlane();
        if (t) {
            t.catapultPilot();
            let L = new D.b(t);
            ((L.color = j.color),
                (L.player = j),
                window.bitPilotSprite && (L.sprite = window.bitPilotSprite(j) || L.sprite),
                L.move(Object(N.a)(t.position, Object(N.e)(t.normal, 5))),
                (L.velocity = Object(N.a)(t.velocity, Object(N.p)(Object(N.e)(t.normal, 20), N.m))),
                M.add(L),
                j.control(L));
        }
    }

    function K(M, j) {
        let t,
            L = 900;
        for (const i of M.effects)
            if (i.sprite === Q.b.flare) {
                const M = Object(N.q)(j.position, i.position);
                M < L && ((t = i), (L = M));
            }
        if (!t) return void (j.elevator = 0);
        if (L < 30) return void (Object(R.d)(M, j), M.delete(j), M.effects.delete(t));
        const i = Object(N.b)(Object(N.r)(t.position, j.position), j.forward);
        ((j.elevator = Math.sign(i) > 0 ? 1 : -1),
            Object(N.a)(j.position, Object(N.e)(j.velocity, 4)).y > M.ground &&
                (j.elevator = Math.sign(j.forward.x) > 0 ? -1 : 1));
    }

    function X(M, t) {
        const k = setInterval(() => {
            if (!M.effects.has(t)) return clearInterval(k);
            const s = new P.f(Q.b.puff);
            (s.position = Object(N.c)(t.position)),
                (s.velocity = Object(N.s)(0.1 * t.velocity.x, -1)),
                (s.angle = 2 * Math.PI * Math.random()),
                (s.scale = 0.45 + 0.25 * Math.random()),
                (s.scaleRate = 0.7),
                (s.opacity = 0.75),
                (s.opacityRate = 0.3),
                M.effects.add(s);
        }, 30);
    }

    function F(M, j) {
        if (!M.has(j) || !(j.maxFlares > 0) || !(j.flares > 0)) return;
        (j.flares--, window.BitSound && window.BitSound.flares(j));
        j.flareUntil = performance.now() + 3500;
        for (let t of M.worldEntities)
            t instanceof I.a &&
                t.source !== j &&
                (t.target === j || (void 0 === t.target && Object(N.q)(t.position, j.position) < 700)) &&
                ((t.target = void 0), (t.flared = !0), (t.elevator = 0));
        for (let k = 0; k < 20; k++)
            setTimeout(
                () => {
                    if (!M.has(j)) return;
                    const t = new P.c(Q.b.flare),
                        fan = (k % 2 ? 0.55 : 0) + (0.45 * (Math.floor(k / 2) % 4)) / 3 + 0.1 * Math.random();
                    (t.duration = 4000 + 1000 * Math.random()),
                        (t.position = Object(N.a)(j.position, Object(N.e)(j.forward, -10), Object(N.e)(j.normal, -4))),
                        (t.velocity = Object(N.a)(
                            Object(N.e)(j.velocity, 0.55),
                            Object(N.e)(j.forward, -28 + 14 * fan),
                            Object(N.e)(j.normal, -8 - 36 * fan),
                        )),
                        (t.size = 4),
                        M.effects.add(t),
                        X(M, t);
                },
                125 * Math.floor(k / 2),
            );
        0 !== j.flares ||
            j.flareReloading ||
            ((j.flareReloading = !0),
            j.setTimeout(() => {
                (j.flares = j.maxFlares), (j.flareReloading = !1);
            }, 8 * L.n));
    }
};
