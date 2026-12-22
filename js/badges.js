// Level badges: a new crest every 20 levels, each with its own effect.
//   1-19 Cadet, 20 Bronze Wings, 40 Silver Laurel, 60 Gold Crown, 80 Storm Crest, 100 Galaxy.
// Level 100 also gets a galaxy banner on the leaderboard and the lobby name plate.
window.BitBadge = (function () {
    const TIERS = [
        {at: 1, name: "Cadet", effect: "", a: "#8fd3ff", b: "#2f7fd6", c: "#1b4f94", rim: "#d8eeff"},
        {at: 20, name: "Bronze Wings", effect: "Shine", a: "#f0b27a", b: "#b0652a", c: "#6b3412", rim: "#ffd9b0"},
        {at: 40, name: "Silver Laurel", effect: "Glow", a: "#ffffff", b: "#aab6c2", c: "#5a6774", rim: "#ffffff"},
        {at: 60, name: "Gold Crown", effect: "Sparkles", a: "#fff1a8", b: "#e6b422", c: "#8a5a00", rim: "#fff6c8"},
        {at: 80, name: "Storm Crest", effect: "Lightning", a: "#ff6b6b", b: "#c81e2a", c: "#5a0710", rim: "#cfe9ff"},
        {at: 100, name: "Galaxy", effect: "Galaxy banner", a: "#7a3cff", b: "#2a0a6e", c: "#05020f", rim: "#e9dcff"},
    ];
    let uid = 0;

    function tierOf(level) {
        const l = Math.max(1, Math.floor(Number(level) || 1));
        return l >= 100 ? 5 : Math.min(4, Math.floor(l / 20));
    }

    const SHIELD = "M60 14 L100 26 L100 74 Q100 102 60 120 Q20 102 20 74 L20 26 Z";

    function svg(level) {
        const t = tierOf(level), T = TIERS[t], id = "bb" + ++uid;
        const parts = [];
        // Behind the shield: wings, laurel, spikes.
        if (t >= 4) {
            let d = "";
            for (let i = 0; i < 14; i++) {
                const a = -Math.PI / 2 + (i / 14) * Math.PI * 2, r1 = 50, r2 = i % 2 ? 58 : 64;
                const a2 = a + Math.PI / 14;
                d += `M${60 + Math.cos(a - 0.12) * r1} ${67 + Math.sin(a - 0.12) * r1} L${60 + Math.cos(a) * r2} ${67 + Math.sin(a) * r2} L${60 + Math.cos(a2 - 0.1) * r1} ${67 + Math.sin(a2 - 0.1) * r1} Z `;
            }
            parts.push(`<path d="${d}" fill="url(#${id}r)" stroke="#1a2a3a" stroke-width="1.2" stroke-linejoin="round"/>`);
            parts.push(`<circle cx="60" cy="67" r="52" fill="none" stroke="url(#${id}r)" stroke-width="5"/>`);
        }
        if (t >= 1) {
            const wing = s => `<path transform="translate(60 0) scale(${s} 1)" d="M30 44 Q52 30 58 22 Q56 40 50 46 Q58 46 60 52 Q52 58 44 58 Q50 64 48 70 Q38 66 30 60 Z"
                fill="url(#${id}r)" stroke="#2a1a0a" stroke-width="1.4" stroke-linejoin="round"/>`;
            parts.push(wing(1), wing(-1));
        }
        if (t >= 2) {
            const leaf = (x, y, r) => `<ellipse cx="${x}" cy="${y}" rx="3.2" ry="7" transform="rotate(${r} ${x} ${y})" fill="#6fbf5a" stroke="#1f4a1a" stroke-width="0.8"/>`;
            const L = [];
            for (let i = 0; i < 6; i++) {
                const a = Math.PI * (0.62 + i * 0.07);
                L.push(leaf(60 + Math.cos(a) * 46, 70 + Math.sin(a) * 46, (a * 180) / Math.PI));
                L.push(leaf(60 - Math.cos(a) * 46, 70 + Math.sin(a) * 46, 180 - (a * 180) / Math.PI));
            }
            parts.push(L.join(""));
        }
        if (t >= 3) parts.push(`<path d="M38 22 L42 6 L50 16 L60 2 L70 16 L78 6 L82 22 Z" fill="url(#${id}r)" stroke="#5a3a00" stroke-width="1.4" stroke-linejoin="round"/>
            <circle cx="60" cy="9" r="3" fill="#ff3b6b"/><circle cx="42" cy="9" r="2.2" fill="#3bc8ff"/><circle cx="78" cy="9" r="2.2" fill="#3bc8ff"/>`);
        // The shield.
        parts.push(`<path d="${SHIELD}" fill="url(#${id}f)" stroke="#0c1222" stroke-width="2.5" stroke-linejoin="round"/>`);
        parts.push(`<path d="${SHIELD}" fill="none" stroke="${T.rim}" stroke-opacity=".6" stroke-width="3" transform="translate(60 67) scale(.88) translate(-60 -67)"/>`);
        if (t === 5) {
            // Galaxy: nebula clouds that slowly turn, and twinkling stars.
            parts.push(`<g clip-path="url(#${id}c)">
                <g><animateTransform attributeName="transform" type="rotate" from="0 60 67" to="360 60 67" dur="40s" repeatCount="indefinite"/>
                    <ellipse cx="44" cy="54" rx="30" ry="14" fill="#ff4fd8" opacity=".35"/><ellipse cx="76" cy="84" rx="28" ry="12" fill="#3bc8ff" opacity=".3"/>
                    <ellipse cx="62" cy="66" rx="14" ry="32" fill="#8a5cff" opacity=".35"/></g>
                ${[[34, 40], [82, 36], [48, 96], [76, 104], [30, 72], [90, 64], [58, 30], [66, 88], [40, 58], [86, 92]].map(([x, y], i) =>
                    `<circle cx="${x}" cy="${y}" r="${i % 3 ? 1 : 1.7}" fill="#fff"><animate attributeName="opacity" values="1;.2;1" dur="${1.4 + (i % 4) * 0.5}s" repeatCount="indefinite"/></circle>`).join("")}
            </g>`);
        }
        if (t === 3) parts.push([[30, 30], [92, 40], [26, 86], [96, 90], [60, 124]].map(([x, y], i) =>
            `<path d="M${x} ${y - 5} L${x + 1.5} ${y - 1.5} L${x + 5} ${y} L${x + 1.5} ${y + 1.5} L${x} ${y + 5} L${x - 1.5} ${y + 1.5} L${x - 5} ${y} L${x - 1.5} ${y - 1.5} Z" fill="#fff">
                <animate attributeName="opacity" values="0;1;0" dur="1.8s" begin="${i * 0.35}s" repeatCount="indefinite"/></path>`).join(""));
        if (t === 4) parts.push(`<path d="M64 20 L54 50 L64 50 L52 80" fill="none" stroke="#cfe9ff" stroke-width="2.5" stroke-linejoin="round" opacity="0">
            <animate attributeName="opacity" values="0;0;1;0;1;0;0" dur="3s" repeatCount="indefinite"/></path>`);
        if (t === 1) parts.push(`<g clip-path="url(#${id}c)"><rect x="-40" y="0" width="16" height="130" fill="#fff" opacity=".45" transform="skewX(-20)">
            <animate attributeName="x" values="-40;160" dur="2.8s" repeatCount="indefinite"/></rect></g>`);
        const lv = Math.max(1, Math.floor(Number(level) || 1));
        parts.push(`<text x="60" y="52" text-anchor="middle" font-size="13" font-weight="800" fill="#fff" opacity=".9" font-family="inherit">LV</text>
            <text x="60" y="${lv >= 100 ? 88 : 90}" text-anchor="middle" font-size="${lv >= 100 ? 34 : 40}" font-weight="900" fill="#fff" stroke="#0c1222" stroke-width="1.2" paint-order="stroke" font-family="inherit">${lv}</text>`);
        return `<svg viewBox="0 0 120 130" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <defs>
                <linearGradient id="${id}f" x1="0" y1="0" x2=".4" y2="1"><stop offset="0" stop-color="${T.a}"/><stop offset=".55" stop-color="${T.b}"/><stop offset="1" stop-color="${T.c}"/></linearGradient>
                <linearGradient id="${id}r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${t === 5 ? "#e9dcff" : T.rim}"/><stop offset="1" stop-color="${t === 5 ? "#6a4ab0" : T.b}"/></linearGradient>
                <clipPath id="${id}c"><path d="${SHIELD}"/></clipPath>
            </defs>${parts.join("")}</svg>`;
    }

    // A badge element: <span class="lvb t3">svg</span>. size in px.
    function html(level, size = 40) {
        const t = tierOf(level);
        return `<span class="lvb t${t}" style="--s: ${size}px" title="Level ${Math.floor(Number(level) || 1)} · ${TIERS[t].name}">${svg(level)}</span>`;
    }

    // A pilot's level: yours from your career, other people's from what they sent,
    // and bots get a steady made-up level from their name so they show a crest too.
    function botLevel(name) {
        let h = 7;
        for (const ch of String(name || "")) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
        const x = (h % 1000) / 1000;
        return Math.max(1, Math.min(100, Math.round(Math.pow(x, 1.6) * 99) + 1));
    }

    function levelOf(p) {
        if (!p) return 1;
        const own = window.BitProgress ? window.BitProgress.levelInfo().level : 1;
        const sent = p.pilotLevel || (p.loadout && p.loadout.pilotLevel) || (p.shopPlayer && p.shopPlayer.loadout && p.shopPlayer.loadout.pilotLevel);
        if (sent) return sent;
        if (p.isHuman || (window.BitFlightMode && window.BitFlightMode.state && window.BitFlightMode.state() && window.BitFlightMode.state().player === p)) return own;
        return botLevel(p.name);
    }

    const label = lv => `<span class="lvb-label t${tierOf(lv)}">Level ${Math.floor(lv)} · ${TIERS[tierOf(lv)].name}</span>`;

    // 2D: who shot you down, with their crest. Shown for a few seconds over the action.
    let card = null, hideAt = 0;
    function killCard(killer) {
        if (!killer || !document.body) return;
        const lv = levelOf(killer);
        if (!card) {
            card = document.createElement("div");
            card.className = "kill-card";
            document.body.appendChild(card);
        }
        const name = String(killer.name || "Pilot").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
        card.className = "kill-card show" + (tierOf(lv) === 5 ? " galaxy-banner" : "");
        card.innerHTML = `${html(lv, 64)}<div><small>Shot down by</small><b style="color: ${killer.color || "#fff"}">${name}</b>${label(lv)}</div>`;
        clearTimeout(hideAt);
        hideAt = setTimeout(() => card && card.classList.remove("show"), 3600);
    }

    return {html, svg, tierOf, tiers: TIERS, banner: level => tierOf(level) === 5, botLevel, levelOf, label, killCard};
})();
