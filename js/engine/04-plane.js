BitModules[4] = function (M, j, t) {
    "use strict";
    t.d(j, "a", function () {
        return I;
    });
    var L = t(2);

    // 2D jet, side view: nose cone, bubble canopy, swept fin, wing and tailplane, intake, nozzle.
    function J(M, j) {
        return (
            "data:image/svg+xml;base64," +
            btoa(`<svg width="36px" height="22px" viewBox="0 0 36 22" xmlns="http://www.w3.org/2000/svg">
        <path d="M24 9.7 L30.4 1.5 L33 1.5 L34.3 9.8 Z" fill="${M}" stroke="#000" stroke-width="0.9" stroke-linejoin="round"/>
        <path d="M30.4 1.5 L33 1.5 L33.4 4.2 L28.6 4.1 Z" fill="#000" fill-opacity="0.22"/>
        <path d="M27.2 11.9 L33 11.7 L35.4 8.9 L33.6 8.8 Z" fill="${M}" stroke="#000" stroke-width="0.8" stroke-linejoin="round"/>
        <path d="M0.8 12.7 C3 11.2 6 10.3 9.5 10 L27 9.4 Q32 9.5 34.6 10.4 L34.6 13.3 Q31 14.2 27 14.4 L12 14.8 Q6 14.7 3.5 13.6 Z" fill="${M}" stroke="#000" stroke-width="0.9" stroke-linejoin="round"/>
        <path d="M3.5 13.6 Q6 14.7 12 14.8 L27 14.4 Q31 14.2 34.6 13.3 L34.6 12.2 L4.2 12.6 Z" fill="#000" fill-opacity="0.2"/>
        <path d="M9.6 10.4 L27 9.8" stroke="#fff" stroke-opacity="0.4" stroke-width="0.6" stroke-linecap="round"/>
        <path d="M0.8 12.7 C2 11.8 3.2 11.3 4.6 11 L4.8 13.9 Q2.5 13.4 0.8 12.7 Z" fill="#000" fill-opacity="0.35"/>
        <path d="M11.5 14.7 L16.8 14.6 L16.4 16.1 L12.4 16.2 Z" fill="#2a2d31" stroke="#000" stroke-width="0.6" stroke-linejoin="round"/>
        <path d="M13 13.3 L23.8 12.8 L28.6 17.6 L23.4 17.8 Z" fill="${M}" stroke="#000" stroke-width="0.8" stroke-linejoin="round"/>
        <path d="M13 13.3 L23.8 12.8 L28.6 17.6 L23.4 17.8 Z" fill="#000" fill-opacity="0.18"/>
        <path d="M26.6 13.4 L32.6 13.1 L35 16.1 L32 16.2 Z" fill="${M}" stroke="#000" stroke-width="0.8" stroke-linejoin="round"/>
        <path d="M19 11.6 L26 11.3 M28.5 11.2 L33 11.1" stroke="#000" stroke-opacity="0.25" stroke-width="0.5"/>
        <path d="M7.8 10.3 C9.4 6.5 15.2 6.3 18.6 9.7 Z" fill="${j ? "#9fdcff" : "#46616e"}" stroke="#000" stroke-width="0.8" stroke-linejoin="round"/>
        <path d="M9.4 9.4 C10.4 7.6 12.6 7 14.2 7.3" stroke="#fff" stroke-opacity="0.75" stroke-width="0.7" fill="none" stroke-linecap="round"/>
        ${j ? '<circle cx="13.6" cy="8.6" r="1.6" fill="#8B572A" stroke="#000" stroke-width="0.5"/>' : ""}
        <path d="M34.6 10.6 L35.9 11 L35.9 12.8 L34.6 13.2 Z" fill="#3a3632" stroke="#000" stroke-width="0.5"/>
        <rect x="35.3" y="11.2" width="0.7" height="1.4" fill="#ff9d00"/>
    </svg>`)
        );
    }

    // 2D propeller plane, side view: spinner and spinning propeller, cowl, rounded fin, elliptical wing.
    function K(M, j) {
        return (
            "data:image/svg+xml;base64," +
            btoa(`<svg width="36px" height="22px" viewBox="0 0 36 22" xmlns="http://www.w3.org/2000/svg">
    <path d="M27 10 Q27.8 4.8 31 3.6 Q33.6 3.3 34 6 L34.3 11 Z" fill="${M}" stroke="#000" stroke-width="0.9" stroke-linejoin="round"/>
    <path d="M13.2 15 L12.2 18.6" stroke="#000" stroke-width="1"/>
    <circle cx="12" cy="19.4" r="1.7" fill="#2b2b2b" stroke="#000" stroke-width="0.5"/><circle cx="12" cy="19.4" r="0.7" fill="#c9c9c9"/>
    <path d="M4.2 10 Q6 8.2 10 8 L28 9.6 Q32.5 10.4 34.6 11.2 L34.3 12.4 Q31 13.4 27 13.6 L11 15.2 Q6 15.2 4.2 13.4 Z" fill="${M}" stroke="#000" stroke-width="0.9" stroke-linejoin="round"/>
    <path d="M4.2 13.4 Q6 15.2 11 15.2 L27 13.6 Q31 13.4 34.3 12.4 L34.4 11.6 L4.4 12.3 Z" fill="#000" fill-opacity="0.2"/>
    <path d="M10.5 8.6 L27.5 10" stroke="#fff" stroke-opacity="0.4" stroke-width="0.6" stroke-linecap="round"/>
    <path d="M4.2 10 Q6 8.2 8.8 8.1 L8.8 15.1 Q6 15.2 4.2 13.4 Z" fill="#2f3133"/>
    <path d="M9.3 9.6 L11.2 9.6 M9.3 10.8 L11.2 10.8" stroke="#1a1a1a" stroke-width="0.7" stroke-linecap="round"/>
    <path d="M28.2 11.6 L33.8 11.5 Q35 12.9 33.4 13.5 L29.6 13.2 Z" fill="${M}" stroke="#000" stroke-width="0.8" stroke-linejoin="round"/>
    <path d="M10.6 13.3 Q16 12.4 22.8 12.9 Q21.8 16.8 16.2 17.5 Q12 17.3 10.6 13.3 Z" fill="${M}" stroke="#000" stroke-width="0.8" stroke-linejoin="round"/>
    <path d="M10.6 13.3 Q16 12.4 22.8 12.9 Q21.8 16.8 16.2 17.5 Q12 17.3 10.6 13.3 Z" fill="#000" fill-opacity="0.18"/>
    <path d="M13.4 8.3 C14.5 4.8 19.4 4.7 21 8.8 Z" fill="${j ? "#9fdcff" : "#46616e"}" stroke="#000" stroke-width="0.8" stroke-linejoin="round"/>
    <path d="M14.6 7.6 C15.2 6.3 16.6 5.8 17.6 5.9" stroke="#fff" stroke-opacity="0.75" stroke-width="0.6" fill="none" stroke-linecap="round"/>
    ${j ? '<circle cx="17" cy="7.1" r="1.6" fill="#8B572A" stroke="#000" stroke-width="0.5"/>' : ""}
    <ellipse cx="2.6" cy="11.7" rx="0.9" ry="9.2" fill="#9aa0a6" fill-opacity="0.35"/>
    <path d="M2.6 2.8 L2.6 20.6" stroke="#5a5f64" stroke-opacity="0.85" stroke-width="0.8" stroke-linecap="round"/>
    <path d="M4.4 10.1 Q1.4 11.7 4.4 13.3 Z" fill="#cfd3d6" stroke="#000" stroke-width="0.6" stroke-linejoin="round"/>
</svg>`)
        );
    }

    function B(M, j) {
        return (
            "data:image/svg+xml;base64," +
            btoa(`<svg width="36px" height="22px" viewBox="0 0 36 22" xmlns="http://www.w3.org/2000/svg">
    <path d="M1 13 Q5 10.3 9.5 9.6 Q12.5 6.6 16.5 7.4 Q20.5 8.2 23.5 9.9 L35 12.4 L33.5 13.9 Q19 15.6 6 14.9 Z" fill="${M}" stroke="#000" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M1 13 Q6 14.8 6 14.9 Q19 15.6 33.5 13.9 L35 12.4 Q20 14.2 1 13 Z" fill="#000" fill-opacity="0.3"/>
    <path d="M10.2 9.4 Q12.6 7.2 15.4 7.5 L14.8 9 Z" fill="${j ? "#9fdcff" : "#46616e"}" stroke="#000" stroke-width="0.8"/>
    <path d="M19.5 8.6 Q22.5 8.6 25 10.4" fill="none" stroke="#000" stroke-width="0.9"/>
    <path d="M26.5 11.1 L31.5 12.1" stroke="#1d1f22" stroke-width="1.4" stroke-linecap="round"/>
    <path d="M7 12.6 L30 13.2" stroke="#000" stroke-opacity="0.25"/>
</svg>`)
        );
    }

    const BODY = {
        jet: {d: "M0.8 12.7 C3 11.2 6 10.3 9.5 10 L27 9.4 Q32 9.5 34.6 10.4 L34.6 13.3 Q31 14.2 27 14.4 L12 14.8 Q6 14.7 3.5 13.6 Z", nose: [6.5, 13.2]},
        prop: {d: "M4.2 10 Q6 8.2 10 8 L28 9.6 Q32.5 10.4 34.6 11.2 L34.3 12.4 Q31 13.4 27 13.6 L11 15.2 Q6 15.2 4.2 13.4 Z", nose: [9, 13.2]},
        bomber: {d: "M1 13 Q5 10.3 9.5 9.6 Q12.5 6.6 16.5 7.4 Q20.5 8.2 23.5 9.9 L35 12.4 L33.5 13.9 Q19 15.6 6 14.9 Z", nose: [3.5, 13.3]},
        "": {d: "M7,6 C9.6,6 12.1,6 14.5,6 C16.3,8.4 19,8.8 21,6 C24.1,9 26.9,8.4 29.4,4.1 C30.8,0.1 35,1.4 35,4.1 L35,9.5 C27.2,13.6 18.3,15.4 14.5,16 C12,16.2 9.5,15.9 7,15 L7,6 Z", nose: [8, 11.5]},
    };
    const PATTERNS = {
        camo: `<pattern id="pt" width="10" height="8" patternUnits="userSpaceOnUse">
            <path d="M0 2 Q2 0 4 1 Q6 3 4 4 Q2 5 0 4Z" fill="#000" opacity=".3"/>
            <path d="M5 5 Q7 4 9 5.5 Q8 8 6 7.5 Q4 7 5 5Z" fill="#fff" opacity=".2"/>
            <path d="M6 .5 Q8 0 9.5 1.5 Q8 3 6.5 2.5Z" fill="#000" opacity=".22"/></pattern>`,
        tiger: `<pattern id="pt" width="4.5" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(25)">
            <rect width="1.6" height="10" fill="#000" opacity=".6"/></pattern>`,
        checkers: `<pattern id="pt" width="4" height="4" patternUnits="userSpaceOnUse">
            <rect width="2" height="2" fill="#000" opacity=".4"/><rect x="2" y="2" width="2" height="2" fill="#000" opacity=".4"/>
            <rect x="2" width="2" height="2" fill="#fff" opacity=".3"/><rect y="2" width="2" height="2" fill="#fff" opacity=".3"/></pattern>`,
        digital: `<pattern id="pt" width="6" height="6" patternUnits="userSpaceOnUse">
            <rect width="2" height="1" fill="#000" opacity=".35"/><rect x="1" y="1" width="2" height="1" fill="#000" opacity=".35"/>
            <rect x="3" y="3" width="2" height="2" fill="#fff" opacity=".22"/><rect x="4" y="2" width="1" height="1" fill="#fff" opacity=".22"/>
            <rect x="0" y="4" width="1" height="2" fill="#000" opacity=".25"/><rect x="5" y="5" width="1" height="1" fill="#000" opacity=".35"/></pattern>`,
        zebra: `<pattern id="pt" width="5" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(-15)">
            <path d="M0 0 Q2.2 2.5 .8 5 Q-.4 7.5 1.4 10 L2.6 10 Q1 7.5 2.2 5 Q3.4 2.5 1.4 0Z" fill="#111" opacity=".8"/></pattern>`,
        dots: `<pattern id="pt" width="3" height="3" patternUnits="userSpaceOnUse">
            <circle cx="1.5" cy="1.5" r=".7" fill="#fff" opacity=".55"/></pattern>`,
        racing: `<pattern id="pt" width="40" height="22" patternUnits="userSpaceOnUse">
            <rect y="9.4" width="40" height="1" fill="#fff" opacity=".9"/><rect y="11.2" width="40" height="1" fill="#fff" opacity=".9"/></pattern>`,
        splinter: `<pattern id="pt" width="9" height="7" patternUnits="userSpaceOnUse">
            <path d="M0 0 L4 1 L2 3Z M5 4 L9 2 L8 6Z" fill="#000" opacity=".35"/><path d="M3 4 L6 7 L1 6Z M6 0 L9 1 L6 2Z" fill="#fff" opacity=".2"/></pattern>`,
        lightning: `<pattern id="pt" width="8" height="12" patternUnits="userSpaceOnUse">
            <path d="M3 0 L1.5 4 L3.5 4 L2 8.5 L5.5 3.4 L3.5 3.4 L5 0Z" fill="#ffd23f" stroke="#7a5a00" stroke-width=".2"/></pattern>`,
        hexgrid: `<pattern id="pt" width="3" height="5.2" patternUnits="userSpaceOnUse">
            <path d="M1.5 0 L3 .87 L3 2.6 L1.5 3.46 L0 2.6 L0 .87Z M1.5 3.46 L1.5 5.2" fill="none" stroke="#2bffe5" stroke-width=".22" opacity=".85"/></pattern>`,
    };
    const DECALS = {
        shark: `<path d="M0 0 L6.5 -1.3 L5.5 1.7 Z" fill="#b3001b" stroke="#000" stroke-width=".4"/>
            <path d="M.7 -.1 l.75 .9 l.75 -1 l.75 .9 l.75 -1 l.75 .9 l.75 -1" fill="none" stroke="#fff" stroke-width=".55"/>
            <path d="M1 .9 l.8 -.7 l.8 .6 l.8 -.7 l.8 .6" fill="none" stroke="#fff" stroke-width=".5"/>
            <circle cx="4.2" cy="-2.7" r=".9" fill="#000"/><circle cx="4.4" cy="-2.9" r=".3" fill="#fff"/>`,
        flames: `<path d="M0 0 C3 -2.4 5 -.6 8.5 -2.8 C7 -.6 10.5 -.2 14 -1.6 C11 1.2 6 1.8 0 1.6 Z" fill="#ff5a00"/>
            <path d="M.5 .3 C3 -1.2 4.5 0 7 -1.2 C6 .2 8.5 .4 10.5 -.3 C8 1 5 1.2 .5 1.2 Z" fill="#ffd23f"/>`,
    };
    const PATTERN_NAMES = ["camo", "tiger", "checkers", "shark", "flames", "digital", "zebra", "dots", "racing", "splinter", "lightning", "hexgrid"];

    function withPattern(uri, skin, pat) {
        const body = BODY[skin] || BODY[""];
        if (!PATTERN_NAMES.includes(pat)) return uri;
        let svg = atob(uri.split(",")[1]);
        const clip = `<clipPath id="bd"><path d="${body.d}"/></clipPath>`;
        const art = PATTERNS[pat]
            ? `<path d="${body.d}" fill="url(#pt)" clip-path="url(#bd)"/>`
            : `<g clip-path="url(#bd)"><g transform="translate(${body.nose[0]} ${body.nose[1]})">${DECALS[pat]}</g></g>`;
        svg = svg.replace(/(<svg[^>]*>)/, `$1<defs>${clip}${PATTERNS[pat] || ""}</defs>`);
        let at = -1;
        if (skin) {
            const k = svg.indexOf(`d="${body.d}"`, svg.indexOf("</defs>"));
            if (k >= 0) at = svg.indexOf("/>", k) + 2;
        } else {
            const k = svg.indexOf('id="Path-2"');
            if (k >= 0) at = svg.indexOf("</path>", k) + 7;
        }
        svg = at > 0 ? svg.slice(0, at) + art + svg.slice(at) : svg.replace("</svg>", art + "</svg>");
        return "data:image/svg+xml;base64," + btoa(svg);
    }

    function special(color) {
        return window.BitCatalog && window.BitCatalog.special ? window.BitCatalog.special(color) : null;
    }

    // Adds defs and art right on top of the plane's body (under the wings and cockpit).
    function inject(uri, skin, defs, art) {
        const body = BODY[skin] || BODY[""];
        let svg = atob(uri.split(",")[1]);
        if (defs) svg = svg.replace(/(<svg[^>]*>)/, `$1<defs>${defs}</defs>`);
        let at = -1;
        const from = Math.max(0, svg.lastIndexOf("</defs>"));
        if (skin) {
            const k = svg.indexOf(`d="${body.d}"`, from);
            if (k >= 0) at = svg.indexOf("/>", k) + 2;
        } else {
            const k = svg.indexOf('id="Path-2"', from);
            if (k >= 0) at = svg.indexOf("</path>", k) + 7;
        }
        svg = at > 0 ? svg.slice(0, at) + art + svg.slice(at) : svg.replace("</svg>", art + "</svg>");
        return "data:image/svg+xml;base64," + btoa(svg);
    }
    let svgId = 0;

    // Animated paints: the body color loops through the paint's colors.
    function withAnim(uri, skin, sp) {
        const body = BODY[skin] || BODY[""];
        const cols = sp.colors.concat(sp.colors[0]).join(";"), dur = (sp.colors.length / (sp.speed || 1)).toFixed(2);
        return inject(uri, skin, "", `<path d="${body.d}" fill="${sp.colors[0]}" opacity="${sp.finish === "both" ? ".7" : ".92"}"><animate attributeName="fill" values="${cols}" dur="${dur}s" repeatCount="indefinite"/></path>
            <path d="${body.d}" fill="#fff" opacity="0"><animate attributeName="opacity" values="0;.28;0" dur="${(dur / 2).toFixed(2)}s" repeatCount="indefinite"/></path>`);
    }

    // Chrome paints: a mirror finish with a shine that sweeps along the body.
    function withChrome(uri, skin, sheenX) {
        const body = BODY[skin] || BODY[""], id = "c" + ++svgId;
        const defs = `<clipPath id="${id}b"><path d="${body.d}"/></clipPath>
            <linearGradient id="${id}m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset=".38" stop-color="#fff" stop-opacity=".1"/>
            <stop offset=".5" stop-color="#000" stop-opacity=".45"/><stop offset=".62" stop-color="#fff" stop-opacity=".25"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></linearGradient>
            <linearGradient id="${id}s" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`;
        return inject(uri, skin, defs, `<g clip-path="url(#${id}b)"><path d="${body.d}" fill="url(#${id}m)"/>
            ${sheenX === undefined ? `<rect x="-8" y="0" width="5" height="22" fill="url(#${id}s)" transform="skewX(-20)"><animate attributeName="x" values="-8;44" dur="2.2s" repeatCount="indefinite"/></rect>`
                : `<rect x="${sheenX.toFixed(2)}" y="0" width="8" height="22" fill="url(#${id}s)" transform="skewX(-20)"/><rect x="${(sheenX + 9).toFixed(2)}" y="0" width="2.5" height="22" fill="url(#${id}s)" transform="skewX(-20)"/>`}</g>`);
    }

    // Admin paints: a pattern pressed into the chrome.
    const MOTIFS = {
        circuit: c => `<pattern id="ID" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0 3 H2 V1 H6 M3 6 V4.4 H6 M4.5 1 V2.6" fill="none" stroke="${c}" stroke-width=".38"/>
            <circle cx="2" cy="1" r=".55" fill="${c}"/><circle cx="3" cy="4.4" r=".55" fill="${c}"/></pattern>`,
        hex: c => `<pattern id="ID" width="3" height="5.2" patternUnits="userSpaceOnUse"><path d="M1.5 0 L3 .87 L3 2.6 L1.5 3.47 L0 2.6 L0 .87 Z M1.5 3.47 L1.5 5.2" fill="none" stroke="${c}" stroke-width=".3"/></pattern>`,
        scales: c => `<pattern id="ID" width="3" height="2.2" patternUnits="userSpaceOnUse"><path d="M0 2.2 A1.5 1.5 0 0 1 3 2.2 M-1.5 1.1 A1.5 1.5 0 0 1 1.5 1.1 M1.5 1.1 A1.5 1.5 0 0 1 4.5 1.1" fill="none" stroke="${c}" stroke-width=".32"/></pattern>`,
        damascus: c => `<pattern id="ID" width="12" height="2.4" patternUnits="userSpaceOnUse"><path d="M0 .8 Q3 -.2 6 .8 T12 .8 M0 2 Q3 1.2 6 2 T12 2" fill="none" stroke="${c}" stroke-width=".35" opacity=".8"/></pattern>`,
        shards: c => `<pattern id="ID" width="8" height="6" patternUnits="userSpaceOnUse"><path d="M0 0 L3 2 L8 1 M3 2 L2 6 M3 2 L6 5 L8 1 M6 5 L8 6 M0 4 L2 6" fill="none" stroke="${c}" stroke-width=".3"/></pattern>`,
    };
    function withMotif(uri, skin, sp) {
        if (!sp.motif || !MOTIFS[sp.motif]) return uri;
        const body = BODY[skin] || BODY[""], id = "m" + ++svgId;
        return inject(uri, skin, `<clipPath id="${id}b"><path d="${body.d}"/></clipPath>${MOTIFS[sp.motif](sp.motifColor || "#fff").replace('id="ID"', `id="${id}p"`)}`,
            `<g clip-path="url(#${id}b)"><rect x="0" y="0" width="36" height="22" fill="url(#${id}p)" opacity=".9"/></g>`);
    }

    // Galaxy paint: a night sky with a nebula. In flight the stars stay fixed in space (see galaxySprite).
    function withGalaxy(uri, skin, stars = true) {
        const body = BODY[skin] || BODY[""], id = "g" + ++svgId;
        let dots = "", seed = 7;
        const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
        if (stars) for (let i = 0; i < 40; i++) dots += `<circle cx="${(rnd() * 36).toFixed(1)}" cy="${(rnd() * 22).toFixed(1)}" r="${(rnd() < 0.15 ? 0.45 : 0.22).toFixed(2)}" fill="#fff" opacity="${(0.5 + rnd() * 0.5).toFixed(2)}"/>`;
        return inject(uri, skin, `<clipPath id="${id}b"><path d="${body.d}"/></clipPath>
            <radialGradient id="${id}n1"><stop offset="0" stop-color="#ff4fd8" stop-opacity=".55"/><stop offset="1" stop-color="#ff4fd8" stop-opacity="0"/></radialGradient>
            <radialGradient id="${id}n2"><stop offset="0" stop-color="#3bc8ff" stop-opacity=".45"/><stop offset="1" stop-color="#3bc8ff" stop-opacity="0"/></radialGradient>`,
            `<g clip-path="url(#${id}b)"><ellipse cx="14" cy="11" rx="9" ry="4" fill="url(#${id}n1)"/><ellipse cx="25" cy="12" rx="8" ry="3.5" fill="url(#${id}n2)"/>${dots}</g>`);
    }

    function P(M, j = !0, t, pat) {
        const sp = special(M);
        if (!sp) return P0(M, j, t, pat);
        const base = withMotif(P0(M, j, t, pat), t || "", sp);
        if (sp.finish === "galaxy") return withGalaxy(base, t || "");
        if (sp.finish === "chrome") return withChrome(base, t || "");
        if (sp.finish === "anim") return withAnim(base, t || "", sp);
        if (sp.finish === "both") return withAnim(withChrome(base, t || ""), t || "", sp);
        return base;
    }

    function P0(M, j = !0, t, pat) {
        if (pat) return withPattern(P0(M, j, t), t || "", pat);
        if ("bomber" === t) return B(M, j);
        if ("jet" === t) return J(M, j);
        if ("prop" === t) return K(M, j);
        return (
            "data:image/svg+xml;base64," +
            btoa(
                `<?xml version="1.0" encoding="UTF-8"?>\n<svg width="36px" height="22px" viewBox="0 0 36 22" version="1.1" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">\n    <g id="plane" stroke="none" stroke-width="1" fill="none" fill-rule="evenodd">\n        <path d="M9,20 L6.5,14.837989" id="Line-5" stroke="#000000" stroke-linecap="square"></path>\n        <path d="M9,20 L12.5,15" id="Line-6" stroke="#000000" stroke-linecap="square"></path>\n        <path d="M1,10.6473106 L5.5,10.6473106" id="Line-2" stroke="#000000" stroke-width="1.5" stroke-linecap="square"></path>\n        <path d="M1.5,1.5 L1.5,19.5" id="Line-3" stroke="#616161" opacity="0.897600446" stroke-linecap="square"></path>\n        ${j ? '<circle id="Oval" stroke="#000000" fill="#8B572A" cx="18" cy="6" r="3"></circle>' : ""}\n        <circle id="Oval" stroke="#000000" fill="#D8D8D8" cx="9" cy="19" r="2"></circle>\n        <path d="M7,6 C9.64828465,6 12.1482847,6 14.5,6 C16.3325123,8.43421188 19,8.78938418 21,6 C24.1271127,9 26.9158998,8.38196373 29.3663615,4.1458912 C30.796177,0.0888319406 35,1.37620196 35,4.1458912 L35,9.52014093 C27.1897306,13.6293783 18.3448695,15.3528534 14.4693514,16 C11.9889294,16.2076026 9.49914561,15.8742692 7,15 L7,6 Z" id="Path-2" stroke="#000000" fill="${M}"></path>\n        <path d="M15.5,13.5 L11.5,2.57605962" id="Line-4" stroke="#000000" stroke-width="1.5" stroke-linecap="square"></path>\n        <path d="M11.5,13.5 L7.5,2.57605962" id="Line-4" stroke="#000000" stroke-width="1.5" stroke-linecap="square"></path>\n        <path d="M7,6 L4.04141777,6 C2.65286074,8.33959901 2.65286074,12.4359008 4.04141777,15 L7,15 L7,6 Z" id="Path-3" stroke="#000000" fill="#3ED53E"></path>\n        <rect id="Rectangle" stroke="#000000" fill="#F5A623" x="4.5" y="0.5" width="10" height="2" rx="1"></rect>\n        <rect id="Rectangle" stroke-opacity="0.5" stroke="#000000" fill="#F5A623" x="28.5" y="7.5" width="6" height="2" rx="1"></rect>\n        <rect id="Rectangle" stroke-opacity="0.5019941" stroke="#000000" fill="#C28219" x="8.5" y="12.5" width="10" height="2" rx="1"></rect>\n        <polygon id="Path-4" fill-opacity="0.545891608" fill="#FFFFFF" points="7 9.63371095 7 7.5 3.46379584 7.5 3 9.63371095"></polygon>\n    </g>\n</svg>`,
            )
        );
    }

    // In flight, sprites are pictures copied to a canvas once, so SVG animation would freeze.
    // Chrome and animated paints get a set of pre-drawn frames that play by the clock instead.
    const mix = (a, b, f) => {
        const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
        const x = p(a), y = p(b);
        return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * f).toString(16).padStart(2, "0")).join("");
    };
    const animCache = new Map();

    function animatedSprite(M, j, t, pat, sp) {
        const key = [M, j ? 1 : 0, t || "", pat || ""].join("|");
        if (animCache.has(key)) return animCache.get(key);
        if (sp.finish === "galaxy") return galaxySprite(key, M, j, t, pat);
        let uris, period;
        const sk = t || "";
        // The shine crosses the plane, then a short pause before the next pass.
        const sheen = f => (f < 0.75 ? -8 + (52 * f) / 0.7 : -20);
        if (sp.finish === "anim" || sp.finish === "both") {
            const c = sp.colors, per = 6, n = c.length * per;
            period = c.length / (sp.speed || 1);
            const passes = Math.max(1, Math.round(period / 2.6));
            uris = Array.from({length: n}, (_, k) => {
                const i = Math.floor(k / per), f = (k % per) / per, s = f * f * (3 - 2 * f);
                const u = withMotif(P0(mix(c[i], c[(i + 1) % c.length], s), j, t, pat), sk, sp);
                return sp.finish === "both" ? withChrome(u, sk, sheen(((k / n) * passes) % 1)) : u;
            });
        } else {
            period = 2.6;
            const n = 20;
            uris = Array.from({length: n}, (_, k) => withChrome(withMotif(P0(M, j, t, pat), sk, sp), sk, sheen(k / n)));
        }
        const frames = uris.map(u => new L.a(u, 36, 22));
        const first = frames[0];
        const s = {
            width: first.width, height: first.height, scale: first.scale, dpr: first.dpr, frames, period, animated: true,
            get canvas() {
                const x = (performance.now() / 1000 / period) % 1;
                return frames[Math.min(frames.length - 1, Math.floor(x * frames.length))].canvas;
            },
            drawMiddle(ctx) {
                ctx.drawImage(this.canvas, -this.width / 2, -this.height / 2, this.width, this.height);
            },
            draw(ctx) {
                ctx.drawImage(this.canvas, 0, 0, this.width, this.height);
            },
        };
        animCache.set(key, s);
        return s;
    }

    // Galaxy: the plane is a window into space. Stars are drawn in screen space, so they stay put
    // while the plane turns and flies across them.
    let starTile = null;
    function stars() {
        if (starTile) return starTile;
        // 256 css px of sky, drawn at 2x for sharp stars.
        const c = document.createElement("canvas"), S = 512;
        c.width = c.height = S;
        const g = c.getContext("2d");
        g.fillStyle = "#06021a";
        g.fillRect(0, 0, S, S);
        let seed = 11;
        const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
        const cols = ["rgba(255,79,216,.8)", "rgba(59,200,255,.7)", "rgba(138,92,255,.85)", "rgba(122,60,255,.75)", "rgba(255,120,200,.65)"];
        for (let i = 0; i < 26; i++) {
            const x = rnd() * S, y = rnd() * S, r = 30 + rnd() * 70, col = cols[i % cols.length];
            for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
                const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
                gr.addColorStop(0, col);
                gr.addColorStop(1, "rgba(0,0,0,0)");
                g.fillStyle = gr;
                g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
            }
        }
        for (let i = 0; i < 3600; i++) {
            const big = rnd() < 0.06;
            g.fillStyle = `rgba(255,255,255,${0.55 + rnd() * 0.45})`;
            g.beginPath();
            g.arc(rnd() * S, rnd() * S, big ? 1.9 : 0.6 + rnd() * 0.7, 0, 7);
            g.fill();
        }
        return (starTile = c);
    }

    function galaxySprite(key, M, j, t, pat) {
        const sk = t || "", body = BODY[sk] || BODY[""];
        const base = new L.a(withGalaxy(P0(M, j, t, pat), sk, false), 36, 22);
        const mask = new L.a("data:image/svg+xml;base64," + btoa(`<svg xmlns="http://www.w3.org/2000/svg" width="36" height="22" viewBox="0 0 36 22"><path d="${body.d}" fill="#fff"/></svg>`), 36, 22);
        const tmp = document.createElement("canvas");
        tmp.width = base.canvas.width;
        tmp.height = base.canvas.height;
        const tc = tmp.getContext("2d");
        let pattern = null, sky = null;
        // Where the sky shows: every dark-painted pixel (body, wings and tail), not the canopy or pilot.
        function skyMask() {
            if (sky) return sky;
            const g = base.canvas.getContext("2d", {willReadFrequently: true}), W = base.canvas.width, H = base.canvas.height;
            const d = g.getImageData(0, 0, W, H);
            let any = 0;
            for (let i = 0; i < d.data.length; i += 4) {
                const r = d.data[i], gg = d.data[i + 1], b = d.data[i + 2], a = d.data[i + 3];
                const dark = a > 0 && r < 60 && gg < 50 && b < 80 && b > 14 && b > r; // not the black outlines
                any += a > 0;
                d.data[i] = d.data[i + 1] = d.data[i + 2] = 255;
                d.data[i + 3] = dark ? a : 0;
            }
            if (!any) return null; // not loaded yet
            sky = document.createElement("canvas");
            sky.width = W;
            sky.height = H;
            sky.getContext("2d").putImageData(d, 0, 0);
            return sky;
        }
        const s = {
            width: base.width, height: base.height, scale: base.scale, dpr: base.dpr, galaxy: true, frames: [base],
            get canvas() {
                return base.canvas;
            },
            drawMiddle(ctx) {
                const w = this.width, h = this.height;
                ctx.drawImage(base.canvas, -w / 2, -h / 2, w, h);
                if (!ctx.getTransform) return;
                const m = ctx.getTransform();
                tc.setTransform(1, 0, 0, 1, 0, 0);
                tc.globalCompositeOperation = "copy";
                tc.drawImage(skyMask() || mask.canvas, 0, 0);
                tc.globalCompositeOperation = "source-in";
                if (!pattern) pattern = tc.createPattern(stars(), "repeat");
                // Fill it with sky that ignores the plane's own turn and position: the stars stay
                // where they are on screen while the plane rotates and moves across them.
                const k = Math.hypot(m.a, m.b) || 1, ang = Math.atan2(m.b, m.a), flip = m.a * m.d - m.b * m.c < 0 ? -1 : 1;
                tc.setTransform(1, 0, 0, 1, 0, 0);
                tc.scale(tmp.width / w, tmp.height / h);
                tc.translate(w / 2, h / 2);
                tc.scale(1, flip);
                tc.rotate(-ang * flip);
                tc.translate(-m.e / k, -m.f / k);
                pattern.setTransform && pattern.setTransform(new DOMMatrix().scale(0.5));
                tc.fillStyle = pattern;
                tc.fillRect(m.e / k - 60, m.f / k - 60, 120, 120);
                tc.setTransform(1, 0, 0, 1, 0, 0);
                tc.globalCompositeOperation = "source-over";
                ctx.drawImage(tmp, -w / 2, -h / 2, w, h);
            },
            draw(ctx) {
                ctx.save();
                ctx.translate(this.width / 2, this.height / 2);
                this.drawMiddle(ctx);
                ctx.restore();
            },
        };
        animCache.set(key, s);
        return s;
    }

    function N(M, j = !0, t, pat) {
        const sp = special(M);
        const i = sp ? animatedSprite(M, j, t, pat, sp) : new L.a(P(M, j, t, pat), 36, 22);
        return ((i.planeKey = [M, j ? 1 : 0, t || "", pat || ""]), i);
    }
    window.bitPlaneImage = P;
    window.bitPlanePatterns = PATTERN_NAMES;
    var i = t(13),
        u = t(1),
        e = t(0);
    class I extends i.a {
        constructor(M) {
            (super(N(M), Object(e.s)(0, -1), Object(e.s)(0, -1)),
                (this.lastSmoke = 0),
                (this.elevator = 0),
                (this.thrust = 0),
                (this.landed = !1),
                (this.life = u.h),
                (this.missiles = u.i),
                (this.maxMissiles = u.i),
                (this.ammo = 0),
                (this.maxAmmo = 0),
                (this.gunReloading = !1),
                (this.missileReloading = !1),
                (this.color = "black"),
                (this.color = M),
                (this.thrust = 0),
                (this.radius = 20),
                (this.circles = [
                    {
                        v: Object(e.s)(-12, -9),
                        r: 2,
                    },
                    {
                        v: Object(e.s)(-8, -9),
                        r: 2,
                    },
                    {
                        v: Object(e.s)(-5, -9),
                        r: 2,
                    },
                    {
                        v: Object(e.s)(-10, 0),
                        r: 5,
                    },
                    {
                        v: Object(e.s)(-5, 0),
                        r: 5,
                    },
                    {
                        v: Object(e.s)(0, 0),
                        r: 4.5,
                    },
                    {
                        v: Object(e.s)(0, -5),
                        r: 3,
                    },
                    {
                        v: Object(e.s)(6, 0),
                        r: 3.5,
                    },
                    {
                        v: Object(e.s)(10, -1),
                        r: 3.5,
                    },
                    {
                        v: Object(e.s)(15, -2),
                        r: 3,
                    },
                    {
                        v: Object(e.s)(14, -5),
                        r: 4,
                    },
                    {
                        v: Object(e.s)(-9, 8),
                        r: 2.5,
                    },
                ]));
        }
        get player() {
            return this._player;
        }
        set player(M) {
            ((this._player = M), (this.team = null == M ? void 0 : M.team));
        }
        catapultPilot() {
            ((this._player = void 0),
                (this.thrust = 0),
                (this.elevator = 0),
                (this.sprite = N(this.color, !1, this.skin, this.pattern)));
        }
        setSkin(M, j, pat) {
            ((this.color = M), (this.skin = j), (this.pattern = pat || ""), (this.sprite = N(M, !0, j, pat)));
        }
    }
};
