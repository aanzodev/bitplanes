// Hangar: your plane parked in a 3D hangar, with its real paint. Chrome reflects the hangar,
// animated paints cycle, galaxy shows its stars. Drag to turn it around.
// Used by the Locker while you pick a plane, paint or pattern.
window.BitHangar = (function () {
    const D = () => window.BitFlightMode || {};
    let T = null, R = null, scene = null, cam = null, held = null, heldKey = "", gen = -1, raf = 0, failed = false, mirror = null, starting = null;
    let lookY = 2.6, yaw = 0.75, pitch = 0.07, drag = null, idle = 0, fit = 20, lastSpec = null, loading = null;
    const canvas = document.createElement("canvas");
    canvas.className = "hangar-canvas";

    function loadThree() {
        if (window.THREE) return Promise.resolve(window.THREE);
        if (loading) return loading;
        return (loading = new Promise((resolve, reject) => {
            const s = document.createElement("script");
            s.src = (window.BitBase || "") + "js/vendor/three.min.js";
            s.onload = () => (window.THREE ? resolve(window.THREE) : reject(new Error("no three")));
            s.onerror = reject;
            document.head.appendChild(s);
        }));
    }

    function tex(w, h, draw, repeat) {
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        draw(c.getContext("2d"), w, h);
        const t = new T.CanvasTexture(c);
        t.encoding = T.sRGBEncoding;
        if (repeat) {
            t.wrapS = t.wrapT = T.RepeatWrapping;
            t.repeat.set(repeat[0], repeat[1]);
        }
        t.anisotropy = 4;
        return t;
    }

    function noise(g, w, h, n, a) {
        for (let i = 0; i < n; i++) {
            g.fillStyle = `rgba(${Math.random() < 0.5 ? "0,0,0" : "255,255,255"},${Math.random() * a})`;
            g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3);
        }
    }

    function build() {
        scene = new T.Scene();
        scene.background = new T.Color(0x1a1d21);
        scene.fog = new T.Fog(0x1a1d21, 60, 140);
        const W = 90, H = 26, Dp = 70;
        const std = (o) => new T.MeshStandardMaterial(o);

        // Polished concrete floor with yellow taxi lines.
        const floor = new T.Mesh(new T.PlaneGeometry(W, Dp), std({
            roughness: 0.18, metalness: 0.2, color: 0xffffff, transparent: true, opacity: 0.7,
            map: tex(1024, 1024, (g, w, h) => {
                g.fillStyle = "#44484d";
                g.fillRect(0, 0, w, h);
                noise(g, w, h, 9000, 0.07);
                g.strokeStyle = "rgba(0,0,0,.35)";
                g.lineWidth = 2;
                for (let i = 0; i <= 8; i++) {
                    g.beginPath(); g.moveTo(i * w / 8, 0); g.lineTo(i * w / 8, h); g.stroke();
                    g.beginPath(); g.moveTo(0, i * h / 8); g.lineTo(w, i * h / 8); g.stroke();
                }
                g.fillStyle = "#d9a520";
                g.fillRect(0, h * 0.72, w, 10);
                g.fillRect(w * 0.18, 0, 8, h);
                g.fillRect(w * 0.82, 0, 8, h);
                for (let i = 0; i < 12; i++) g.fillRect(w * 0.5 - 4, i * h / 12, 8, h / 24);
            }),
        }));
        floor.rotation.x = -Math.PI / 2;
        scene.add(floor);

        // Corrugated steel walls.
        const wallMap = tex(512, 256, (g, w, h) => {
            for (let x = 0; x < w; x++) {
                const v = 110 + 40 * Math.sin((x / w) * Math.PI * 2 * 24);
                g.fillStyle = `rgb(${v},${v + 4},${v + 8})`;
                g.fillRect(x, 0, 1, h);
            }
            noise(g, w, h, 4000, 0.06);
            g.fillStyle = "rgba(0,0,0,.4)";
            g.fillRect(0, h * 0.48, w, 3);
        }, [6, 2]);
        const wallMat = std({map: wallMap, roughness: 0.55, metalness: 0.5, color: 0x9aa0a8});
        const wall = (w, h, x, z, ry) => {
            const m = new T.Mesh(new T.PlaneGeometry(w, h), wallMat);
            m.position.set(x, h / 2, z);
            m.rotation.y = ry;
            scene.add(m);
        };
        wall(W, H, 0, -Dp / 2, 0);
        wall(Dp, H, -W / 2, 0, Math.PI / 2);
        wall(Dp, H, W / 2, 0, -Math.PI / 2);
        wall(W, H, 0, Dp / 2, Math.PI);
        const roof = new T.Mesh(new T.PlaneGeometry(W, Dp), std({color: 0x2a2e33, roughness: 0.8, metalness: 0.3}));
        roof.rotation.x = Math.PI / 2;
        roof.position.y = H;
        scene.add(roof);

        // Steel trusses: columns, diagonal braces and roof beams.
        const steel = std({color: 0x2b3036, roughness: 0.45, metalness: 0.8});
        const beam = (a, b, s = 0.45) => {
            const A = new T.Vector3(...a), B = new T.Vector3(...b), len = A.distanceTo(B);
            const m = new T.Mesh(new T.BoxGeometry(s, s, len), steel);
            m.position.copy(A).add(B).multiplyScalar(0.5);
            m.lookAt(B);
            scene.add(m);
        };
        for (let x = -W / 2 + 1; x <= W / 2 - 1; x += 11) {
            beam([x, 0, -Dp / 2 + 0.6], [x, H, -Dp / 2 + 0.6], 0.7);
            beam([x, H - 0.8, -Dp / 2 + 0.6], [x, H - 0.8, Dp / 2 - 0.6], 0.6);
            if (x + 11 <= W / 2) beam([x, 2, -Dp / 2 + 0.8], [x + 11, H - 2, -Dp / 2 + 0.8], 0.35);
        }
        for (let z = -Dp / 2 + 1; z <= Dp / 2 - 1; z += 10) {
            beam([-W / 2 + 0.6, 0, z], [-W / 2 + 0.6, H, z], 0.7);
            beam([W / 2 - 0.6, 0, z], [W / 2 - 0.6, H, z], 0.7);
        }

        // A high window and the ceiling lamps: bright shapes for chrome to reflect.
        const glow = c => new T.MeshBasicMaterial({color: c, fog: false});
        const win = new T.Mesh(new T.PlaneGeometry(26, 6), glow(0xdfe9f2));
        win.position.set(18, H - 5, -Dp / 2 + 0.3);
        scene.add(win);
        for (let i = 0; i < 4; i++) {
            const bar = new T.Mesh(new T.BoxGeometry(0.25, 6, 0.3), steel);
            bar.position.set(18 - 9.75 + i * 6.5, H - 5, -Dp / 2 + 0.5);
            scene.add(bar);
        }
        for (const [x, z] of [[-14, -8], [0, -8], [14, -8], [-14, 8], [0, 8], [14, 8]]) {
            const lamp = new T.Mesh(new T.CylinderGeometry(1.1, 1.4, 0.5, 16), glow(0xfff4dc));
            lamp.position.set(x, H - 2.5, z);
            scene.add(lamp);
        }

        // Crates and a tool cart along the walls.
        const crate = std({color: 0x8a6a42, roughness: 0.85, map: tex(128, 128, (g, w, h) => {
            g.fillStyle = "#9a7a4e"; g.fillRect(0, 0, w, h);
            g.strokeStyle = "#5a4024"; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
            g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h); g.stroke();
            noise(g, w, h, 600, 0.12);
        })});
        for (const [x, y, z, s] of [[-36, 1.5, -28, 3], [-32.5, 1.5, -28, 3], [-34.5, 4.5, -28, 3], [36, 1.2, -26, 2.4], [36, 3.6, -26, 2.4], [-38, 1, 20, 2]]) {
            const b = new T.Mesh(new T.BoxGeometry(s, s, s), crate);
            b.position.set(x, y, z);
            scene.add(b);
        }

        // Lights: warm lamps from above, cool daylight from the window.
        scene.add(new T.HemisphereLight(0xdfe6ee, 0x30302c, 0.55));
        const key = new T.SpotLight(0xfff1d8, 2.4, 0, 0.7, 0.6, 1);
        key.position.set(4, H - 2, 6);
        key.target.position.set(0, 0, 0);
        scene.add(key, key.target);
        const fill = new T.DirectionalLight(0xcfe0f5, 0.9);
        fill.position.set(20, 18, -30);
        scene.add(fill);
        const rim = new T.DirectionalLight(0xffffff, 0.6);
        rim.position.set(-20, 10, 20);
        scene.add(rim);

        // Reflections: the hangar itself, so chrome paints mirror the lamps, window and walls.
        const pm = new T.PMREMGenerator(R);
        const envScene = scene.clone();
        envScene.fog = null;
        // Brighter light strips only the reflections see, so chrome reads as silver, not black.
        for (const z of [-10, 0, 10]) {
            const strip = new T.Mesh(new T.PlaneGeometry(60, 2.2), new T.MeshBasicMaterial({color: 0xffffff}));
            strip.rotation.x = Math.PI / 2;
            strip.position.set(0, H - 1.2, z);
            envScene.add(strip);
        }
        const bigWin = new T.Mesh(new T.PlaneGeometry(W * 0.8, 9), new T.MeshBasicMaterial({color: 0xcfdbe8}));
        bigWin.position.set(0, H - 6, Dp / 2 - 0.4);
        bigWin.rotation.y = Math.PI;
        envScene.add(bigWin);
        envScene.add(new T.AmbientLight(0xffffff, 1.6));
        const bright = new Map();
        envScene.traverse(o => {
            if (!o.isMesh || !o.material.isMeshStandardMaterial) return;
            if (!bright.has(o.material)) bright.set(o.material, new T.MeshBasicMaterial({map: o.material.map, color: new T.Color(o.material.color).multiplyScalar(o.material === wallMat ? 1.25 : 0.9)}));
            o.material = bright.get(o.material);
        });
        envScene.position.y = -4; // look from the plane's height, not from the floor
        envScene.updateMatrixWorld(true);
        scene.environment = pm.fromScene(envScene, 0.03).texture;
        pm.dispose();

        cam = new T.PerspectiveCamera(34, 1, 0.5, 300);
    }

    function blobShadow(r) {
        const m = new T.Mesh(new T.PlaneGeometry(r * 2, r * 2), new T.MeshBasicMaterial({transparent: true, depthWrite: false,
            map: tex(128, 128, (g, w, h) => {
                const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
                gr.addColorStop(0, "rgba(0,0,0,.6)");
                gr.addColorStop(1, "rgba(0,0,0,0)");
                g.fillStyle = gr;
                g.fillRect(0, 0, w, h);
            })}));
        m.rotation.x = -Math.PI / 2;
        m.position.y = 0.02;
        return m;
    }

    function setPlane(spec) {
        const F = D();
        if (!F.buildPlaneModel) return;
        const k = [spec.shape, spec.color, spec.id, spec.pattern || ""].join("|");
        if (k === heldKey && gen === (F.modelGen || 0) && held) return;
        if (held) scene.remove(held);
        if (mirror) scene.remove(mirror);
        const a = park(F, spec);
        // Wet, polished floor: an upside-down second copy under the see-through floor reads as a reflection.
        mirror = park(F, spec).g;
        mirror.scale.y = -1;
        scene.add(mirror);
        held = a.g;
        heldKey = k;
        gen = F.modelGen || 0;
        fit = Math.max(a.size.x, a.size.z, a.size.y * 2) * 0.95 + 2;
        lookY = a.lift + (a.box.min.y + a.box.max.y) / 2;
        scene.add(held);
    }

    function park(F, spec) {
        const keep = {pbr: F.pbr, shadows: F.shadows, THREE: F.THREE};
        F.THREE = T;
        F.pbr = true;
        F.shadows = false;
        const model = F.buildPlaneModel(spec.shape, spec.color, spec.id, {pattern: spec.pattern || ""});
        Object.assign(F, {pbr: keep.pbr === undefined ? true : keep.pbr, shadows: keep.shadows, THREE: keep.THREE || T});
        // Parked: no afterburner flames or engine glow.
        (model.burners || []).concat(model.glows || []).forEach(b => b && (b.mesh || b).visible !== undefined && ((b.mesh || b).visible = false));
        const g = new T.Group();
        g.add(model.group);
        const box = new T.Box3().setFromObject(model.group), size = box.getSize(new T.Vector3());
        const r = Math.max(size.x, size.z) / 2;
        model.group.position.y = -box.min.y + Math.max(0.9, Math.min(1.8, size.y * 0.22));
        // Simple landing gear so it stands on the floor.
        const gearMat = new T.MeshStandardMaterial({color: 0x9aa0a6, roughness: 0.4, metalness: 0.8});
        const tire = new T.MeshStandardMaterial({color: 0x161616, roughness: 0.9});
        const belly = model.group.position.y + box.min.y + 0.4;
        const long = "z";
        const ext = long === "z" ? [box.min.z, box.max.z] : [box.min.x, box.max.x];
        const len = ext[1] - ext[0], wheelR = Math.min(0.42, Math.max(0.28, belly * 0.22));
        for (const [f, side] of [[0.22, 0], [0.62, -1], [0.62, 1]]) {
            const along = ext[0] + len * f, across = side * Math.max(1, (long === "z" ? size.x : size.z) * 0.12);
            const pos = long === "z" ? [across, 0, along] : [along, 0, across];
            const strut = new T.Mesh(new T.CylinderGeometry(0.09, 0.09, belly, 8), gearMat);
            strut.position.set(pos[0], belly / 2, pos[2]);
            const wheel = new T.Mesh(new T.CylinderGeometry(wheelR, wheelR, wheelR * 0.7, 16), tire);
            wheel.rotation[long === "z" ? "z" : "x"] = Math.PI / 2;
            wheel.position.set(pos[0], wheelR, pos[2]);
            g.add(strut, wheel);
        }
        g.add(blobShadow(r * 1.25));
        // Centre it.
        const c = box.getCenter(new T.Vector3());
        g.children.forEach(o => (o.position.x -= c.x, o.position.z -= c.z));
        return {g, size, box, lift: model.group.position.y};
    }

    function frame(now) {
        raf = 0;
        if (!canvas.isConnected || canvas.closest("[hidden]")) return;
        raf = requestAnimationFrame(frame);
        const w = canvas.clientWidth, h = canvas.clientHeight;
        if (!w || !h) return;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) R.setSize(w, h, false), R.setPixelRatio(dpr);
        if (!drag && now - idle > 2500) yaw += 0.0025;
        const dist = fit * (w / h < 1.2 ? 1.3 : 0.95);
        cam.aspect = w / h;
        cam.position.set(Math.sin(yaw) * Math.cos(pitch) * dist, lookY + Math.sin(pitch) * dist, Math.cos(yaw) * Math.cos(pitch) * dist);
        cam.lookAt(0, lookY, 0);
        cam.updateProjectionMatrix();
        if (D().tickPaints) D().tickPaints(now / 1000);
        R.render(scene, cam);
    }

    function bindDrag() {
        canvas.addEventListener("pointerdown", e => {
            drag = {x: e.clientX, y: e.clientY, yaw, pitch};
            canvas.setPointerCapture(e.pointerId);
        });
        canvas.addEventListener("pointermove", e => {
            if (!drag) return;
            yaw = drag.yaw - (e.clientX - drag.x) * 0.008;
            pitch = Math.max(0.03, Math.min(0.7, drag.pitch + (e.clientY - drag.y) * 0.005));
        });
        const end = () => (drag = null, (idle = performance.now()));
        canvas.addEventListener("pointerup", end);
        canvas.addEventListener("pointercancel", end);
    }

    // Puts the hangar into `host` and parks `spec` ({shape, color, id, pattern}) in it.
    // Resolves true when it is showing, false when 3D isn't available (the caller keeps its picture).
    async function mount(host, spec) {
        lastSpec = spec;
        if (failed || !host) return false;
        try {
            // One set-up only, even when two callers arrive while three.js is still loading.
            starting = starting || (async () => {
                T = await loadThree();
                if (T.ColorManagement) T.ColorManagement.legacyMode = false;
                R = new T.WebGLRenderer({canvas, antialias: true, powerPreference: "low-power"});
                R.outputEncoding = T.sRGBEncoding;
                R.toneMapping = T.ACESFilmicToneMapping;
                R.toneMappingExposure = 1.1;
                build();
                bindDrag();
            })();
            await starting;
        } catch (e) {
            failed = true;
            return false;
        }
        if (!host.isConnected) return false;
        if (canvas.parentElement !== host) host.appendChild(canvas);
        setPlane(lastSpec);
        host.classList.add("hangar-on");
        if (!raf) raf = requestAnimationFrame(frame);
        return true;
    }

    // A picture of what the hangar shows right now (PNG data URL).
    function snapshot() {
        if (!R || !scene) return null;
        R.render(scene, cam);
        return canvas.toDataURL("image/png");
    }

    // The lobby's Hangar card: keeps your selected plane parked there with its paint.
    let lobbyKey = "";
    function lobbyTick() {
        const host = document.querySelector(".lh-stage"), m = window.BitMarket;
        if (!host || !m || !host.offsetWidth) return;
        const p = m.selected(), pattern = m.patternOf(p) || "";
        // A paint you are only trying on (Item Shop preview) shows instead of yours.
        if (preview && (m.ownsPaint(preview.color) || preview.plane !== p.id)) preview = null;
        const color = (preview && preview.color) || m.colorOf(p) || p.color;
        const card = host.closest(".hangar-view");
        const fin = window.BitCatalog && window.BitCatalog.finishName ? window.BitCatalog.finishName(color) : "";
        const name = card.querySelector(".lh-name"), paint = card.querySelector(".lh-paint");
        if (name.textContent !== p.name) name.textContent = p.name;
        const pt = preview ? `Preview: ${preview.name} · ${preview.price.toLocaleString()} credits in the Item Shop`
            : (fin ? fin + " paint" : "Standard paint") + " · drag to turn";
        const buy = card.querySelector(".hv-buy");
        if (buy) buy.hidden = !preview;
        card.classList.toggle("previewing", !!preview);
        const sig = (m.state().paintsOwned || []).length + "|" + p.id;
        if (sig !== pickSig) (pickSig = sig), renderPick();
        if (paint.textContent !== pt) paint.textContent = pt;
        const key = [p.id, color, pattern, p.skin || ""].join("|");
        if (key === lobbyKey && (raf || failed)) return;
        lobbyKey = key;
        const img = host.querySelector(".lh-fallback");
        if (img && window.bitPlaneImage) img.src = window.bitPlaneImage(color, true, p.skin, pattern);
        mount(host, {shape: p.skin || "", color, id: p.id, pattern}).then(ok => host.classList.toggle("lh-3d", ok));
    }

    // The hangar's own picker: change plane, paint or pattern and see it right here.
    let pickTab = "paint", preview = null, pickSig = "";
    const escH = s => String(s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
    const FX = {chrome: "✨", anim: "🌈", both: "✨🌈", galaxy: "🌌"};
    function renderPick() {
        const box = document.querySelector(".hv-items"), m = window.BitMarket;
        if (!box || !m) return;
        const p = m.selected(), st = m.state();
        document.querySelectorAll(".hv-tab").forEach(t => t.classList.toggle("on", t.dataset.tab === pickTab));
        let list;
        if (pickTab === "plane") {
            list = m.planes.filter(x => st.owned.includes(x.id)).map(x => ({id: x.id, name: x.name, on: x.id === p.id,
                art: window.bitPlaneImage ? `<img src="${window.bitPlaneImage(m.colorOf(x) || x.color, true, x.skin, m.patternOf(x) || "")}" alt="">` : ""}));
        } else if (pickTab === "paint") {
            const cur = preview ? null : (st.paint && st.paint[p.id]) || "";
            const sw = x => `<i class="hv-sw ${x.finish ? "fx-" + x.finish : ""}" style="--c: ${x.color || p.color}">${FX[x.finish] || ""}</i>`;
            list = m.paints.map(x => ({id: x.color || "", name: x.name, on: (x.color || "") === cur, art: sw(x)}));
            // Item Shop paints you don't own yet: try them on. Battle Pass and admin paints never show here.
            const shopOnes = (m.shopPaints || []).filter(x => !m.ownsPaint(x.color) && !x.season && !x.admin);
            if (shopOnes.length) {
                list.push({head: "Try on · Item Shop"});
                for (const x of shopOnes) list.push({id: x.color, name: x.name, on: !!preview && preview.color === x.color, art: sw(x),
                    price: x.price, try: true});
            }
        } else {
            const pat = m.patternOf(p) || "";
            list = m.ownedPatterns().map(x => ({id: x.id, name: x.name, on: (x.id || "") === pat,
                art: window.bitPlaneImage ? `<img src="${window.bitPlaneImage(m.colorOf(p) || p.color, true, p.skin, x.id)}" alt="">` : ""}));
        }
        box.innerHTML = list.map(it => it.head ? `<p class="hv-head">${escH(it.head)}</p>`
            : `<button type="button" class="hv-item ${it.on ? "on" : ""} ${it.try ? "hv-try" : ""}" data-id="${escH(it.id)}" ${it.try ? 'data-try="1"' : ""} title="${escH(it.name)}${it.try ? " (preview)" : ""}">${it.art}<span>${escH(it.name)}</span>${it.try ? `<em><i class="coin"></i> ${it.price.toLocaleString()}</em>` : ""}</button>`).join("")
            || `<p class="hv-empty">Nothing here yet. Get more in the Item Shop and the Battle Pass.</p>`;
        const on = box.querySelector(".on");
        if (on && on.scrollIntoView) on.scrollIntoView({block: "nearest", inline: "center"});
    }

    function pickItem(id, tryOn) {
        const m = window.BitMarket;
        if (!m) return;
        preview = null;
        if (tryOn) {
            const x = (m.shopPaints || []).find(q => q.color === id);
            if (x) preview = {color: x.color, name: x.name, price: x.price, plane: m.selected().id};
            renderPick();
            return lobbyTick();
        }
        if (pickTab === "plane") m.selectPlane(id);
        else if (pickTab === "paint") m.setPaint(id || null);
        else m.setPattern(id);
        if (window.BitOnline && window.BitOnline.role === "guest" && window.BitOnline.sendToHost) window.BitOnline.sendToHost({t: "loadout", l: m.loadout()});
        renderPick();
        lobbyTick();
    }

    function initLobby() {
        const view = document.querySelector(".hangar-view");
        const thumb = () => {
            const m = window.BitMarket, btn = document.querySelector(".lobby-hangar");
            if (!m || !btn) return;
            const p = m.selected(), color = m.colorOf(p) || p.color;
            const src = window.bitPlaneImage ? window.bitPlaneImage(color, true, p.skin, m.patternOf(p) || "") : "";
            const img = btn.querySelector(".lh-thumb"), sub = btn.querySelector(".lh-sub");
            if (src && img.getAttribute("src") !== src) img.src = src;
            if (sub.textContent !== p.name) sub.textContent = p.name;
        };
        setInterval(thumb, 1000);
        thumb();
        document.addEventListener("keydown", e => {
            const shopOpen = document.querySelector(".itemshop:not([hidden])");
            if (e.key === "Escape" && view && !view.hidden && !shopOpen) (view.hidden = true), (preview = null);
        });
        document.addEventListener("click", e => {
            if (e.target.closest(".open-hangar") && view) {
                view.hidden = false;
                lobbyKey = "";
                lobbyTick();
                renderPick();
            }
            const tb = e.target.closest(".hv-tab");
            if (tb) (pickTab = tb.dataset.tab), renderPick();
            const it = e.target.closest(".hv-item");
            if (it) pickItem(it.dataset.id, !!it.dataset.try);
            if (view && (e.target.closest(".hv-close") || e.target.closest(".hv-customize"))) {
                view.hidden = true;
                if (preview) (preview = null), renderPick();
            }
            if (e.target.closest(".lh-photo") && window.BitShare) {
                const m = window.BitMarket;
                window.BitShare.savePicture(snapshot(), "bitplanes-" + (m ? m.selected().id : "plane"));
            }
        });
        setInterval(lobbyTick, 600);
        lobbyTick();
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initLobby);
    else initLobby();

    return {mount, canvas, snapshot, state: () => ({key: heldKey, ready: !!R, failed, yaw})};
})();
