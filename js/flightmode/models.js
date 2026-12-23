(function () {
    const D = window.BitFlightMode = window.BitFlightMode || {};
    let T;


    const PAINT_GLSL = `
        varying vec3 vObj;
        uniform float pattern;
        uniform vec3 color2, color3;
        float pHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        float pNoise(vec3 p) {
            vec3 i = floor(p), f = fract(p);
            vec3 u = f * f * (3.0 - 2.0 * f);
            return mix(mix(mix(pHash(i), pHash(i + vec3(1, 0, 0)), u.x), mix(pHash(i + vec3(0, 1, 0)), pHash(i + vec3(1, 1, 0)), u.x), u.y),
                       mix(mix(pHash(i + vec3(0, 0, 1)), pHash(i + vec3(1, 0, 1)), u.x), mix(pHash(i + vec3(0, 1, 1)), pHash(i + vec3(1, 1, 1)), u.x), u.y), u.z);
        }
        float pMotif(float id, vec3 p) {
            vec2 q = vec2(p.z, p.x + p.y * 0.5) * 1.6;
            if (id < 4.5) {
                vec2 c = floor(q), f = fract(q);
                float h = pHash(vec3(c, 3.0));
                float a = 1.0 - smoothstep(0.03, 0.07, abs((h < 0.5 ? f.y : f.x) - 0.5));
                float dot = 1.0 - smoothstep(0.08, 0.13, length(f - 0.5));
                return max(a * step(0.25, h), dot * step(0.6, h));
            } else if (id < 5.5) {
                vec2 r = vec2(1.0, 1.732), hq = q * 0.9;
                vec2 a = mod(hq, r) - r * 0.5, b = mod(hq - r * 0.5, r) - r * 0.5;
                vec2 g = dot(a, a) < dot(b, b) ? a : b;
                vec2 ag = abs(g);
                float d = 0.5 - max(dot(ag, normalize(vec2(1.0, 1.732))), ag.x);
                return 1.0 - smoothstep(0.02, 0.06, d);
            } else if (id < 6.5) {
                vec2 s = q * vec2(1.0, 1.4);
                s.x += mod(floor(s.y), 2.0) * 0.5;
                vec2 f = fract(s) - vec2(0.5, 0.0);
                return 1.0 - smoothstep(0.03, 0.08, abs(length(f) - 0.5));
            } else if (id < 7.5) {
                float w = sin(q.y * 5.0 + sin(q.x * 1.3) * 2.2 + pNoise(p * 0.7) * 3.0);
                return smoothstep(0.75, 0.95, w);
            }
            vec2 c = floor(q * 0.7), f = fract(q * 0.7);
            float d1 = 9.0, d2 = 9.0;
            for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
                vec2 o = vec2(float(i), float(j));
                vec2 pt = o + vec2(pHash(vec3(c + o, 1.0)), pHash(vec3(c + o, 2.0)));
                float d = length(pt - f);
                if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
            }
            return 1.0 - smoothstep(0.02, 0.06, d2 - d1);
        }
        float pLine(float v, float period) {
            float d = abs(fract(v / period + 0.5) - 0.5) * period;
            float w = max(0.018, fwidth(v) * 1.2);
            return (1.0 - smoothstep(0.0, w, d)) * clamp(0.06 / fwidth(v), 0.0, 1.0);
        }`;

    const matCache = new Map();

    function paint(color, opts = {}) {
        const sp = window.BitCatalog && window.BitCatalog.special ? window.BitCatalog.special(typeof color === "string" ? color : "#" + new T.Color(color).getHexString(T.LinearSRGBColorSpace || "")) : null;
        if (sp && sp.finish === "chrome") opts = Object.assign({}, opts, {rough: 0.07, metal: 1});
        if (sp && sp.finish === "anim") opts = Object.assign({}, opts, {rough: 0.3, metal: 0.4, anim: sp});
        if (sp && sp.finish === "both") opts = Object.assign({}, opts, {rough: 0.12, metal: 0.85, anim: sp});
        if (sp && sp.motif) opts = Object.assign({}, opts, {pattern: "motif-" + sp.motif, motifColor: sp.motifColor});
        if (sp && sp.finish === "galaxy") return galaxy(color);
        const key = [color, opts.pattern || "", opts.rough || 0, opts.metal || 0, D.pbr ? 1 : 0].join("|");
        if (matCache.has(key)) return matCache.get(key);
        let m;
        const pid = {camo: 1, tiger: 2, checkers: 3, "motif-circuit": 4, "motif-hex": 5, "motif-scales": 6, "motif-damascus": 7, "motif-shards": 8,
            digital: 9, zebra: 10, dots: 11, racing: 12, splinter: 13, lightning: 14, hexgrid: 15}[opts.pattern] || 0;
        if (!D.pbr && opts.metal >= 0.85) {
            // Low and medium quality: no reflections, so chrome gets a bright mirror-like highlight instead.
            m = new T.MeshPhongMaterial({color, specular: 0xffffff, shininess: 140, emissive: new T.Color(color).multiplyScalar(0.18)});
        } else if (!D.pbr) {
            m = new T.MeshLambertMaterial({color, flatShading: false});
        } else {
            m = new T.MeshStandardMaterial({color, roughness: opts.rough || 0.55, metalness: opts.metal || 0.25});
        }
        if (D.pbr || pid >= 4) {
            const base = new T.Color(color);
            const NEW_C2 = {9: base.clone().multiplyScalar(0.45), 10: new T.Color(0x111111), 11: new T.Color(0xf4f4f4), 12: new T.Color(0xf4f4f4),
                13: base.clone().multiplyScalar(0.5), 14: new T.Color(0xffd23f), 15: new T.Color(0x2bffe5)};
            const c2 = NEW_C2[pid] ? NEW_C2[pid] : pid >= 4 ? new T.Color(opts.motifColor || 0xffffff) : pid === 2 ? new T.Color(0x151515) : pid === 3 ? new T.Color(0xf2f2f2) : base.clone().multiplyScalar(0.62).lerp(new T.Color(0x3d4a2a), 0.35);
            const c3 = base.clone().multiplyScalar(0.82).lerp(new T.Color(0x6b5a3a), 0.25);
            m.onBeforeCompile = sh => {
                sh.uniforms.pattern = {value: pid};
                sh.uniforms.color2 = {value: c2};
                sh.uniforms.color3 = {value: c3};
                sh.vertexShader = sh.vertexShader
                    .replace("#include <common>", "#include <common>\nvarying vec3 vObj;")
                    .replace("#include <begin_vertex>", "#include <begin_vertex>\nvObj = position;");
                sh.fragmentShader = sh.fragmentShader
                    .replace("#include <common>", "#include <common>\n" + PAINT_GLSL)
                    .replace("#include <color_fragment>", `#include <color_fragment>
                        if (pattern > 0.5 && pattern < 1.5) {
                            float n = pNoise(vObj * 0.35) * 0.65 + pNoise(vObj * 0.9) * 0.35;
                            if (n > 0.58) diffuseColor.rgb = color2; else if (n < 0.4) diffuseColor.rgb = color3;
                        } else if (pattern > 1.5 && pattern < 2.5) {
                            float s = sin(vObj.z * 2.2 + pNoise(vObj * 0.8) * 3.0 + vObj.x * 0.6);
                            if (s > 0.72) diffuseColor.rgb = color2;
                        } else if (pattern > 2.5 && pattern < 3.5) {
                            if (mod(floor(vObj.x * 0.8) + floor(vObj.z * 0.8) + floor(vObj.y * 0.8), 2.0) > 0.5) diffuseColor.rgb = color2;
                        } else if (pattern > 8.5 && pattern < 9.5) {
                            float h = pHash(floor(vObj * 1.3));
                            if (h > 0.68) diffuseColor.rgb = color2; else if (h < 0.3) diffuseColor.rgb = color3;
                        } else if (pattern > 9.5 && pattern < 10.5) {
                            if (sin(vObj.z * 1.7 + sin(vObj.x * 0.9 + vObj.y * 0.7) * 1.6) > 0.45) diffuseColor.rgb = color2;
                        } else if (pattern > 10.5 && pattern < 11.5) {
                            if (length(fract(vObj * 0.9) - 0.5) < 0.24) diffuseColor.rgb = color2;
                        } else if (pattern > 11.5 && pattern < 12.5) {
                            float ax = abs(vObj.x);
                            if (vObj.y > -0.1 && (abs(ax - 0.22) < 0.1 || abs(ax - 0.5) < 0.1)) diffuseColor.rgb = color2;
                        } else if (pattern > 12.5 && pattern < 13.5) {
                            float a = fract(dot(vObj, vec3(0.55, 0.3, 0.8)) * 0.45 + pHash(floor(vObj * 0.45)));
                            if (a < 0.32) diffuseColor.rgb = color2; else if (a > 0.82) diffuseColor.rgb = color3;
                        } else if (pattern > 13.5 && pattern < 14.5) {
                            float zz = abs(fract(vObj.z * 0.5) - 0.5) * 2.0;
                            float d = abs(fract((vObj.x + vObj.y) * 0.22 + zz * 0.35) - 0.5);
                            if (d < 0.05) diffuseColor.rgb = color2 * 1.6;
                        } else if (pattern > 14.5 && pattern < 15.5) {
                            vec2 hp = vec2(vObj.z, vObj.x + vObj.y * 0.6) * 1.1, hr = vec2(1.0, 1.732), hh = hr * 0.5;
                            vec2 ha = mod(hp, hr) - hh, hb = mod(hp - hh, hr) - hh;
                            vec2 hg = dot(ha, ha) < dot(hb, hb) ? ha : hb;
                            float hd = max(dot(abs(hg), vec2(0.5, 0.866)), abs(hg.x));
                            if (hd > 0.44) diffuseColor.rgb = color2 * 1.3;
                        }
                        float motif = pattern > 3.5 && pattern < 8.5 ? pMotif(pattern, vObj) : 0.0;
                        diffuseColor.rgb = mix(diffuseColor.rgb, color2, motif * 0.9);
                        float pl = max(pLine(vObj.z, 1.45), pLine(vObj.x + vObj.y * 0.4, 1.9) * 0.8);
                        diffuseColor.rgb *= 1.0 - pl * 0.1;
                        diffuseColor.rgb *= 0.965 + 0.06 * pNoise(vObj * 1.3);`)
                    .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
                        roughnessFactor = clamp(roughnessFactor + (pNoise(vObj * 3.1) - 0.5) * 0.22, 0.05, 1.0);`)
                    .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
                        totalEmissiveRadiance += color2 * motif * 0.55;`);
            };
            m.customProgramCacheKey = () => "paint" + m.type;
        }
        if (opts.anim) {
            if (m.emissive) m.emissive = new T.Color(0x000000);
            D.animPaints.push({m, cols: opts.anim.colors.map(c => new T.Color(c)), speed: opts.anim.speed || 1});
        }
        matCache.set(key, m);
        return m;
    }

    // Galaxy paint: the plane shows the night sky behind it. Stars are looked up by view direction,
    // so they stay fixed in space and slide across the body as the plane turns or the camera moves.
    function galaxy(color) {
        const key = "galaxy|" + (D.pbr ? 1 : 0);
        if (matCache.has(key)) return matCache.get(key);
        const m = D.pbr ? new T.MeshStandardMaterial({color: 0x07031a, roughness: 0.25, metalness: 0.6}) : new T.MeshPhongMaterial({color: 0x07031a, specular: 0x6a5aa0, shininess: 80});
        m.onBeforeCompile = sh => {
            sh.vertexShader = sh.vertexShader
                .replace("#include <common>", "#include <common>\nvarying vec3 vGWorld;")
                .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;");
            sh.fragmentShader = sh.fragmentShader
                .replace("#include <common>", `#include <common>
                    varying vec3 vGWorld;
                    float gHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
                    float gNoise(vec3 p) {
                        vec3 i = floor(p), f = fract(p); vec3 u = f * f * (3.0 - 2.0 * f);
                        return mix(mix(mix(gHash(i), gHash(i + vec3(1, 0, 0)), u.x), mix(gHash(i + vec3(0, 1, 0)), gHash(i + vec3(1, 1, 0)), u.x), u.y),
                                   mix(mix(gHash(i + vec3(0, 0, 1)), gHash(i + vec3(1, 0, 1)), u.x), mix(gHash(i + vec3(0, 1, 1)), gHash(i + vec3(1, 1, 1)), u.x), u.y), u.z);
                    }
                    float gStars(vec3 d, float scale, float thresh) {
                        vec3 p = d * scale, c = floor(p), f = fract(p) - 0.5;
                        float h = gHash(c);
                        vec3 off = vec3(gHash(c + 1.7), gHash(c + 3.1), gHash(c + 5.3)) - 0.5;
                        float r = length(f - off * 0.6);
                        return step(thresh, h) * (1.0 - smoothstep(0.05, 0.26, r)) * (0.7 + 0.6 * gHash(c + 9.0));
                    }`)
                .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
                    vec3 gd = normalize(vGWorld - cameraPosition);
                    float neb1 = gNoise(gd * 3.0) * gNoise(gd * 6.0 + 4.0);
                    float neb2 = gNoise(gd * 2.5 + 11.0);
                    float band = exp(-pow(dot(gd, normalize(vec3(0.3, 0.8, 0.5))) * 3.2, 2.0));
                    vec3 sky = (vec3(0.42, 0.1, 0.55) * smoothstep(0.3, 0.7, neb1) + vec3(0.08, 0.35, 0.7) * smoothstep(0.6, 0.9, neb2) * 0.6) * band * 0.8;
                    float st = gStars(gd, 60.0, 0.93) * 1.5 + gStars(gd, 130.0, 0.82) + gStars(gd, 260.0, 0.72) * 0.7;
                    totalEmissiveRadiance += sky + vec3(st);`);
        };
        m.customProgramCacheKey = () => "galaxy" + m.type;
        m.userData.galaxy = true;
        matCache.set(key, m);
        return m;
    }

    // Animated paints change color every frame (and glow a little in high quality).
    D.animPaints = D.animPaints || [];
    D.tickPaints = t => {
        for (const a of D.animPaints) {
            const n = a.cols.length, x = ((t * a.speed) % n + n) % n, i = Math.floor(x), f = x - i;
            a.m.color.copy(a.cols[i]).lerp(a.cols[(i + 1) % n], f * f * (3 - 2 * f));
            if (a.m.emissive) a.m.emissive.copy(a.m.color).multiplyScalar(0.25);
        }
    };

    // The darker trim color. Special paints (chrome, animated, galaxy) keep their finish on the trim too.
    function darkOf(color, rough, metal) {
        const sp = window.BitCatalog && window.BitCatalog.special && typeof color === "string" ? window.BitCatalog.special(color) : null;
        return sp ? paint(color, {rough, metal}) : plain(new T.Color(color).multiplyScalar(0.55).getHex(), rough, metal);
    }

    function plain(color, rough = 0.5, metal = 0.3) {
        const key = "plain|" + color + "|" + rough + "|" + metal + "|" + (D.pbr ? 1 : 0);
        if (matCache.has(key)) return matCache.get(key);
        const m = D.pbr ? new T.MeshStandardMaterial({color, roughness: rough, metalness: metal}) : new T.MeshLambertMaterial({color});
        matCache.set(key, m);
        return m;
    }

    // gold: the gold-tinted canopy of the F-22, F-35 and F-16.
    function glassMat(gold) {
        const key = "glass|" + (D.pbr ? 1 : 0) + (gold ? "|gold" : "");
        if (matCache.has(key)) return matCache.get(key);
        const m = D.pbr
            ? new T.MeshPhysicalMaterial({color: gold ? 0x6a5420 : 0x26394a, roughness: 0.16, metalness: 0.15, transparent: true, opacity: 0.42, clearcoat: 1, clearcoatRoughness: 0.2,
                envMapIntensity: 3.2, depthWrite: false, side: T.DoubleSide})
            : new T.MeshPhongMaterial({color: gold ? 0xc8a85a : 0x6fa8c8, shininess: 120, specular: 0xffffff, transparent: true, opacity: 0.45, depthWrite: false});
        matCache.set(key, m);
        return m;
    }

    const FLAME_VERT = `
        varying vec2 vUv;
        varying float vEdge;
        void main() {
            vUv = uv;
            vec3 n = normalize(normalMatrix * normal);
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vEdge = abs(dot(n, normalize(-mv.xyz)));
            gl_Position = projectionMatrix * mv;
        }`;
    const FLAME_FRAG = `
        uniform float time, power, seed, gain;
        varying vec2 vUv;
        varying float vEdge;
        void main() {
            float v = vUv.y;
            float flick = 0.85 + 0.15 * sin(time * 47.0 + seed * 9.0) * sin(time * 31.0 + v * 12.0);
            float diamonds = pow(0.5 + 0.5 * cos(v * 6.2831 * 4.0 - 0.6), 6.0) * smoothstep(0.75, 0.05, v) * power;
            float core = pow(vEdge, 1.6) * smoothstep(1.0, 0.0, v);
            vec3 hot = vec3(0.75, 0.85, 1.0), mid = vec3(1.0, 0.62, 0.22), cool = vec3(0.9, 0.25, 0.05);
            vec3 c = mix(hot, mid, smoothstep(0.0, 0.35, v));
            c = mix(c, cool, smoothstep(0.35, 0.9, v));
            float a = (core * (0.35 + 0.65 * power) + diamonds * 0.9) * flick * smoothstep(0.0, 0.06, v + 0.02);
            gl_FragColor = vec4((c * a * (0.55 + 0.75 * power) + vec3(1.0, 0.9, 0.75) * diamonds * 0.7) * gain, a);
        }`;

    function flameMat() {
        return new T.ShaderMaterial({uniforms: {time: {value: 0}, power: {value: 0}, seed: {value: Math.random()}, gain: {value: D.pbr ? 1.4 : 0.8}},
            vertexShader: FLAME_VERT, fragmentShader: FLAME_FRAG, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide});
    }

    let discTex = null;
    function propDiscTexture() {
        if (discTex) return discTex;
        const c = document.createElement("canvas");
        c.width = c.height = 256;
        const x = c.getContext("2d");
        const g = x.createRadialGradient(128, 128, 12, 128, 128, 128);
        g.addColorStop(0, "rgba(30,30,30,0.0)");
        g.addColorStop(0.18, "rgba(30,30,30,0.55)");
        g.addColorStop(0.85, "rgba(30,30,30,0.32)");
        g.addColorStop(0.93, "rgba(240,190,50,0.55)");
        g.addColorStop(1, "rgba(240,190,50,0.0)");
        x.fillStyle = g;
        x.fillRect(0, 0, 256, 256);
        x.globalCompositeOperation = "destination-out";
        for (let i = 0; i < 90; i++) {
            const a = Math.random() * Math.PI * 2;
            x.strokeStyle = `rgba(0,0,0,${0.05 + Math.random() * 0.1})`;
            x.lineWidth = 1 + Math.random() * 2;
            x.beginPath();
            x.arc(128, 128, 30 + Math.random() * 95, a, a + 0.4 + Math.random());
            x.stroke();
        }
        discTex = new T.CanvasTexture(c);
        discTex.encoding = T.sRGBEncoding;
        return discTex;
    }

    function glowMat(hex, k = 1) {
        return new T.MeshBasicMaterial({color: new T.Color(hex).multiplyScalar(1 + ((D.glow || 1) - 1) * k), transparent: true, depthWrite: false});
    }


    function loft(stations, radial = 24, capEnd = true) {
        const pos = [], idx = [];
        for (const s of stations) {
            const n = s.n || 2, e = 2 / n;
            for (let i = 0; i < radial; i++) {
                const a = (i / radial) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
                const x = s.w * Math.sign(c) * Math.pow(Math.abs(c), e) + (s.x || 0);
                const y = (sn >= 0 ? s.h * (s.top === undefined ? 1 : s.top) : s.h * (s.bot === undefined ? 1 : s.bot)) * Math.sign(sn) * Math.pow(Math.abs(sn), e) + (s.y || 0);
                pos.push(x, y, s.z);
            }
        }
        for (let k = 0; k < stations.length - 1; k++) for (let i = 0; i < radial; i++) {
            const a = k * radial + i, b = k * radial + (i + 1) % radial, c = (k + 1) * radial + i, d = (k + 1) * radial + (i + 1) % radial;
            idx.push(a, b, c, b, d, c); // outward-facing sides (the caps already face out)
        }
        const cap = (k, flip) => {
            const s = stations[k], center = pos.length / 3;
            pos.push(s.x || 0, s.y || 0, s.z);
            for (let i = 0; i < radial; i++) {
                const a = k * radial + i, b = k * radial + (i + 1) % radial;
                if (flip) idx.push(center, b, a);
                else idx.push(center, a, b);
            }
        };
        if (stations[0].w > 0.01) cap(0, true);
        if (capEnd && stations[stations.length - 1].w > 0.01) cap(stations.length - 1, false);
        const g = new T.BufferGeometry();
        g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
        g.setIndex(idx);
        g.computeVertexNormals();
        return g;
    }

    function naca(xi) {
        return 10 * (0.2969 * Math.sqrt(xi) - 0.126 * xi - 0.3516 * xi * xi + 0.2843 * xi ** 3 - 0.1036 * xi ** 4);
    }

    function camberLine(xi, m, p = 0.4) {
        if (!m) return 0;
        return xi < p ? m / (p * p) * (2 * p * xi - xi * xi) : m / ((1 - p) ** 2) * (1 - 2 * p + 2 * p * xi - xi * xi);
    }

    function airfoil(pts, thick, opts = {}) {
        const xs = pts.map(q => q[0]), minX = Math.min(...xs), maxX = Math.max(...xs);
        const root = opts.root || 0, span = opts.span || Math.max(...pts.map(q => Math.abs(q[0] - root))) || 1;
        const tip = opts.tip === undefined ? 0.35 : opts.tip, dih = opts.dihedral || 0;
        const camber = opts.camber === undefined ? (tip === 1 ? 0 : 0.022) : opts.camber;
        const M = opts.chordSegs || 14;
        const chordAt = X => {
            let lo = Infinity, hi = -Infinity;
            for (let i = 0; i < pts.length; i++) {
                const [x1, z1] = pts[i], [x2, z2] = pts[(i + 1) % pts.length];
                if (Math.abs(x1 - x2) < 1e-6) {
                    if (Math.abs(x1 - X) < 1e-6) [lo, hi] = [Math.min(lo, z1, z2), Math.max(hi, z1, z2)];
                    continue;
                }
                if ((X - x1) * (X - x2) > 1e-9) continue;
                const z = z1 + (X - x1) / (x2 - x1) * (z2 - z1);
                [lo, hi] = [Math.min(lo, z), Math.max(hi, z)];
            }
            return lo <= hi ? [lo, hi] : [0, 0];
        };
        const stations = [...new Set(xs.map(x => Math.round(x * 1e4) / 1e4))].sort((p, q) => p - q);
        const step = (maxX - minX) / (opts.spanSegs || 18);
        for (let i = stations.length - 2; i >= 0; i--) {
            const gap = stations[i + 1] - stations[i], n = Math.ceil(gap / step);
            for (let k = n - 1; k >= 1; k--) stations.splice(i + 1, 0, stations[i] + gap * k / n);
        }
        const xi = [];
        for (let j = 0; j <= M; j++) xi.push((1 - Math.cos(Math.PI * j / M)) / 2);
        const R = 2 * M + 1, pos = [], idx = [];
        const rings = stations.map(X => {
            const [lo, hi] = chordAt(X), c = hi - lo;
            const d = Math.min(1, Math.abs(X - root) / span);
            let half = 0.5 * thick * (1 - (1 - tip) * d);
            if (c > 0) half = Math.min(half, (opts.maxRatio || 0.075) * c);
            const lift = Math.abs(X - root) * dih + (opts.gull ? -Math.sin(Math.min(1, d * 2.2) * Math.PI) * opts.gull : 0);
            const ring = [];
            const point = (j, side) => {
                const t = xi[j], yc = camberLine(t, camber) * c, yt = naca(t) * half;
                const p = [X, lift + yc + side * yt, lo + t * c];
                if (opts.twist) {
                    const a = opts.twist(X), cz = lo + 0.3 * c, dz = p[2] - cz, dy = p[1] - lift;
                    p[1] = lift + dy * Math.cos(a) - dz * Math.sin(a);
                    p[2] = cz + dy * Math.sin(a) + dz * Math.cos(a);
                }
                return p;
            };
            for (let j = M; j >= 0; j--) ring.push(point(j, 1));
            for (let j = 1; j <= M; j++) ring.push(point(j, -1));
            const base = pos.length / 3;
            for (const p of ring) pos.push(...p);
            return {base, c, ring};
        });
        for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < R; k++) {
            const a = rings[i].base + k, b = rings[i].base + (k + 1) % R, c = rings[i + 1].base + k, d = rings[i + 1].base + (k + 1) % R;
            idx.push(a, c, b, b, c, d);
        }
        const cap = (r, outward) => {
            if (r.c < 1e-3) return;
            const base = pos.length / 3;
            let cx = 0, cy = 0, cz = 0;
            for (const p of r.ring) [cx, cy, cz] = [cx + p[0] / R, cy + p[1] / R, cz + p[2] / R];
            pos.push(cx, cy, cz);
            for (const p of r.ring) pos.push(...p);
            for (let k = 0; k < R; k++) {
                const p = base + 1 + k, q = base + 1 + (k + 1) % R;
                if (outward < 0) idx.push(base, p, q);
                else idx.push(base, q, p);
            }
        };
        cap(rings[0], -1);
        cap(rings[rings.length - 1], 1);
        const g = new T.BufferGeometry();
        g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
        g.setIndex(idx);
        g.computeVertexNormals();
        return g;
    }

    function wing(pts, thick, opts = {}) {
        return airfoil(pts, thick, opts);
    }

    function both(right) {
        return right.map(([x, z]) => [-x, z]).reverse().concat(right);
    }

    function fin(pts, thick) {
        const ys = pts.map(p => p[1]), root = Math.min(...ys), span = Math.max(...ys) - root || 1;
        const g = airfoil(pts.map(([z, y]) => [y, z]), thick, {root, span, tip: 0.6, camber: 0, spanSegs: 8, maxRatio: 0.06});
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
            const x = p.getX(i), y = p.getY(i);
            p.setXY(i, y, x);
        }
        g.index.array.reverse();
        g.computeVertexNormals();
        return g;
    }

    function mesh(geo, mat, x = 0, y = 0, z = 0) {
        const m = new T.Mesh(geo, mat);
        m.position.set(x, y, z);
        return m;
    }

    function cyl(r1, r2, len, mat, segs = 14) {
        const g = new T.CylinderGeometry(r1, r2, len, segs);
        g.rotateX(Math.PI / 2);
        return new T.Mesh(g, mat);
    }

    function hinge(part, px, py, pz, ox = 0, oy = 0, oz = 0) {
        const p = new T.Group();
        p.position.set(px, py, pz);
        part.position.set(ox - px, oy - py, oz - pz);
        p.add(part);
        return p;
    }


    function numberDecal(text, w, h) {
        const c = document.createElement("canvas");
        c.width = 128;
        c.height = 64;
        const x = c.getContext("2d");
        x.font = "bold 52px Arial, sans-serif";
        x.textAlign = "center";
        x.textBaseline = "middle";
        x.fillStyle = "rgba(240,240,240,0.92)";
        x.fillText(text, 64, 34);
        const t = new T.CanvasTexture(c);
        t.encoding = T.sRGBEncoding;
        return new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, side: T.DoubleSide}));
    }

    function roundel(r, team, color) {
        const g = new T.Group();
        const ring = team === "red" ? 0xc8102e : team === "blue" ? 0x1f4fd1 : color;
        const outer = new T.Mesh(new T.CircleGeometry(r, 20), new T.MeshBasicMaterial({color: ring, polygonOffset: true, polygonOffsetFactor: -2}));
        const inner = new T.Mesh(new T.CircleGeometry(r * 0.55, 20), new T.MeshBasicMaterial({color: 0xf4f4f4, polygonOffset: true, polygonOffsetFactor: -3}));
        inner.position.z = 0.01;
        const dot = new T.Mesh(new T.CircleGeometry(r * 0.25, 16), new T.MeshBasicMaterial({color: ring, polygonOffset: true, polygonOffsetFactor: -4}));
        dot.position.z = 0.02;
        g.add(outer, inner, dot);
        return g;
    }

    function superShape(hw, hh, n, segs = 40) {
        const sh = new T.Shape();
        for (let i = 0; i <= segs; i++) {
            const a = i / segs * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
            const x = hw * Math.sign(c) * Math.abs(c) ** (2 / n), y = hh * Math.sign(sn) * Math.abs(sn) ** (2 / n);
            i ? sh.lineTo(x, y) : sh.moveTo(x, y);
        }
        return sh;
    }

    function intakeMouth(wd, ht, n, lipMat) {
        const g = new T.Group(), lip = Math.min(wd, ht) * 0.09;
        const outer = superShape(wd / 2, ht / 2, n), inner = superShape(wd / 2 - lip, ht / 2 - lip, n);
        outer.holes.push(new T.Path(inner.getPoints().reverse()));
        const ring = new T.ExtrudeGeometry(outer, {depth: 0.08, bevelEnabled: true, bevelThickness: lip * 0.6, bevelSize: lip * 0.45, bevelSegments: 3, curveSegments: 24});
        g.add(new T.Mesh(ring, lipMat));
        const duct = [];
        for (let k = 0; k <= 4; k++) duct.push({z: 0.05 + k * 0.25, w: wd / 2 - lip * (1 + k * 0.4), h: ht / 2 - lip * (1 + k * 0.4), n});
        const tube = loft(duct, 32, false);
        g.add(new T.Mesh(tube, new T.MeshStandardMaterial({color: 0x101214, roughness: 0.9, metalness: 0.2, side: T.BackSide})));
        const face = new T.Mesh(new T.CircleGeometry(Math.min(wd, ht) * 0.32, 24), new T.MeshStandardMaterial({color: 0x2a2d31, roughness: 0.5, metalness: 0.8}));
        face.rotation.y = Math.PI;
        face.position.z = 1.0;
        g.add(face);
        const hub = new T.Mesh(new T.ConeGeometry(Math.min(wd, ht) * 0.1, 0.25, 12), new T.MeshStandardMaterial({color: 0x3a3d42, roughness: 0.4, metalness: 0.8}));
        hub.rotation.x = Math.PI / 2;
        hub.position.z = 0.88;
        g.add(hub);
        return g;
    }

    function missile(len = 3.6) {
        const g = new T.Group();
        const white = plain(0xe8e8e8, 0.45, 0.2), dark = plain(0x333333, 0.5, 0.4);
        const body = cyl(0.13, 0.13, len, white, 10);
        g.add(body);
        const nose = new T.Mesh(new T.ConeGeometry(0.13, 0.5, 10), dark);
        nose.rotation.x = -Math.PI / 2;
        nose.position.z = -len / 2 - 0.25;
        g.add(nose);
        for (let i = 0; i < 4; i++) {
            const f = mesh(new T.BoxGeometry(0.02, 0.5, 0.45), white, 0, 0, len / 2 - 0.3);
            f.rotation.z = i * Math.PI / 2 + Math.PI / 4;
            f.geometry = f.geometry.clone().translate(0, 0.22, 0);
            g.add(f);
            const c = mesh(new T.BoxGeometry(0.02, 0.32, 0.22), white, 0, 0, -len / 2 + 0.55);
            c.rotation.z = i * Math.PI / 2 + Math.PI / 4;
            c.geometry = c.geometry.clone().translate(0, 0.17, 0);
            g.add(c);
        }
        return g;
    }

    function nozzle(r, len, out) {
        const g = new T.Group();
        const metal = plain(0x3a3632, 0.35, 0.85), inner = plain(0x141414, 0.8, 0.2);
        const prof = [new T.Vector2(r * 1.05, 0), new T.Vector2(r * 1.0, len * 0.6), new T.Vector2(r * 0.88, len)];
        const lg = new T.LatheGeometry(prof, 16);
        lg.rotateX(Math.PI / 2);
        const shell = new T.Mesh(lg, metal);
        shell.material = shell.material.clone();
        shell.material.side = T.DoubleSide;
        g.add(shell);
        const back = new T.Mesh(new T.CircleGeometry(r * 0.86, 18), inner);
        back.position.z = len * 0.25;
        back.rotation.y = Math.PI;
        g.add(back);
        const hot = new T.Mesh(new T.RingGeometry(r * 0.25, r * 0.8, 20), glowMat(0xff7a2a, 0.6));
        hot.position.z = len * 0.3;
        hot.rotation.y = Math.PI;
        g.add(hot);
        out.glows.push(hot);
        for (let k = 0; k < 14; k++) {
            const a = k / 14 * Math.PI * 2;
            const petal = mesh(new T.BoxGeometry(r * 0.32, 0.035, len * 0.45), metal, Math.cos(a) * r * 0.93, Math.sin(a) * r * 0.93, len * 0.78);
            petal.rotation.z = a + Math.PI / 2;
            petal.rotation.x = 0.05;
            g.add(petal);
        }
        const ring = new T.Mesh(new T.TorusGeometry(r * 1.03, 0.04, 6, 24), plain(0x2a2826, 0.4, 0.9));
        ring.position.z = len * 0.55;
        g.add(ring);
        const fg = new T.CylinderGeometry(r * 0.12, r * 0.78, 3, 20, 1, true);
        const f = new T.Mesh(fg, flameMat());
        f.rotation.x = Math.PI / 2;
        f.position.z = len + 1.5;
        f.userData.z = len;
        f.renderOrder = 4;
        g.add(f);
        out.burners.push(f);
        return g;
    }

    function bladeGeo(r, from, to) {
        const chord = t => 0.12 + 0.2 * Math.sin(Math.min(1, t / 0.75) * Math.PI * 0.62) * (t > 0.85 ? 1 - (t - 0.85) / 0.15 * 0.55 : 1);
        const n = 10, lead = [], trail = [];
        for (let i = 0; i <= n; i++) {
            const t = from + (to - from) * i / n, c = chord(t) * r * 0.55;
            lead.push([t * r, -c * 0.35]);
            trail.push([t * r, c * 0.65]);
        }
        const g = airfoil(lead.concat(trail.reverse()), 0.07 * r, {tip: 0.35, root: 0, span: r, camber: 0.04, spanSegs: 10, chordSegs: 8, maxRatio: 0.12,
            twist: x => -(0.95 - 0.6 * (x / r))});
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
            const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i);
            p.setXYZ(i, Z, X, Y);
        }
        g.computeVertexNormals();
        return g;
    }

    function propeller(blades, r, out, z, x = 0, y = 0) {
        const p = new T.Group();
        const bladeMat = plain(0x1c1c1c, 0.55, 0.3), tipMat = plain(0xf2c230, 0.45, 0.2);
        const main = bladeGeo(r, 0.1, 0.9), tipGeo = bladeGeo(r, 0.9, 1);
        for (let i = 0; i < blades; i++) {
            const b = new T.Group();
            b.add(new T.Mesh(main, bladeMat));
            b.add(new T.Mesh(tipGeo, tipMat));
            b.add(mesh(new T.CylinderGeometry(r * 0.045, r * 0.05, r * 0.14, 10), bladeMat, 0, r * 0.07, 0));
            b.rotation.z = (i * Math.PI * 2) / blades;
            p.add(b);
        }
        const disc = new T.Mesh(new T.CircleGeometry(r, 48), new T.MeshBasicMaterial({map: propDiscTexture(), transparent: true, opacity: 0.55, side: T.DoubleSide, depthWrite: false}));
        p.add(disc);
        p.position.set(x, y, z);
        out.props.push(p);
        return p;
    }

    function wheel(r, x, y, z) {
        const g = new T.Group();
        const tire = new T.Mesh(new T.TorusGeometry(r * 0.72, r * 0.3, 10, 24), plain(0x161616, 0.92, 0));
        tire.rotation.y = Math.PI / 2;
        g.add(tire);
        const hub = cyl(r * 0.5, r * 0.5, r * 0.46, plain(0x9aa0a6, 0.35, 0.85), 18);
        hub.rotation.z = Math.PI / 2;
        g.add(hub);
        [-1, 1].forEach(s => {
            const cap = cyl(r * 0.2, r * 0.26, r * 0.08, plain(0x5f646a, 0.3, 0.9), 14);
            cap.rotation.z = Math.PI / 2;
            cap.position.x = s * r * 0.26;
            g.add(cap);
        });
        g.position.set(x, y, z);
        return g;
    }


    const JETS = {
        f22: {gold: true, nose: -10, tail: 8.6, w: 1.5, chine: 3.2, wingR: [[1.2, -3.2], [6.8, 2.6], [6.8, 3.7], [3.6, 3.4], [1.2, 5.2]], tails: 2, cant: 0.45, engines: 2, spread: 0.85, flat: true, intake: "caret", stab: [[1.2, 5.2], [4.5, 7.5], [4.5, 8.5], [1.2, 9.1]], finSide: [[3.4, 0.5], [7.9, 0.5], [8.2, 3.6], [6.9, 3.6]]},
        f35: {gold: true, nose: -9.2, tail: 7.4, w: 1.65, chine: 3.0, wingR: [[1.3, -2.4], [5.4, 2.2], [5.4, 3.3], [1.3, 4.2]], tails: 2, cant: 0.4, engines: 1, flat: false, intake: "caret", stab: [[1.0, 4.6], [3.4, 6.6], [3.4, 7.4], [1.0, 7.4]], finSide: [[3.2, 0.6], [6.9, 0.6], [7.4, 3.2], [5.7, 3.2]]},
        f15: {pitot: 0.01, nose: -10.4, tail: 8.8, w: 1.45, chine: 2.4, wingR: [[1.6, -2.4], [6.6, 3.0], [6.6, 4.4], [1.6, 4.6]], tails: 2, cant: 0.04, engines: 2, spread: 0.9, intake: "box", stab: [[1.4, 5.6], [4.4, 7.8], [4.4, 8.8], [1.4, 8.8]], finSide: [[4.4, 0.8], [8.3, 0.8], [8.8, 4.3], [7.0, 4.3]]},
        su27: {ventral: [1.5, 4.4, 6.2, 0.9, 0.2], stinger: 2.4, nose: -11, tail: 9.4, w: 1.3, chine: 2.2, wingR: [[1.2, -5.5], [2.0, -2.2], [7.4, 3.2], [7.4, 4.3], [2.0, 4.6]], tails: 2, cant: 0.06, engines: 2, spread: 1.55, pods: true, intake: "under", stab: [[2.0, 6.6], [4.6, 8.8], [4.6, 9.6], [2.0, 9.6]], finSide: [[4.8, 0.7], [8.4, 0.7], [9.1, 4.4], [7.3, 4.4]], finX: 1.8},
        mig29: {nose: -9.6, tail: 8.2, w: 1.25, chine: 2.2, wingR: [[1.1, -4.6], [1.9, -1.8], [6.0, 2.6], [6.0, 3.6], [1.9, 3.9]], tails: 2, cant: 0.1, engines: 2, spread: 1.4, pods: true, intake: "under", stab: [[1.8, 5.6], [4.0, 7.6], [4.0, 8.3], [1.8, 8.3]], finSide: [[4.0, 0.6], [7.2, 0.6], [7.8, 3.8], [6.2, 3.8]], finX: 1.6},
        f16: {gold: true, ventral: [0.55, 2.6, 4.0, 0.7, 0.55], pitot: 1.0, nose: -8.6, tail: 7.0, w: 1.15, chine: 2.3, wingR: [[0.9, -3.6], [1.3, -1.2], [5.0, 2.4], [5.0, 3.2], [1.3, 3.4]], tails: 1, cant: 0, engines: 1, intake: "chin", stab: [[0.9, 4.6], [3.0, 6.3], [3.0, 7.0], [0.9, 7.0]], finSide: [[2.6, 0.8], [6.2, 0.8], [6.9, 4.2], [5.4, 4.2]], bubble: true},
        mirage2000: {cones: true, pitot: 1.2, nose: -8.0, tail: 6.5, w: 1.0, chine: 2.2, wingR: [[0.9, -2.8], [4.5, 4.0], [4.5, 4.6], [0.9, 5.0]], tails: 1, cant: 0, engines: 1, intake: "box", stab: null, finSide: [[2.2, 0.7], [6.0, 0.7], [6.5, 3.6], [5.3, 3.6]], bubble: true},
        typhoon: {nose: -9.2, tail: 7.0, w: 1.15, chine: 2.4, wingR: [[1.0, -1.6], [5.4, 4.2], [5.4, 4.8], [1.0, 5.2]], canard: [[0.7, -5.4], [2.3, -4.3], [2.3, -3.9], [0.7, -3.9]], tails: 1, cant: 0, engines: 2, spread: 0.55, intake: "chin", stab: null, finSide: [[2.6, 0.8], [6.4, 0.8], [7.0, 4.0], [5.6, 4.0]]},
        f14: {ventral: [1.1, 5.0, 6.6, 0.8, 0.25], nose: -11, tail: 9, w: 1.5, chine: 2.6, wingR: [[1.8, -1.5], [3.2, 0.2], [9.2, 3.8], [9.2, 4.6], [3.0, 4.4]], tails: 2, cant: 0.06, engines: 2, spread: 1.3, pods: true, intake: "under", stab: [[1.6, 6.0], [4.6, 8.2], [4.6, 9.0], [1.6, 9.0]], finSide: [[4.6, 0.7], [8.4, 0.7], [9.0, 4.2], [7.3, 4.2]], finX: 1.3},
        fa18: {nose: -9.6, tail: 7.8, w: 1.25, chine: 2.4, wingR: [[1.0, -4.2], [1.6, -1.0], [6.0, 2.2], [6.0, 3.2], [1.6, 3.6]], tails: 2, cant: 0.35, engines: 2, spread: 0.75, intake: "box", stab: [[1.2, 5.2], [3.6, 7.0], [3.6, 7.8], [1.2, 7.8]], finSide: [[2.8, 0.7], [5.6, 0.7], [6.3, 3.4], [5.0, 3.4]], finX: 1.05},
        mig21: {ventral: [0, 4.2, 6.0, 0.75, 0], pitot: 1.6, nose: -8.4, tail: 6.8, w: 0.95, chine: 2.0, wingR: [[0.9, -1.0], [4.1, 3.8], [4.1, 4.2], [0.9, 4.3]], tails: 1, cant: 0, engines: 1, intake: "nose", stab: [[0.8, 5.0], [2.4, 6.4], [2.4, 6.8], [0.8, 6.8]], finSide: [[2.4, 0.7], [6.0, 0.7], [6.7, 3.8], [5.5, 3.8]]},
    };

    function buildJet(def, color, opts, out) {
        const g = out.group, body = paint(color, {pattern: opts.pattern, rough: 0.45, metal: 0.35});
        const dark = darkOf(color, 0.5, 0.4), black = plain(0x1b1b1b, 0.6, 0.3);
        const L0 = def.nose, L1 = def.tail, w = def.w, n = def.chine, twinBody = def.engines === 2 && !def.pods;
        // Rounded radome nose (an ogive, not a needle), then a deeper cockpit section.
        const st = [
            {z: L0, w: 0.05, h: 0.05, y: -0.06, n: 2},
            {z: L0 + 0.3, w: 0.25, h: 0.24, y: -0.05, n: 2},
            {z: L0 + 1.0, w: 0.46, h: 0.42, y: -0.02, n: 2.1},
            {z: L0 + 2, w: 0.56, h: 0.52, y: 0.02, n: n * 0.8, top: 1.05, bot: 0.85},
            {z: L0 + 4, w: 0.86, h: 0.78, y: 0.1, n, top: 1.2, bot: 0.82},
            {z: -2.5, w: w, h: 0.78, y: 0.1, n, top: 1.05, bot: 0.85},
            // Twin-engine jets: a wide, flat centre body that the engines sit inside.
            {z: 1.5, w: w * (twinBody ? 1.6 : 1), h: twinBody ? 0.66 : 0.72, y: 0.05, n: n + (twinBody ? 1.2 : 0.4), top: 0.9, bot: 0.9},
            {z: L1 - 2, w: w * (twinBody ? 1.55 : 0.8), h: twinBody ? 0.58 : 0.62, y: 0, n: n + (twinBody ? 1.2 : 0.4)},
            {z: L1 - 0.5, w: w * (twinBody ? 1.35 : 0.66), h: 0.55, y: 0, n: n + (twinBody ? 0.8 : 0)},
        ];
        g.add(mesh(loft(st, 28), body));
        if (def.pods) [-1, 1].forEach(s => {
            g.add(mesh(loft([
                {z: -2.6, w: 0.62, h: 0.62, y: -0.55, n: 3}, {z: -1.5, w: 0.66, h: 0.66, y: -0.6, n: 2.6},
                {z: 4, w: 0.66, h: 0.66, y: -0.5, n: 2.2}, {z: L1 - 0.3, w: 0.58, h: 0.58, y: -0.4, n: 2},
            ], 20), body, s * def.spread, 0, 0));
            const intake = intakeMouth(1.3, 1.3, 3, body);
            intake.position.set(s * def.spread, -0.55, -2.68);
            g.add(intake);
        });
        if (def.intake === "caret" || def.intake === "box") [-1, 1].forEach(s => {
            // Intake trunks run all the way back and blend into the body, like a real twin-engine jet.
            const ox = w + 0.25, back = def.engines === 2 ? (def.spread || 0.8) + 0.55 : w * 0.6;
            // Single-engine jets: the intake ducts curve in and merge into the body by mid-length.
            const trunk = def.engines === 2 ? [
                {z: -4.6, w: 0.42, h: 0.5, n: 4, x: 0}, {z: -3.4, w: 0.56, h: 0.62, n: 4, x: 0}, {z: -0.5, w: 0.62, h: 0.62, n: 3.4, x: -0.05},
                {z: 3, w: 0.62, h: 0.58, n: 3.2, x: -0.12}, {z: L1 - 1.6, w: 0.55, h: 0.5, n: 3, x: back - ox}, {z: L1 - 0.5, w: 0.48, h: 0.44, n: 3, x: back - ox},
            ] : [
                {z: -4.6, w: 0.42, h: 0.5, n: 4, x: 0}, {z: -3.4, w: 0.54, h: 0.6, n: 4, x: -0.04}, {z: -1.2, w: 0.5, h: 0.56, n: 3.4, x: -0.3},
                {z: 0.8, w: 0.36, h: 0.44, n: 3, x: -0.62}, {z: 2.2, w: 0.14, h: 0.2, n: 2.6, x: -0.85},
            ];
            const caret = mesh(loft(trunk, 20), body, s * ox, -0.05, 0);
            if (def.intake === "caret") caret.rotation.z = s * -0.18;
            g.add(caret);
            const mouth = intakeMouth(0.86, 1.02, 4, body);
            mouth.position.set(s * (w + 0.25), -0.05, -4.66);
            if (def.intake === "caret") mouth.rotation.z = s * -0.18;
            g.add(mouth);
        });
        if (def.intake === "chin") {
            g.add(mesh(loft([{z: -4.2, w: 0.62, h: 0.42, n: 3.5}, {z: -2.8, w: 0.66, h: 0.48, n: 3.5}, {z: 1.0, w: 0.6, h: 0.4, n: 3}], 16), body, 0, -0.85, 0));
            const mouth = intakeMouth(1.28, 0.88, 3.5, body);
            mouth.position.set(0, -0.85, -4.26);
            mouth.rotation.x = 0.12;
            g.add(mouth);
        }
        if (def.intake === "nose") {
            const ring = new T.Mesh(new T.TorusGeometry(0.5, 0.08, 8, 20), dark);
            ring.position.z = L0 + 0.15;
            g.add(ring);
            const cone = new T.Mesh(new T.ConeGeometry(0.3, 0.8, 14), dark);
            cone.rotation.x = -Math.PI / 2;
            cone.position.set(0, -0.04, L0 + 0.05);
            g.add(cone);
            g.children[0].geometry = loft([{z: L0, w: 0.55, h: 0.55, n: 2}].concat(st.slice(4)), 28);
        }
        if (def.intake === "under") {
        }
        const wingGeo = wing(both(def.wingR), 0.32, {tip: 0.35, dihedral: -0.03});
        g.add(mesh(wingGeo, body, 0, -0.05, 0));
        if (def.flat) {
            // Stealth chine: the sharp edge that runs from the nose back into the wing.
            const ch = [[0.3, L0 + 2.2], [w + 0.66, -4.7], [w + 0.66, -1.2], [0.3, -1.2]];
            g.add(mesh(wing(both(ch), 0.1, {tip: 1, camber: 0}), body, 0, -0.02, 0));
        }
        const wr = def.wingR, tip = wr[wr.length - 3] || wr[1], tipBack = wr[wr.length - 2];
        [-1, 1].forEach(s => {
            const span = Math.abs(tipBack[0]);
            const a = [[span * 0.55, tipBack[1] - 0.2], [span * 0.95, tipBack[1] - 0.15], [span * 0.95, tipBack[1] + 0.55], [span * 0.55, tipBack[1] + 0.6]].map(([x, z]) => [x * s, z]);
            const ail = mesh(wing(s > 0 ? a : a.slice().reverse(), 0.14, {tip: 1}), body);
            const h = hinge(ail, 0, -0.06, tipBack[1] - 0.1, 0, -0.06, 0);
            g.add(h);
            out.ailerons.push({pivot: h, side: s});
            void tip;
        });
        for (const key of ["stab", "canard"]) {
            const pl = def[key];
            if (!pl) continue;
            [-1, 1].forEach(s => {
                const pts = pl.map(([x, z]) => [x * s, z]);
                const geo = wing(s > 0 ? pts : pts.slice().reverse(), key === "canard" ? 0.12 : 0.18, {tip: 0.4, root: pl[0][0] * s, span: Math.abs(pl[1][0] - pl[0][0])});
                const st = mesh(geo, body);
                const pz = (pl[0][1] + pl[3][1]) / 2;
                const h = hinge(st, 0, key === "canard" ? 0.12 : 0, pz);
                g.add(h);
                out.elevators.push(h);
            });
        }
        const fins = def.tails === 2 ? [-1, 1] : [0];
        fins.forEach(s => {
            const f = new T.Group();
            f.add(mesh(fin(def.finSide, 0.22), body));
            const fz = def.finSide[1][0];
            const rudGeo = fin([[fz - 0.9, 0.7], [fz, 0.7], [fz + 0.25, 2.6], [fz - 0.6, 2.6]], 0.12);
            const rud = hinge(mesh(rudGeo, body), 0, 0, fz - 0.9);
            f.add(rud);
            out.rudders.push(rud);
            if (opts.number) [-1, 1].forEach(side => {
                const d = numberDecal(opts.number, 1.3, 0.65);
                d.position.set(side * 0.2, 2.2, def.finSide[2][0] - 1.9);
                d.rotation.y = side * Math.PI / 2;
                f.add(d);
            });
            f.position.set(s * (def.finX || (def.engines === 2 && !def.pods ? w + 0.2 : w * 0.7)), 0.55, 0);
            f.rotation.z = -s * def.cant;
            g.add(f);
        });
        // Ventral fins under the tail (F-16, Su-27, F-14, MiG-21), canted outward.
        if (def.ventral) {
            const [vx, z0, z1, vh, cant] = def.ventral;
            (vx ? [-1, 1] : [0]).forEach(s => {
                const v = mesh(fin([[z0, 0], [z1, 0], [z1, -vh * 0.85], [z0 + (z1 - z0) * 0.45, -vh]].map(([z, y]) => [z, -y]), 0.1), body);
                v.rotation.z = Math.PI + s * cant;
                v.position.set(s * vx, def.pods ? -0.95 : -0.5, 0);
                g.add(v);
            });
        }
        // Su-27: the long tail stinger between the engines.
        if (def.stinger) g.add(mesh(loft([{z: L1 - 1.5, w: 0.42, h: 0.34, n: 2.4}, {z: L1 + def.stinger * 0.6, w: 0.32, h: 0.26, n: 2.4}, {z: L1 + def.stinger, w: 0.12, h: 0.1, n: 2}], 16), body, 0, 0.02, 0));
        // Mirage 2000: half-cone shock bodies in the intakes.
        if (def.cones) [-1, 1].forEach(s => {
            const c = new T.Mesh(new T.ConeGeometry(0.3, 0.9, 14, 1, false, 0, Math.PI), dark);
            c.rotation.set(-Math.PI / 2, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2);
            c.position.set(s * (w + 0.02), -0.05, -4.9);
            g.add(c);
        });
        const cz = L0 + 4.3;
        // Canopy: a raised bubble over a dark cockpit, so it reads as glass against the paint.
        const cy = 0.86, canopyShape = (k, kh = k) => [
            {z: cz - 1.7, w: 0.05 * k, h: 0.05 * kh, y: cy - 0.02, n: 2}, {z: cz - 0.95, w: 0.44 * k, h: 0.44 * kh, y: cy, n: 2, bot: 0.1},
            {z: cz, w: 0.54 * k, h: 0.6 * kh, y: cy + 0.02, n: 2, bot: 0.1}, {z: cz + 1.3, w: 0.48 * k, h: 0.5 * kh, y: cy + 0.02, n: 2, bot: 0.1},
            {z: cz + (def.bubble ? 2.3 : 2.7), w: 0.12 * k, h: 0.1 * kh, y: cy + 0.02, n: 2, bot: 0.1},
        ];
        // Dark cockpit tub, low enough that the pilot's helmet shows above it.
        g.add(mesh(loft(canopyShape(0.9, 0.25), 18), plain(0x15191e, 0.7, 0.2)));
        const canopy = mesh(loft(canopyShape(1), 20), glassMat(def.gold));
        canopy.renderOrder = 2;
        g.add(canopy);
        out.canopy = canopy;
        const frameMat = plain(0x1d2024, 0.5, 0.5);
        // Canopy frames: the windscreen bow (not on one-piece bubbles) and the rear arch.
        const arch = (z, r, h) => {
            const a = new T.Mesh(new T.TorusGeometry(r, 0.03, 6, 20, Math.PI), frameMat);
            a.scale.set(1, h / r, 1);
            a.position.set(0, cy + 0.03, z);
            g.add(a);
        };
        if (!def.bubble) arch(cz - 0.75, 0.47, 0.5);
        arch(cz + 1.25, 0.49, 0.52);
        const pitot = cyl(0.018, 0.03, def.pitot || 0.7, plain(0x8a8f96, 0.3, 0.9), 8);
        pitot.position.set(0, def.intake === "nose" ? 0.42 : -0.08, L0 - 0.45);
        g.add(pitot);
        [[0.74, 1.6, 0.3], [-0.52, -2.5, 0.22], [-0.5, 3.2, 0.18]].forEach(([y, z, h]) => {
            const blade = mesh(new T.BoxGeometry(0.03, h, 0.32), plain(0x2a2e33, 0.6, 0.3), 0, y + Math.sign(y) * h / 2, z);
            blade.rotation.x = Math.sign(y) * 0.25;
            g.add(blade);
        });
        [-1, 1].forEach(s => {
            const strip = mesh(new T.BoxGeometry(0.04, 0.3, 0.02), glowMat(0x9dff7a, 0.9), s * w * 0.98, 0.35, -1.5);
            g.add(strip);
        });
        out.helmetPos = [0, 0.98, cz + 0.4];
        out.eye = [0, 1.3, cz + 0.3];
        g.add(mesh(new T.BoxGeometry(0.42, 0.5, 0.18), black, 0, 0.98, cz + 0.85));
        const nz = L1 - 0.4;
        if (def.flat) [-1, 1].forEach(s => {
            const nb = mesh(loft([{z: nz - 0.6, w: 0.56, h: 0.36, n: 4}, {z: nz + 0.4, w: 0.52, h: 0.3, n: 4.5}, {z: nz + 1.0, w: 0.46, h: 0.22, n: 5}], 24), plain(0x3a3632, 0.35, 0.85), s * def.spread, 0, 0);
            g.add(nb);
            const hot = new T.Mesh(new T.PlaneGeometry(0.75, 0.38), glowMat(0xff7a2a, 0.6));
            hot.position.set(s * def.spread, 0, nz + 0.9);
            hot.rotation.y = Math.PI;
            g.add(hot);
            out.glows.push(hot);
            const f = new T.Mesh(new T.ConeGeometry(0.42, 3, 12, 1, true), glowMat(0xffa040));
            f.rotation.x = Math.PI / 2;
            f.scale.x = 1.5;
            f.position.set(s * def.spread, 0, nz + 2.7);
            f.userData.z = nz + 1.2;
            g.add(f);
            out.burners.push(f);
        });
        else if (def.engines === 2) [-1, 1].forEach(s => g.add(Object.assign(nozzle(0.52, 1.2, out), {}).translateX(s * (def.pods ? def.spread : def.spread * 0.75)).translateZ(nz).translateY(def.pods ? -0.4 : 0)));
        else g.add(nozzle(0.62, 1.3, out).translateZ(nz));
        const span = Math.max(...def.wingR.map(p => p[0]));
        [-1, 1].forEach(s => {
            const back = def.wingR[def.wingR.length - 2][1];
            if (def.intake !== "caret") {
            const m = missile();
            m.position.set(s * (span + 0.12), -0.05, back - 1.5);
            g.add(m);
            g.add(mesh(new T.BoxGeometry(0.1, 0.12, 2.6), dark, s * (span + 0.06), -0.05, back - 1.3));
            const m2 = missile();
            m2.position.set(s * span * 0.6, -0.62, back - 1.2);
            g.add(m2);
            const py = mesh(fin([[back - 2.5, -0.5], [back - 0.3, -0.5], [back + 0.1, -0.08], [back - 2.1, -0.08]], 0.14), dark);
            py.position.x = s * span * 0.6;
            g.add(py);
            }
            const r = roundel(0.55, opts.team, color);
            r.rotation.x = -Math.PI / 2;
            r.position.set(s * span * 0.72, 0.06, def.wingR[def.wingR.length - 2][1] - 0.9);
            g.add(r);
        });
        out.tips = [[-span, -0.05, def.wingR[def.wingR.length - 2][1]], [span, -0.05, def.wingR[def.wingR.length - 2][1]]];
        out.tail = [def.tails === 2 ? (def.finX || (def.engines === 2 && !def.pods ? w + 0.2 : w * 0.7)) : 0, 4.2, def.finSide[2][0]];
    }

    // A-10: long straight wing with drooped tips, wheel pods on the wing, twin engines high
    // on the back, twin square tails, a raised bubble canopy and the big 7-barrel cannon.
    function buildA10(color, opts, out) {
        const g = out.group, body = paint(color, {pattern: opts.pattern, rough: 0.72, metal: 0.08});
        const dark = plain(0x2a2d30, 0.6, 0.4), black = plain(0x141618, 0.7, 0.3), steel = plain(0x55595e, 0.35, 0.85);
        const tyre = plain(0x1b1b1b, 0.9, 0), olive = plain(0x5d6a48, 0.7, 0.1), white = plain(0xdedede, 0.5, 0.2);
        // Fuselage: flat-sided, blunt nose, thin tail boom.
        g.add(mesh(loft([
            {z: -9.35, w: 0.32, h: 0.3, y: -0.32, n: 2}, {z: -9.05, w: 0.6, h: 0.58, y: -0.18, n: 2.3}, {z: -8.2, w: 0.82, h: 0.8, y: -0.02, n: 2.7},
            {z: -6.6, w: 0.92, h: 0.9, y: 0.04, n: 3}, {z: -3.6, w: 0.98, h: 0.98, y: 0.05, n: 3.2}, {z: 0, w: 0.95, h: 0.95, y: 0.08, n: 3.2},
            {z: 3, w: 0.68, h: 0.74, y: 0.18, n: 2.8}, {z: 6, w: 0.4, h: 0.48, y: 0.34, n: 2.4}, {z: 7.7, w: 0.2, h: 0.3, y: 0.42, n: 2},
        ], 28), body));
        // Spine behind the canopy.
        g.add(mesh(loft([{z: -5.0, w: 0.46, h: 0.5, y: 0.96, bot: 0.1}, {z: -3.6, w: 0.4, h: 0.32, y: 0.98, bot: 0.1}, {z: -1.4, w: 0.25, h: 0.08, y: 0.98, bot: 0.1}], 16), body));
        // GAU-8: seven barrels in a ring under the nose, slightly to the left like the real one.
        const gun = new T.Group();
        for (let i = 0; i < 7; i++) {
            const a = (i / 7) * Math.PI * 2, b = cyl(0.035, 0.035, 1.3, steel, 8);
            b.position.set(Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0);
            gun.add(b);
        }
        gun.add(cyl(0.16, 0.16, 0.12, steel, 14).translateZ(-0.45));
        gun.add(cyl(0.16, 0.16, 0.08, steel, 14).translateZ(0.55));
        gun.add(cyl(0.05, 0.05, 1.32, black, 8));
        gun.position.set(-0.06, -0.33, -9.95);
        g.add(gun);
        // Wing: thick and straight, low on the body, with drooped tips.
        const wingY = -0.55, tipX = 8.0, tipY = wingY + tipX * 0.02;
        g.add(mesh(wing(both([[0.9, -2.3], [tipX, -1.7], [tipX, 0.2], [0.9, 0.45]]), 0.55, {tip: 0.62, dihedral: 0.02, maxRatio: 0.11}), body, 0, wingY, 0));
        [-1, 1].forEach(s => {
            const droop = mesh(wing(s > 0 ? [[0, -1.7], [0.95, -1.45], [0.95, 0.05], [0, 0.2]] : [[0, 0.2], [-0.95, 0.05], [-0.95, -1.45], [0, -1.7]], 0.3, {tip: 0.55, camber: 0}), body);
            droop.position.set(s * tipX, tipY, 0);
            droop.rotation.z = -s * 0.32;
            g.add(droop);
            // Main wheel pod on the leading edge, wheel half out of it.
            g.add(mesh(loft([{z: -3.2, w: 0.08, h: 0.08, n: 2}, {z: -2.8, w: 0.36, h: 0.36, n: 2}, {z: -0.8, w: 0.38, h: 0.4, n: 2.4}, {z: 0.6, w: 0.16, h: 0.16, n: 2}], 16), body, s * 2.55, wingY - 0.22, 0));
            const wheel = new T.Mesh(new T.CylinderGeometry(0.36, 0.36, 0.26, 16), tyre);
            wheel.rotation.z = Math.PI / 2;
            wheel.position.set(s * 2.55 + s * 0.06, wingY - 0.55, -2.2);
            g.add(wheel);
            // Pylons and stores: a rocket pod, a guided missile and a bomb.
            [[3.9, "rockets"], [5.2, "missile"], [6.6, "bomb"]].forEach(([x, kind]) => {
                const py = mesh(new T.BoxGeometry(0.09, 0.28, 1.3), body, s * x, wingY - 0.32, -0.8 + x * 0.04);
                g.add(py);
                const z = -0.9 + x * 0.04, y = wingY - 0.62;
                if (kind === "rockets") {
                    const pod = cyl(0.22, 0.22, 1.8, white, 14);
                    pod.position.set(s * x, y, z);
                    g.add(pod);
                    for (let k = 0; k < 7; k++) {
                        const a = (k / 7) * Math.PI * 2, r = k ? 0.12 : 0;
                        const tube = new T.Mesh(new T.CircleGeometry(0.045, 8), black);
                        tube.rotation.y = Math.PI;
                        tube.position.set(s * x + Math.cos(a) * r, y + Math.sin(a) * r, z - 0.91);
                        g.add(tube);
                    }
                } else if (kind === "missile") {
                    const m = missile(2.4);
                    m.scale.setScalar(1.15);
                    m.position.set(s * x, y, z);
                    g.add(m);
                } else {
                    g.add(mesh(loft([{z: -1.1, w: 0.05, h: 0.05, n: 2}, {z: -0.7, w: 0.22, h: 0.22, n: 2}, {z: 0.5, w: 0.22, h: 0.22, n: 2}, {z: 1.0, w: 0.1, h: 0.1, n: 2}], 14), olive, s * x, y, z));
                }
            });
        });
        // Engines: big round nacelles high on the back, on short stubs.
        [-1, 1].forEach(s => {
            const x = s * 1.85, y = 1.5;
            g.add(mesh(loft([{z: 2.1, w: 0.86, h: 0.86, n: 2}, {z: 2.6, w: 0.95, h: 0.95, n: 2}, {z: 4.4, w: 0.9, h: 0.9, n: 2}, {z: 6.0, w: 0.66, h: 0.66, n: 2}, {z: 6.6, w: 0.5, h: 0.5, n: 2}], 24), body, x, y, 0));
            const mouth = intakeMouth(1.66, 1.66, 2, body);
            mouth.position.set(x, y, 2.02);
            g.add(mouth);
            const cone = new T.Mesh(new T.ConeGeometry(0.3, 0.8, 14), dark);
            cone.rotation.x = Math.PI / 2;
            cone.position.set(x, y, 6.85);
            g.add(cone);
            const hot = new T.Mesh(new T.RingGeometry(0.22, 0.48, 18), glowMat(0xff7a2a, 0.3));
            hot.position.set(x, y, 6.62);
            g.add(hot);
            out.glows.push(hot);
            const stub = mesh(wing(s > 0 ? [[0.5, 3.0], [1.4, 3.3], [1.4, 5.2], [0.5, 5.4]] : [[-0.5, 5.4], [-1.4, 5.2], [-1.4, 3.3], [-0.5, 3.0]], 0.3, {tip: 0.8, camber: 0}), body);
            stub.position.y = 0.95;
            g.add(stub);
        });
        // Tail: straight stabilizer with a tall square fin on each tip.
        [-1, 1].forEach(s => {
            const h = hinge(mesh(wing(s > 0 ? [[0.2, 6.2], [3.0, 6.4], [3.0, 7.85], [0.2, 7.85]] : [[-0.2, 7.85], [-3.0, 7.85], [-3.0, 6.4], [-0.2, 6.2]], 0.24, {tip: 0.8}), body), 0, 0.42, 6.6, 0, 0.42, 0);
            g.add(h);
            out.elevators.push(h);
            const f = new T.Group();
            f.add(mesh(fin([[6.15, -1.1], [7.95, -1.1], [8.05, 2.5], [6.75, 2.5]], 0.24), body));
            const rud = hinge(mesh(fin([[7.55, -0.9], [8.05, -0.9], [8.1, 2.3], [7.6, 2.3]], 0.12), body), 0, 0, 7.55);
            f.add(rud);
            out.rudders.push(rud);
            f.position.set(s * 3.05, 0.42, 0);
            g.add(f);
            const ail = hinge(mesh(wing(s > 0 ? [[5.4, 0.12], [7.9, 0.16], [7.9, 0.75], [5.4, 0.75]] : [[-5.4, 0.75], [-7.9, 0.75], [-7.9, 0.16], [-5.4, 0.12]], 0.16, {tip: 1}), body), 0, wingY, 0.14, 0, wingY, 0);
            g.add(ail);
            out.ailerons.push({pivot: ail, side: s});
            const r = roundel(0.55, opts.team, color);
            r.rotation.x = -Math.PI / 2;
            r.position.set(s * 6.2, wingY + 0.3, -0.75);
            g.add(r);
            const r2 = roundel(0.42, opts.team, color);
            r2.rotation.y = s * Math.PI / 2;
            r2.position.set(s * 0.99, 0.1, -2.6);
            g.add(r2);
        });
        // Bubble canopy sitting high, with a frame at the windscreen.
        const canopy = mesh(loft([{z: -7.7, w: 0.12, h: 0.08, y: 0.82, bot: 0.1}, {z: -7.1, w: 0.52, h: 0.58, y: 0.86, bot: 0.1}, {z: -6.2, w: 0.6, h: 0.8, y: 0.9, n: 2.2, bot: 0.1},
            {z: -5.2, w: 0.52, h: 0.64, y: 0.94, bot: 0.1}, {z: -4.7, w: 0.3, h: 0.3, y: 0.96, bot: 0.1}], 20), glassMat());
        g.add(canopy);
        out.canopy = canopy;
        const bow = new T.Mesh(new T.TorusGeometry(0.5, 0.03, 6, 20, Math.PI), dark);
        bow.scale.y = 1.05;
        bow.position.set(0, 0.86, -7.2);
        g.add(bow);
        out.helmetPos = [0, 1.2, -6.1];
        out.eye = [0, 1.55, -6.2];
        out.tips = [[-8.85, tipY - 0.3, -0.6], [8.85, tipY - 0.3, -0.6]];
        out.tail = [3.05, 2.9, 7.6];
    }

    // B-2: a flying wing. Straight swept leading edges, a double-W trailing edge, a thick
    // centre body blended into a wing that thins out to the tips, engines buried in low
    // humps with jagged intakes on top, and small cockpit windows instead of a bubble.
    function buildB2(color, opts, out) {
        const g = out.group, body = paint(color, {rough: 0.85, metal: 0.05}), dark = plain(0x15181b, 0.9, 0.05);
        const outline = [[0, -9.5], [18.5, 4.3], [17.9, 6.0], [11.6, 3.1], [6.3, 6.2], [2.3, 4.5], [0, 5.5],
            [-2.3, 4.5], [-6.3, 6.2], [-11.6, 3.1], [-17.9, 6.0], [-18.5, 4.3]];
        g.add(mesh(wing(outline.slice().reverse(), 1.7, {tip: 0.12, span: 18.5, maxRatio: 0.12, camber: 0.012, spanSegs: 36, chordSegs: 18}), body));
        // Centre body: the crew compartment and bomb bays, flat underneath.
        g.add(mesh(loft([
            {z: -9.1, w: 0.3, h: 0.1, y: 0.05, n: 2},
            {z: -7.8, w: 1.5, h: 0.62, y: 0.15, n: 2.2, bot: 0.15},
            {z: -6.0, w: 2.2, h: 1.02, y: 0.22, n: 2.3, bot: 0.15},
            {z: -3.0, w: 2.6, h: 1.12, y: 0.22, n: 2.4, bot: 0.15},
            {z: 0.5, w: 2.4, h: 0.92, y: 0.2, n: 2.4, bot: 0.15},
            {z: 3.4, w: 1.6, h: 0.5, y: 0.15, n: 2.3, bot: 0.15},
            {z: 5.3, w: 0.35, h: 0.08, y: 0.05, n: 2},
        ], 28), body));
        // Cockpit: four small dark windows on the slope at the front of the centre body.
        const glass = plain(0x1c2630, 0.15, 0.7), canopy = new T.Group();
        [[-1, 0.4], [1, 0.4], [-1, 1.02], [1, 1.02]].forEach(([s, x], i) => {
            const pane = new T.Mesh(new T.PlaneGeometry(i < 2 ? 0.66 : 0.5, 0.46), glass);
            pane.position.set(s * x, i < 2 ? 1.2 : 1.1, i < 2 ? -6.55 : -6.35);
            pane.rotation.set(-1.25, s * (i < 2 ? 0.2 : 0.6), i < 2 ? 0 : -s * 0.25, "YXZ");
            canopy.add(pane);
        });
        g.add(canopy);
        out.canopy = canopy;
        [-1, 1].forEach(s => {
            const x = s * 3.4;
            // Engine hump, blended into the wing.
            g.add(mesh(loft([
                {z: -3.6, w: 0.4, h: 0.12, y: 0.35, n: 2},
                {z: -2.4, w: 1.25, h: 0.55, y: 0.38, n: 2.6, bot: 0.15},
                {z: 0.8, w: 1.4, h: 0.6, y: 0.36, n: 2.6, bot: 0.15},
                {z: 3.4, w: 1.0, h: 0.35, y: 0.28, n: 2.4, bot: 0.15},
                {z: 4.9, w: 0.5, h: 0.08, y: 0.18, n: 2},
            ], 22), body, x, 0, 0));
            // Jagged intake on top of the hump.
            const zig = new T.Shape();
            zig.moveTo(-1.05, 0);
            [[-0.7, -0.42], [-0.35, 0], [0, -0.42], [0.35, 0], [0.7, -0.42], [1.05, 0], [0.9, 0.22], [-0.9, 0.22]].forEach(([a, b]) => zig.lineTo(a, b));
            const intake = new T.Mesh(new T.ShapeGeometry(zig), dark);
            intake.rotation.x = -Math.PI / 2 + 0.18;
            intake.position.set(x, 0.9, -2.05);
            g.add(intake);
            // Exhaust slot at the back of the hump, glowing with the throttle.
            g.add(mesh(new T.BoxGeometry(1.3, 0.03, 0.9), dark, x, 0.16, 4.45));
            const hot = new T.Mesh(new T.PlaneGeometry(1.2, 0.1), glowMat(0xff7a2a, 0.2));
            hot.position.set(x, 0.2, 4.9);
            hot.rotation.y = Math.PI;
            g.add(hot);
            out.glows.push(hot);
            // Elevons along the outer trailing edge (split drag rudders at the tips).
            const te = (x0, z0, x1, z1) => x => z0 + (x - x0) / (x1 - x0) * (z1 - z0);
            const outer = te(11.6, 3.1, 17.9, 6.0), inner = te(6.3, 6.2, 11.6, 3.1);
            const surf = (x0, x1, f) => {
                const pts = [[x0, f(x0) - 0.6], [x1, f(x1) - 0.6], [x1, f(x1) - 0.02], [x0, f(x0) - 0.02]].map(([px, pz]) => [px * s, pz]);
                return wing(s > 0 ? pts : pts.reverse(), 0.12, {tip: 1});
            };
            const el = hinge(mesh(surf(12.0, 17.4, outer), body), s * 14.7, 0.03, outer(14.7) - 0.6);
            g.add(el);
            out.ailerons.push({pivot: el, side: s});
            const pitch = hinge(mesh(surf(6.8, 11.1, inner), body), s * 9, 0.03, inner(9) - 0.6);
            g.add(pitch);
            out.elevators.push(pitch);
        });
        out.eye = [0, 1.55, -5.9];
        out.helmetPos = [0, 1.2, -5.8];
        out.tips = [[-18.4, 0, 4.6], [18.4, 0, 4.6]];
        out.tail = [0, 0.9, 5.2];
    }


    const PROPS = {
        spitfire: {guns: [1, 0.3, 0, 0.9, 0.05], mast: true, rad: "wings", len: 9.1, eng: "inline", wing: "ellipse", span: 5.6, blades: 4, chord: 2.4},
        hurricane: {guns: [4, 0.34, 0.06, 0.16, 0.035], mast: true, rad: "belly", len: 9.6, eng: "inline", wing: "tapered", span: 6.0, blades: 3, chord: 2.6, hump: true},
        bf109: {mast: true, rad: "wings", struts: true, framed: true, squareFin: true, len: 8.9, eng: "inline", wing: "square", span: 4.9, blades: 3, chord: 2.0},
        mustang: {guns: [3, 0.3, 0.07, 0.25, 0.035], mast: true, rad: "aft", len: 9.8, eng: "inline", wing: "square", span: 5.6, blades: 4, chord: 2.5, bubble: true, scoop: true},
        yak3: {mast: true, rad: "belly", len: 8.5, eng: "inline", wing: "tapered", span: 4.6, blades: 3, chord: 2.0, bubble: true},
        p38: {len: 11.5, eng: "twin", wing: "tapered", span: 7.8, blades: 3, chord: 2.4},
        zero: {guns: [1, 0.42, 0, 0.6, 0.045], mast: true, len: 9.1, eng: "radial", wing: "ellipse", span: 6.0, blades: 3, chord: 2.3},
        fw190: {guns: [2, 0.12, 0.22, 0.45, 0.045], fan: true, len: 9.0, eng: "radial", wing: "tapered", span: 5.2, blades: 3, chord: 2.2},
        corsair: {guns: [3, 0.42, 0.07, 0.3, 0.035], len: 10.2, eng: "radial", wing: "gull", span: 6.2, blades: 3, chord: 2.6},
        p47: {guns: [4, 0.36, 0.06, 0.5, 0.035], chinIntake: true, len: 11, eng: "radial", wing: "ellipse", span: 6.2, blades: 4, chord: 2.7, fat: 1.25},
        i16: {guns: [1, 0.3, 0, 0.35, 0.035], len: 6.2, eng: "radial", wing: "tapered", span: 4.5, blades: 2, chord: 2.0, fat: 1.15},
        cub: {box: true, rad: "none", len: 6.9, eng: "flat", wing: "high", span: 5.4, blades: 2, chord: 1.6, small: true},
        la7: {len: 8.6, eng: "radial", wing: "tapered", span: 4.9, blades: 3, chord: 2.1, bubble: true},
        p40: {guns: [3, 0.34, 0.07, 0.4, 0.035], mast: true, rad: "chin", len: 9.7, eng: "inline", wing: "tapered", span: 5.6, blades: 3, chord: 2.4},
        hellcat: {guns: [3, 0.36, 0.07, 0.35, 0.035], len: 10.2, eng: "radial", wing: "square", span: 6.4, blades: 3, chord: 2.7, fat: 1.2},
    };

    function propWing(kind, span, chord) {
        const le = -chord * 0.4, te = chord * 0.6;
        if (kind === "ellipse") {
            const pts = [];
            for (let i = 0; i <= 10; i++) {
                const t = i / 10, x = 0.8 + span * Math.sin(t * Math.PI / 2), c = Math.cos(t * Math.PI / 2) * 0.85 + 0.15;
                pts.push([x, le * c]);
            }
            for (let i = 10; i >= 0; i--) {
                const t = i / 10, x = 0.8 + span * Math.sin(t * Math.PI / 2), c = Math.cos(t * Math.PI / 2) * 0.85 + 0.15;
                pts.push([x, te * c]);
            }
            return pts;
        }
        if (kind === "square") return [[0.8, le], [span + 0.5, le * 0.6], [span + 0.8, le * 0.3], [span + 0.8, te * 0.35], [span + 0.5, te * 0.5], [0.8, te]];
        return [[0.8, le], [span + 0.5, le * 0.45], [span + 0.8, 0], [span + 0.5, te * 0.4], [0.8, te]];
    }

    function buildProp(def, color, opts, out) {
        const g = out.group, body = paint(color, {pattern: opts.pattern, rough: 0.6, metal: 0.15});
        const dark = darkOf(color, 0.6, 0.3), black = plain(0x1b1b1b, 0.7, 0.3), metal = plain(0x55524c, 0.4, 0.8);
        const f = def.fat || 1, L = def.len, nose = -L * 0.5, tail = L * 0.5, radial = def.eng === "radial";
        if (def.eng !== "twin") {
            // Fuselage: full around the engine and cockpit, then a steady taper to a thin tail,
            // with the belly line rising toward the tail like a real fighter. Boxy for the Cub.
            const bn = def.box ? 4 : 2.2, cw = radial ? 0.95 * f : 0.58;
            g.add(mesh(loft([
                {z: nose, w: cw, h: radial ? cw : 0.64, y: radial ? 0 : -0.04, n: radial ? 2 : 2.1},
                {z: nose + 1.1, w: radial ? 1.0 * f : 0.66, h: radial ? 1.0 * f : 0.8, n: radial ? 2.05 : 2.2},
                {z: nose + L * 0.33, w: 0.7 * f, h: 0.88 * f, y: 0.04, n: bn},
                {z: nose + L * 0.5, w: 0.62 * f, h: 0.84 * f, y: 0.1, n: bn, top: def.hump ? 1.15 : 1},
                {z: nose + L * 0.68, w: 0.44 * f, h: 0.62 * f, y: 0.2, n: bn, bot: 0.85},
                {z: tail - 1.2, w: 0.24, h: 0.36, y: 0.36, n: def.box ? 3 : 2, bot: 0.8},
                {z: tail, w: 0.06, h: 0.12, y: 0.45, n: 2},
            ], 26), body));
            if (radial) {
                const ring = new T.Mesh(new T.TorusGeometry(0.88 * f, 0.13, 8, 24), dark);
                ring.position.z = nose;
                g.add(ring);
                g.add(mesh(new T.CircleGeometry(0.85 * f, 20), black, 0, 0, nose + 0.05).rotateY(Math.PI));
                for (let i = 0; i < 9; i++) {
                    const a = i / 9 * Math.PI * 2, c = cyl(0.13, 0.13, 0.5, metal, 8);
                    c.position.set(Math.cos(a) * 0.55 * f, Math.sin(a) * 0.55 * f, nose + 0.15);
                    g.add(c);
                }
            } else if (def.eng === "flat") {
                // Piper Cub: a small flat-four with its cylinder heads sticking out of the cowl.
                [-1, 1].forEach(s => [0.35, 0.75].forEach(z => {
                    const jug = cyl(0.13, 0.13, 0.3, metal, 10);
                    jug.rotation.set(0, Math.PI / 2, 0);
                    jug.position.set(s * 0.66, 0.05, nose + z);
                    g.add(jug);
                }));
            } else {
                [-1, 1].forEach(s => {
                    for (let i = 0; i < 6; i++) g.add(mesh(new T.BoxGeometry(0.16, 0.1, 0.16), metal, s * 0.66, 0.25, nose + 0.5 + i * 0.3));
                });
            }
            // Radiators where the real plane has them.
            const rad = def.rad || (radial ? "" : "belly");
            const wzr = nose + L * 0.36;
            const scoop = (x, y, z, w, h, len) => {
                g.add(mesh(loft([{z: z - len * 0.5, w: w * 0.8, h: h * 0.7, n: 3.5}, {z: z - len * 0.3, w, h, n: 3.5}, {z: z + len * 0.3, w: w * 0.9, h: h * 0.85, n: 3.5}, {z: z + len * 0.5, w: w * 0.5, h: h * 0.4, n: 3}], 14), body, x, y, 0));
                g.add(mesh(new T.PlaneGeometry(w * 1.7, h * 1.5), black, x, y, z - len * 0.5 - 0.01).rotateY(Math.PI));
            };
            if (rad === "belly") scoop(0, -0.88, wzr + 0.6, 0.36, 0.24, 1.6);
            if (rad === "aft") scoop(0, -0.86, nose + L * 0.58, 0.4, 0.3, 2.4);
            if (rad === "chin") scoop(0, -0.72, nose + 1.1, 0.42, 0.32, 1.7);
            if (rad === "wings") [-1, 1].forEach(s => scoop(s * 1.75, -0.62 - 1.75 * 0.09 * 0, wzr + 0.35, 0.34, 0.17, 1.4));
            // P-47: the big oval intake under the cowl. Fw 190: the cooling fan in the cowl.
            if (def.chinIntake) {
                g.add(mesh(loft([{z: nose + 0.05, w: 0.62, h: 0.32, n: 2.4}, {z: nose + 1.6, w: 0.55, h: 0.26, n: 2.4}, {z: nose + 2.4, w: 0.2, h: 0.1, n: 2}], 16), body, 0, -0.95 * f, 0));
                const mouth = mesh(new T.CircleGeometry(0.28, 16), black, 0, -0.95 * f, nose + 0.04);
                mouth.rotation.y = Math.PI;
                mouth.scale.set(2, 1, 1);
                g.add(mouth);
            }
            if (def.fan) for (let i = 0; i < 12; i++) {
                const b = mesh(new T.BoxGeometry(0.06, 0.5 * f, 0.02), metal, 0, 0, nose + 0.08);
                b.rotation.z = i / 12 * Math.PI * 2;
                b.geometry = b.geometry.clone().translate(0, 0.3 * f, 0);
                g.add(b);
            }
            const spin = mesh(loft([{z: nose - 1.1, w: 0.02, h: 0.02, n: 2}, {z: nose - 0.7, w: 0.3, h: 0.3, n: 2}, {z: nose - 0.15, w: radial ? 0.42 : 0.5, h: radial ? 0.42 : 0.5, n: 2}], 16), dark);
            g.add(spin);
            out.spinners.push(spin);
            g.add(propeller(def.blades, def.small ? 1.0 : 1.6, out, nose - 0.45));
        } else {
            g.add(mesh(loft([{z: -4.8, w: 0.1, h: 0.1, n: 2}, {z: -3.6, w: 0.6, h: 0.6, n: 2}, {z: 0, w: 0.75, h: 0.8, n: 2.2}, {z: 1.8, w: 0.4, h: 0.4, n: 2}], 22), body));
            [-1, 1].forEach(s => {
                g.add(mesh(loft([{z: -3.8, w: 0.55, h: 0.6, n: 2}, {z: -2, w: 0.62, h: 0.7, n: 2}, {z: 2, w: 0.42, h: 0.5, y: 0.1, n: 2}, {z: 5.6, w: 0.22, h: 0.3, y: 0.25, n: 2}], 20), body, s * 2.1, 0, 0));
                g.add(propeller(3, 1.5, out, -4.2, s * 2.1));
                const sp = mesh(loft([{z: -4.8, w: 0.02, h: 0.02, n: 2}, {z: -4.4, w: 0.28, h: 0.28, n: 2}, {z: -3.85, w: 0.4, h: 0.4, n: 2}], 14), dark, s * 2.1, 0, 0);
                g.add(sp);
                out.spinners.push(sp);
                g.add(mesh(fin([[4.4, -0.5], [5.8, -0.5], [5.9, 1.5], [4.9, 1.5]], 0.14), body, s * 2.1, 0, 0));
            });
            g.add(mesh(wing([[-2.1, 4.9], [2.1, 4.9], [2.1, 5.8], [-2.1, 5.8]], 0.16, {tip: 1}), body, 0, 0.35, 0));
        }
        const outline = propWing(def.wing === "gull" || def.wing === "high" ? "tapered" : def.wing, def.span, def.chord);
        const gw = wing(both(outline), 0.36, {tip: 0.4, dihedral: def.wing === "high" ? 0.0 : 0.09, gull: def.wing === "gull" ? 0.6 : 0, span: def.span});
        // Bf 109: struts bracing the tailplane.
        if (def.struts) [-1, 1].forEach(s => {
            const st = cyl(0.03, 0.03, 0.75, metal, 6);
            st.rotation.set(0, 0, s * 0.85);
            st.position.set(s * 0.45, 0.05, tail - 0.95);
            g.add(st);
        });
        const wy = def.wing === "high" ? 0.95 : def.eng === "twin" ? -0.1 : -0.55;
        g.add(mesh(gw, body, 0, wy, def.eng === "twin" ? -0.5 : nose + L * 0.36));
        const wz = def.eng === "twin" ? -0.5 : nose + L * 0.36;
        // Piper Cub: fixed main wheels on V-struts.
        if (def.box) [-1, 1].forEach(s => {
            g.add(wheel(0.34, s * 0.95, -1.45, wz - 0.3));
            [-0.35, 0.25].forEach(dz => {
                const leg = cyl(0.035, 0.035, 1.05, metal, 6);
                leg.rotation.set(dz * 0.6, 0, -s * 0.45);
                leg.rotation.x = Math.PI / 2;
                leg.rotation.order = "ZXY";
                leg.rotation.z = s * 0.45;
                leg.position.set(s * 0.72, -1.05, wz - 0.3 + dz * 0.6);
                g.add(leg);
            });
        });
        if (def.wing === "high") [-1, 1].forEach(s => {
            const strut = mesh(new T.CylinderGeometry(0.05, 0.05, 2.4, 6), metal, s * 1.6, 0.1, wz + 0.2);
            strut.rotation.z = s * 0.95;
            g.add(strut);
        });
        [-1, 1].forEach(s => {
            const sp = def.span;
            const a = [[sp * 0.55, def.chord * 0.25], [sp * 0.95, def.chord * 0.15], [sp * 0.95, def.chord * 0.42], [sp * 0.55, def.chord * 0.55]].map(([x, z]) => [x * s, z]);
            const ay = wy + sp * 0.75 * (def.wing === "high" ? 0 : 0.09) + 0.02;
            const ail = hinge(mesh(wing(s > 0 ? a : a.slice().reverse(), 0.12, {tip: 1}), body), 0, ay, wz + def.chord * 0.2, 0, ay, wz);
            g.add(ail);
            out.ailerons.push({pivot: ail, side: s});
            const r = roundel(0.55, opts.team, color);
            r.rotation.x = -Math.PI / 2;
            r.position.set(s * sp * 0.7, wy + sp * 0.7 * 0.09 + 0.2, wz - 0.1);
            g.add(r);
        });
        if (def.eng !== "twin") {
            const tz = tail - 1.0, ty = 0.3;
            g.add(mesh(wing(both([[0.2, -0.5], [1.8, -0.2], [2.1, 0.2], [1.8, 0.5], [0.2, 0.6]]), 0.16, {tip: 0.6}), body, 0, ty, tz));
            const el = hinge(mesh(wing(both([[0.2, 0.55], [1.8, 0.5], [2.0, 0.85], [0.2, 0.95]]), 0.1, {tip: 1}), body), 0, ty, tz + 0.52, 0, ty, tz);
            g.add(el);
            out.elevators.push(el);
            // Rounded WWII fin (the Bf 109 keeps a squarer one), rudder in the body paint.
            const finPts = def.squareFin
                ? [[tz - 1.5, 0.35], [tz + 0.4, 0.35], [tz + 0.35, 1.55], [tz + 0.1, 1.8], [tz - 0.5, 1.8], [tz - 0.9, 1.2]]
                : [[tz - 1.6, 0.35], [tz + 0.4, 0.35], [tz + 0.35, 1.3], [tz + 0.2, 1.65], [tz - 0.1, 1.85], [tz - 0.45, 1.85], [tz - 0.75, 1.6], [tz - 1.1, 1.0]];
            g.add(mesh(fin(finPts, 0.14), body));
            const rud = hinge(mesh(fin([[tz + 0.3, 0.4], [tz + 0.9, 0.4], [tz + 0.85, 1.35], [tz + 0.6, 1.72], [tz + 0.25, 1.8]], 0.1), body), 0, 0, tz + 0.3);
            g.add(rud);
            out.rudders.push(rud);
            if (opts.number) [-1, 1].forEach(side => {
                const d = numberDecal(opts.number, 0.9, 0.45);
                d.position.set(side * 0.62, 0.3, nose + L * 0.62);
                d.rotation.y = side * Math.PI / 2;
                g.add(d);
            });
            out.tail = [0, 1.9, tz];
        } else out.tail = [2.1, 1.5, 5.8];
        const cz = def.eng === "twin" ? -2.2 : nose + L * 0.47;
        const ch = def.bubble ? 0.56 : 0.46, cy = def.eng === "twin" ? 0.7 : 0.72 * f + 0.02;
        const canopy = mesh(loft([
            {z: cz - 0.9, w: 0.08, h: 0.06, y: cy, n: 2, bot: 0.1}, {z: cz - 0.4, w: 0.4, h: ch * 0.85, y: cy + 0.03, n: def.framed ? 3 : 2, bot: 0.1},
            {z: cz + 0.4, w: 0.44, h: ch, y: cy + 0.05, n: def.framed ? 3 : 2, bot: 0.1}, {z: cz + (def.bubble ? 1.4 : 2.4), w: def.bubble ? 0.12 : 0.15, h: def.bubble ? 0.14 : 0.1, y: cy + 0.08, n: 2, bot: 0.1},
        ], 18), glassMat());
        g.add(canopy);
        out.canopy = canopy;
        out.helmetPos = [0, 0.95, cz + 0.3];
        out.eye = [0, 1.32, cz + 0.2];
        out.tips = [[-def.span - 0.8, wy, wz + 0.2], [def.span + 0.8, wy, wz + 0.2]];
        g.add(wheel(0.18, 0, -0.1, tail - 0.6));
        const frameMat = plain(0x1d2024, 0.5, 0.5), gunMat = plain(0x2a2c2e, 0.45, 0.8);
        // Dark cockpit floor under the glass, low enough that the pilot shows.
        g.add(mesh(loft([{z: cz - 0.5, w: 0.3, h: 0.08, y: cy, n: 2}, {z: cz + 0.3, w: 0.38, h: 0.14, y: cy + 0.02, n: 2},
            {z: cz + (def.bubble ? 1.2 : 1.9), w: 0.12, h: 0.06, y: cy + 0.04, n: 2}], 14), plain(0x15191e, 0.7, 0.2)));
        // Canopy frames: windscreen bow, and the rear arch on framed hoods.
        const arch = (z, r, h) => {
            const a = new T.Mesh(new T.TorusGeometry(r, 0.025, 6, 18, Math.PI), frameMat);
            a.scale.set(1, h / r, 1);
            a.position.set(0, cy + 0.03, z);
            g.add(a);
        };
        arch(cz - 0.4, 0.4, ch * 0.85);
        if (!def.bubble) arch(cz + 0.45, 0.44, ch);
        // Radio mast behind the cockpit, with the aerial wire running back to the fin.
        if (def.mast) {
            const mz = cz + (def.bubble ? 1.7 : 2.55), top = cy + 0.55;
            const mast = mesh(fin([[mz - 0.12, cy - 0.05], [mz + 0.1, cy - 0.05], [mz + 0.28, top], [mz + 0.18, top]], 0.04), frameMat);
            g.add(mast);
            const ft = out.tail, dz = ft[2] - 0.2 - (mz + 0.23), dy = ft[1] - 0.1 - top, len = Math.hypot(dz, dy);
            const wire = mesh(new T.CylinderGeometry(0.008, 0.008, len, 4), frameMat, 0, top + dy / 2, mz + 0.23 + dz / 2);
            wire.rotation.x = Math.atan2(dz, dy);
            g.add(wire);
        }
        // Wing guns: barrels sticking out of the leading edge, as many as the real plane had.
        if (def.guns) {
            const lead = X => {
                let best = Infinity;
                for (let i = 0; i < outline.length; i++) {
                    const [x1, z1] = outline[i], [x2, z2] = outline[(i + 1) % outline.length];
                    if ((X - x1) * (X - x2) > 0 || x1 === x2) continue;
                    best = Math.min(best, z1 + (X - x1) / (x2 - x1) * (z2 - z1));
                }
                return isFinite(best) ? best : -def.chord * 0.4;
            };
            const [count, at, gap, len, r] = def.guns;
            [-1, 1].forEach(s => {
                for (let i = 0; i < count; i++) {
                    const X = 0.8 + (at + i * gap) * def.span, d = Math.min(1, X / def.span);
                    const lift = X * (def.wing === "high" ? 0 : 0.09) + (def.wing === "gull" ? -Math.sin(Math.min(1, d * 2.2) * Math.PI) * 0.6 : 0);
                    const b = cyl(r, r, len, gunMat, 8);
                    b.position.set(s * X, wy + lift, wz + lead(X) - len / 2 + 0.1);
                    g.add(b);
                }
            });
        }
        // P-38: four guns and a cannon in the nose of the centre pod.
        if (def.eng === "twin") {
            [[-0.13, 0.12], [0.13, 0.12], [-0.13, -0.05], [0.13, -0.05]].forEach(([x, y]) => {
                const b = cyl(0.035, 0.035, 0.9, gunMat, 8);
                b.position.set(x, y + 0.05, -5.0);
                g.add(b);
            });
            const c = cyl(0.055, 0.055, 0.6, gunMat, 8);
            c.position.set(0, -0.18, -4.85);
            g.add(c);
        }
    }


    const BIPLANES = {
        classic: {len: 6.2, fw: 0.8, span: 4.0, chord: 1.5, gap: 2.5, stagger: 0.3, eng: "rotary", bays: 1, tips: "round"},
        tigermoth: {len: 7.0, fw: 0.62, span: 4.4, chord: 1.4, gap: 2.4, stagger: 0.7, sweep: 0.18, eng: "inline", bays: 1, tips: "square", seats: 2},
        duster: {len: 7.4, fw: 0.85, span: 4.7, chord: 1.7, gap: 2.6, stagger: 0.5, eng: "radial", bays: 1, tips: "round", spray: true, bigWheels: true},
        swift: {len: 5.6, fw: 0.66, span: 3.3, chord: 1.25, gap: 2.0, stagger: 0.45, eng: "inline", bays: 0, tips: "round", spats: true, spinner: true, smooth: true},
        gunship: {len: 7.6, fw: 0.92, span: 5.2, chord: 1.7, gap: 2.7, stagger: 0.3, eng: "radial", bays: 2, tips: "square", seats: 2, gunner: true, guns: 2},
        fokker: {len: 5.8, fw: 0.78, span: 3.6, chord: 1.4, gap: 1.35, stagger: 0.25, eng: "rotary", bays: 1, tips: "round", wings: 3},
        spad: {len: 6.2, fw: 0.8, span: 4.1, chord: 1.55, gap: 2.4, stagger: 0.35, eng: "radiator", bays: 2, tips: "square"},
        fortress: {len: 10.5, fw: 0.82, span: 8.2, chord: 2.3, gap: 3.0, stagger: 0.2, eng: "twin", bays: 3, tips: "square", seats: 2, gunner: true, nose: true},
        camel: {len: 5.7, fw: 0.8, span: 4.2, chord: 1.45, gap: 2.4, stagger: 0.35, eng: "rotary", bays: 1, tips: "round", hump: true, lowerDihedral: 0.09},
        phantom: {len: 6.6, fw: 0.72, span: 4.3, chord: 1.45, gap: 2.2, stagger: 0.55, sweep: 0.1, eng: "inline", bays: 0, tips: "round", spats: true, spinner: true, canopy: true, smooth: true},
    };

    function biWingOutline(sp, c, tips, sweep = 0) {
        const pts = tips === "square"
            ? [[0.1, -c * 0.45], [sp - 0.1, -c * 0.45], [sp, -c * 0.4], [sp, c * 0.5], [sp - 0.1, c * 0.55], [0.1, c * 0.55]]
            : [[0.1, -c * 0.45], [sp - 0.5, -c * 0.45], [sp - 0.1, -c * 0.32], [sp, 0], [sp - 0.1, c * 0.35], [sp - 0.5, c * 0.55], [0.1, c * 0.55]];
        return both(pts.map(([x, z]) => [x, z + x * sweep]));
    }

    function buildBiplane(color, opts, out, planeId) {
        const def = BIPLANES[planeId] || BIPLANES.classic;
        const g = out.group;
        const fabric = paint(color, {pattern: opts.pattern, rough: def.smooth ? 0.45 : 0.85, metal: def.smooth ? 0.35 : 0});
        const dark = darkOf(color, 0.8, 0.1), metal = plain(0x4a4844, 0.45, 0.7);
        const wood = plain(0x6b4a2e, 0.7, 0), black = plain(0x1b1b1b, 0.7, 0.3);
        const L = def.len, nose = -L * 0.48, tail = L * 0.52, fw = def.fw, twin = def.eng === "twin";
        const boxy = def.smooth ? 2.4 : 3.6;
        g.add(mesh(loft([
            {z: nose, w: fw * (def.eng === "radiator" ? 0.95 : 0.98), h: fw * 1.02, n: def.eng === "radiator" ? 4 : 2.2},
            {z: nose + 0.9, w: fw * 1.05, h: fw * 1.1, n: boxy * 0.8},
            {z: nose + L * 0.35, w: fw, h: fw * 1.12, y: 0.05, n: boxy, top: def.hump ? 1.35 : 1},
            {z: nose + L * 0.55, w: fw * 0.85, h: fw * 1.0, y: 0.1, n: boxy},
            {z: tail - 0.6, w: 0.14, h: 0.24, y: 0.35, n: 2.5},
            {z: tail, w: 0.05, h: 0.1, y: 0.4, n: 2},
        ], 22), fabric));
        if (def.eng === "rotary" || def.eng === "radial") {
            if (def.eng === "rotary") {
                const cowlMat = plain(0xb9bec4, 0.38, 0.85);
                const prof = [new T.Vector2(fw * 0.6, -0.04), new T.Vector2(fw * 0.92, -0.02), new T.Vector2(fw * 1.03, 0.1), new T.Vector2(fw * 1.06, 0.36), new T.Vector2(fw * 1.02, 0.7)];
                const cg = new T.LatheGeometry(prof, 32);
                cg.rotateX(Math.PI / 2);
                const cowl = new T.Mesh(cg, cowlMat);
                cowl.material = cowlMat.clone();
                cowl.material.side = T.DoubleSide;
                cowl.position.z = nose - 0.05;
                g.add(cowl);
                g.add(mesh(new T.CircleGeometry(fw * 0.62, 24), black, 0, 0, nose + 0.32).rotateY(Math.PI));
                for (let i = 0; i < 9; i++) {
                    const a = i / 9 * Math.PI * 2, c = cyl(0.1, 0.12, 0.22, metal, 8);
                    c.rotation.z = a - Math.PI / 2;
                    c.position.set(Math.cos(a) * fw * 0.42, Math.sin(a) * fw * 0.42, nose + 0.2);
                    g.add(c);
                    for (let k = 0; k < 3; k++) {
                        const fin = new T.Mesh(new T.TorusGeometry(0.115, 0.012, 4, 10), metal);
                        fin.rotation.copy(c.rotation);
                        fin.rotateX(Math.PI / 2);
                        fin.position.set(Math.cos(a) * fw * (0.34 + k * 0.07), Math.sin(a) * fw * (0.34 + k * 0.07), nose + 0.2);
                        g.add(fin);
                    }
                }
                g.add(mesh(new T.SphereGeometry(fw * 0.2, 14, 10), metal, 0, 0, nose + 0.14));
            } else {
                const ring = new T.Mesh(new T.TorusGeometry(fw * 0.98, 0.12, 8, 24), dark);
                ring.position.z = nose;
                g.add(ring);
                g.add(mesh(new T.CircleGeometry(fw * 0.95, 20), black, 0, 0, nose + 0.02).rotateY(Math.PI));
                for (let i = 0; i < 7; i++) {
                    const a = i / 7 * Math.PI * 2, c = cyl(0.12, 0.14, 0.55, metal, 8);
                    c.rotation.z = a - Math.PI / 2;
                    c.geometry = c.geometry.clone().rotateX(-Math.PI / 2);
                    c.position.set(Math.cos(a) * fw * 0.6, Math.sin(a) * fw * 0.6, nose - 0.15);
                    g.add(c);
                }
            }
        } else if (def.eng === "radiator") {
            g.add(mesh(new T.BoxGeometry(fw * 1.7, fw * 1.7, 0.12), black, 0, 0, nose - 0.02));
            for (let i = -3; i <= 3; i++) g.add(mesh(new T.BoxGeometry(fw * 1.6, 0.03, 0.14), metal, 0, i * fw * 0.22, nose - 0.04));
        } else if (def.eng === "inline") {
            g.add(mesh(cyl(0.07, 0.07, L * 0.4, metal, 8).geometry, metal, fw * 0.95, -0.25, nose + L * 0.2));
        }
        if (twin) {
            [-1, 1].forEach(s => {
                const nx = s * def.span * 0.38;
                g.add(mesh(loft([{z: -2.6, w: 0.5, h: 0.55, n: 2}, {z: -1.8, w: 0.58, h: 0.62, n: 2.4}, {z: 0.6, w: 0.45, h: 0.5, n: 2.4}, {z: 1.4, w: 0.1, h: 0.12, n: 2}], 18), dark, nx, -def.gap * 0.32, 0));
                const ring = new T.Mesh(new T.TorusGeometry(0.5, 0.08, 8, 20), metal);
                ring.position.set(nx, -def.gap * 0.32, -2.6);
                g.add(ring);
                g.add(propeller(2, 1.5, out, -2.95, nx, -def.gap * 0.32));
                const sp = mesh(loft([{z: -3.3, w: 0.02, h: 0.02, n: 2}, {z: -3.1, w: 0.18, h: 0.18, n: 2}, {z: -2.85, w: 0.22, h: 0.22, n: 2}], 12), metal, nx, -def.gap * 0.32, 0);
                g.add(sp);
                out.spinners.push(sp);
            });
            g.add(mesh(loft([{z: nose - 0.6, w: 0.05, h: 0.05, n: 2}, {z: nose - 0.3, w: 0.55, h: 0.55, n: 2}, {z: nose + 0.1, w: fw * 0.95, h: fw, n: 2.4}], 16), glassMat()));
        } else {
            const big = def.spinner;
            const sp = mesh(loft([{z: nose - (big ? 1.0 : 0.75), w: 0.02, h: 0.02, n: 2}, {z: nose - (big ? 0.6 : 0.5), w: big ? 0.36 : 0.25, h: big ? 0.36 : 0.25, n: 2},
                {z: nose - 0.12, w: big ? fw * 0.75 : 0.3, h: big ? fw * 0.75 : 0.3, n: 2}], 14), big ? fabric : metal);
            g.add(sp);
            out.spinners.push(sp);
            g.add(propeller(2, def.span * 0.33 + 0.2, out, nose - 0.42));
        }
        const nw = def.wings || 2, top = def.gap * (nw === 3 ? 1.35 : 0.72), z0 = nose + L * 0.28;
        const levels = [];
        for (let i = 0; i < nw; i++) {
            const y = top - i * def.gap * (nw === 3 ? 0.68 : 1);
            const sp = def.span * (i === 0 ? 1 : nw === 3 && i === 1 ? 1.03 : 0.92);
            const z = z0 - def.stagger * (nw - 1 - i) / (nw - 1 || 1) * 1.0 + (i === 0 ? -def.stagger : 0) * 0.3;
            levels.push({y, sp, z});
            g.add(mesh(wing(biWingOutline(sp, def.chord, def.tips, def.sweep), 0.16, {tip: 0.7, dihedral: i === nw - 1 ? (def.lowerDihedral || 0.04) : 0, span: sp}), fabric, 0, y, z));
        }
        const T0 = levels[0], B = levels[levels.length - 1];
        [-1, 1].forEach(s => {
            const sp = T0.sp, c = def.chord, sw = (def.sweep || 0);
            const a = [[sp * 0.6, c * 0.4], [sp - 0.15, c * 0.33], [sp - 0.2, c * 0.6], [sp * 0.6, c * 0.6]].map(([x, z]) => [x * s, z + x * sw]);
            const ail = hinge(mesh(wing(s > 0 ? a : a.slice().reverse(), 0.07, {tip: 1}), fabric), 0, T0.y + 0.02, T0.z + c * 0.4, 0, T0.y + 0.02, T0.z);
            g.add(ail);
            out.ailerons.push({pivot: ail, side: s});
            const r = roundel(0.42 + def.span * 0.02, opts.team, color);
            r.rotation.x = -Math.PI / 2;
            r.position.set(s * sp * 0.68, T0.y + 0.1, T0.z + sp * 0.68 * sw);
            g.add(r);
        });
        [-1, 1].forEach(s => [-0.35, 0.35].forEach(dz => {
            const st = mesh(new T.BoxGeometry(0.06, T0.y - fw * 0.6, 0.06), metal, s * fw * 0.6, (T0.y + fw * 0.6) / 2, T0.z + dz);
            st.rotation.z = s * -0.15;
            g.add(st);
        }));
        const bays = Math.max(1, def.bays);
        [-1, 1].forEach(s => {
            for (let b = 1; b <= bays; b++) {
                const x = s * T0.sp * (bays === 1 ? 0.7 : 0.3 + 0.62 * (b - 1) / (bays - 1));
                const zt = T0.z + Math.abs(x) * (def.sweep || 0), zb = B.z + Math.abs(x) * (def.sweep || 0);
                if (def.bays === 0) {
                    const st = mesh(new T.CylinderGeometry(0.5, 0.5, T0.y - B.y, 12), def.smooth ? fabric : wood, x, (T0.y + B.y) / 2, (zt + zb) / 2);
                    st.scale.set(0.09, 1, def.chord * 0.3);
                    st.rotation.x = Math.atan2(zt - zb, T0.y - B.y);
                    g.add(st);
                } else [-0.35, 0.35].forEach(dz => {
                    const st = mesh(new T.BoxGeometry(0.08, T0.y - B.y, 0.12), wood, x, (T0.y + B.y) / 2, (zt + zb) / 2 + dz * def.chord);
                    st.rotation.x = Math.atan2(zt - zb, T0.y - B.y);
                    g.add(st);
                });
                if (def.bays > 0) {
                    const inner = b === 1 ? s * fw : s * T0.sp * (0.3 + 0.62 * (b - 2) / (bays - 1));
                    const dx = x - inner, dy = T0.y - B.y, len = Math.hypot(dx, dy);
                    [1, -1].forEach(dir => {
                        const w = mesh(new T.CylinderGeometry(0.012, 0.012, len, 4), metal, (x + inner) / 2, (T0.y + B.y) / 2, (zt + zb) / 2);
                        w.rotation.z = Math.atan2(dx, dy) * dir;
                        g.add(w);
                    });
                }
            }
        });
        const wr = def.bigWheels ? 0.55 : 0.45, gy = B.y - 1.1;
        [-1, 1].forEach(s => {
            g.add(wheel(wr, s * (fw + 0.25), gy, nose + L * 0.22));
            if (def.spats) g.add(mesh(loft([{z: -0.62, w: 0.04, h: 0.06, y: 0.02, n: 2}, {z: -0.42, w: 0.2, h: 0.38, n: 2}, {z: -0.1, w: 0.26, h: 0.54, y: 0.04, n: 2},
                {z: 0.35, w: 0.24, h: 0.48, y: 0.06, n: 2}, {z: 0.75, w: 0.1, h: 0.2, y: 0.1, n: 2}, {z: 1.0, w: 0.02, h: 0.04, y: 0.12, n: 2}], 20), fabric, s * (fw + 0.25), gy, nose + L * 0.22));
            const leg = mesh(new T.BoxGeometry(0.06, Math.abs(gy) + 0.2, 0.06), metal, s * (fw * 0.7), gy / 2 - 0.1, nose + L * 0.2);
            leg.rotation.z = s * 0.3;
            g.add(leg);
        });
        if (!def.spats) g.add(mesh(new T.CylinderGeometry(0.03, 0.03, 2 * (fw + 0.25), 4).rotateZ(Math.PI / 2), metal, 0, gy, nose + L * 0.22));
        g.add(mesh(new T.BoxGeometry(0.05, 0.5, 0.05), metal, 0, 0.0, tail - 0.4));
        if (def.spray) {
            g.add(mesh(new T.CylinderGeometry(0.04, 0.04, B.sp * 1.7, 6).rotateZ(Math.PI / 2), metal, 0, B.y - 0.25, B.z + def.chord * 0.55));
            for (let i = -6; i <= 6; i++) g.add(mesh(new T.BoxGeometry(0.04, 0.12, 0.04), metal, i * B.sp * 0.13, B.y - 0.33, B.z + def.chord * 0.55));
            g.add(mesh(loft([{z: -0.6, w: 0.3, h: 0.3, n: 2}, {z: 0, w: 0.45, h: 0.45, n: 2}, {z: 0.6, w: 0.3, h: 0.3, n: 2}], 12), dark, 0, -fw - 0.2, nose + L * 0.3));
        }
        const tz = tail - 0.9;
        g.add(mesh(wing(both([[0.1, -0.4], [1.6 + def.span * 0.06, -0.2], [1.9 + def.span * 0.06, 0.2], [1.6 + def.span * 0.06, 0.5], [0.1, 0.5]]), 0.1, {tip: 0.8}), fabric, 0, 0.35, tz));
        const el = hinge(mesh(wing(both([[0.1, 0.5], [1.6 + def.span * 0.06, 0.5], [1.7 + def.span * 0.06, 0.9], [0.1, 0.95]]), 0.06, {tip: 1}), fabric), 0, 0.35, tz + 0.5, 0, 0.35, tz);
        g.add(el);
        out.elevators.push(el);
        g.add(mesh(fin([[tz - 0.9, 0.35], [tz + 0.6, 0.35], [tz + 0.6, 1.5], [tz, 1.6]], 0.08), fabric));
        const rudPts = def.smooth ? [[tz + 0.6, 0.2], [tz + 1.2, 0.2], [tz + 1.2, 1.4], [tz + 0.6, 1.6]]
            : [[tz + 0.6, 0.2], [tz + 1.0, 0.22], [tz + 1.22, 0.55], [tz + 1.25, 1.0], [tz + 1.12, 1.38], [tz + 0.85, 1.58], [tz + 0.6, 1.62]];
        const rud = hinge(mesh(fin(rudPts, 0.06), fabric), 0, 0, tz + 0.6);
        g.add(rud);
        out.rudders.push(rud);
        if (opts.number) [-1, 1].forEach(side => {
            const d = numberDecal(opts.number, 0.7, 0.35);
            d.position.set(side * fw * 0.8, 0.25, nose + L * 0.62);
            d.rotation.y = side * Math.PI / 2;
            g.add(d);
        });
        const guns = def.guns || 2;
        for (let i = 0; i < guns; i++) {
            const x = (i - (guns - 1) / 2) * 0.45;
            g.add(cyl(0.06, 0.06, 1.5, metal, 8).translateX(x).translateY(fw * (def.hump ? 1.45 : 1.15)).translateZ(nose + L * 0.2));
        }
        const cz = nose + L * 0.47;
        let shield;
        if (def.canopy) {
            shield = mesh(loft([{z: cz - 0.8, w: 0.05, h: 0.05, y: fw * 0.95, n: 2, bot: 0.1}, {z: cz - 0.3, w: 0.4, h: 0.38, y: fw * 0.95, n: 2, bot: 0.1}, {z: cz + 0.6, w: 0.4, h: 0.38, y: fw * 0.95, n: 2, bot: 0.1}, {z: cz + 1.2, w: 0.1, h: 0.1, y: fw * 0.97, n: 2, bot: 0.1}], 16), glassMat());
        } else {
            shield = mesh(new T.PlaneGeometry(0.62, 0.28), glassMat(), 0, fw * 1.25, cz - 0.6);
            shield.rotation.x = -0.4;
        }
        g.add(shield);
        out.canopy = shield;
        const rim = (r, z) => {
            const m = new T.Mesh(new T.TorusGeometry(r, 0.06, 6, 16), black);
            m.rotation.x = Math.PI / 2;
            m.position.set(0, fw * 1.08, z);
            g.add(m);
        };
        rim(0.38, cz);
        if (def.seats === 2) rim(0.36, cz + 1.3);
        if (def.gunner) {
            const ring = new T.Mesh(new T.TorusGeometry(0.42, 0.05, 6, 18), metal);
            ring.rotation.x = Math.PI / 2;
            ring.position.set(0, fw * 1.1, cz + 1.3);
            g.add(ring);
            g.add(cyl(0.05, 0.05, 1.2, metal, 8).translateY(fw * 1.45).translateZ(cz + 1.9));
            g.add(mesh(new T.SphereGeometry(0.24, 10, 8), plain(0x5a3b22, 0.8, 0), 0, fw * 1.4, cz + 1.3));
        }
        out.helmetPos = [0, fw * 1.25, cz + 0.1];
        out.eye = [0, fw * 1.45, cz];
        out.tips = [[-T0.sp, T0.y, T0.z], [T0.sp, T0.y, T0.z]];
        out.tail = [0, 1.6, tz + 1.1];
    }


    D.buildPlaneModel = function (shape, color, planeId, opts = {}) {
        T = D.THREE;
        const out = {group: new T.Group(), props: [], spinners: [], burners: [], glows: [], ailerons: [], elevators: [], rudders: [], canopy: null, tips: null, tail: null, eye: null, helmetPos: null};
        if (shape === "jet") {
            if (planeId === "a10") buildA10(color, opts, out);
            else buildJet(JETS[planeId] || JETS.f16, color, opts, out);
        } else if (shape === "bomber") buildB2(color, opts, out);
        else if (shape === "prop") buildProp(PROPS[planeId] || PROPS.spitfire, color, opts, out);
        else buildBiplane(color, opts, out, planeId);
        if (D.shadows) out.group.traverse(o => {
            if (o.isMesh && !(o.material && o.material.isMeshBasicMaterial)) o.castShadow = o.receiveShadow = true;
        });
        return out;
    };

    D.resetModelCache = () => {
        for (const m of matCache.values()) m.dispose();
        matCache.clear();
        D.animPaints.length = 0;
        D.modelGen = (D.modelGen || 0) + 1;
    };
})();
