// Activity mode picker: a grid of mode cards with a details panel and Accept.
(function () {
    const CARDS = [
        {id: "flightmode", name: "3D Flight Mode", sub: "Team battle · bots", tag: "BETA", art: "flight", bots: true,
            text: "Fly over real terrain in full 3D. Blue team against red, with guns, missiles and flares. First team to the goal wins.", three: true},
        {id: "flightrace", name: "3D Ring Race", sub: "Time trial · solo", tag: "BETA", art: "race",
            text: "Fly through 12 rings as fast as you can. Follow the yellow ring and its light beam, and beat your best time.", three: true},
        {id: "flightsurvival", name: "3D Survival", sub: "Endless waves · solo", tag: "NEW", art: "survival", three: true, bots: true,
            text: "Waves of enemy planes, each one bigger and sharper than the last. You have 3 lives. Clearing a wave pays credits. How far can you get?"},
        {id: "flightfree", name: "3D Free Flight", sub: "No enemies · explore", tag: "NEW", art: "free", three: true,
            text: "Just you and the sky. Explore any map at your own pace, with no enemies and no timer. Press P for photo mode and save pictures."},
        {id: "combat", name: "Combat Mode", sub: "Free-for-all · bots", tag: "CLASSIC", art: "combat",
            text: "The classic BitPlanes dogfight. Shoot down bots, earn credits and climb the levels."},
        {id: "multiplayer", name: "Online Multiplayer", sub: "Up to 10 players", tag: "ONLINE", art: "multi",
            text: "Real players online in 10 minute sessions. Finish in the top 5 for extra rewards."},
        {id: "flightonline", name: "3D Flight Mode Online", sub: "Up to 10 pilots · live", tag: "NEW!", art: "online", featured: true, three: true,
            text: "Real pilots in one shared 3D sky. Free-for-all with no time limit: jump in, fly with friends, shoot each other down, leave whenever you like."},
    ];

    let el = null, pick = null;

    function plane() {
        const shop = window.BitMarket;
        if (!shop || !window.bitPlaneImage) return "";
        const p = shop.selected();
        return window.bitPlaneImage(shop.colorOf(p), true, p.skin, shop.patternOf(p));
    }

    function art(kind) {
        const sky = {
            flight: ["#2f6fd0", "#bfe0ff"], race: ["#2a2f7a", "#ff9a52"], combat: ["#5a1414", "#ff7a3a"],
            multi: ["#2b1b5e", "#8a5cff"], online: ["#0c4f5c", "#3fe0c8"], survival: ["#2a0a2e", "#c2185b"], free: ["#7fc8ff", "#fff1c8"],
        }[kind];
        let fg = "";
        if (kind === "flight") fg = `<polygon points="0,120 40,62 70,96 108,40 150,98 180,70 220,120" fill="#3d4f6b"/>
            <polygon points="100,48 108,40 116,50 110,47 104,52" fill="#fff"/><polygon points="34,70 40,62 47,72 40,68" fill="#fff"/>
            <rect y="104" width="220" height="16" fill="#2c3b52"/>`;
        else if (kind === "race") fg = [0, 1, 2, 3].map(i => `<ellipse cx="${150 - i * 26}" cy="${62 - i * 4}" rx="${30 - i * 6}" ry="${36 - i * 7}" fill="none" stroke="#ffd23f" stroke-width="${6 - i}" opacity="${1 - i * 0.18}"/>`).join("")
            + `<polygon points="0,120 60,92 120,108 220,84 220,120" fill="#1e2450"/>`;
        else if (kind === "combat") fg = `<circle cx="160" cy="44" r="18" fill="#ffb347" opacity=".9"/><circle cx="172" cy="52" r="12" fill="#ffd27a"/>
            <circle cx="150" cy="58" r="14" fill="#555" opacity=".6"/>
            <line x1="20" y1="90" x2="130" y2="50" stroke="#ffe27a" stroke-width="2" stroke-dasharray="8 6"/>
            <polygon points="0,120 80,100 220,110 220,120" fill="#2a0d0d"/>`;
        else if (kind === "multi") fg = `<circle cx="110" cy="70" r="40" fill="none" stroke="#c8b4ff" stroke-width="2"/>
            <ellipse cx="110" cy="70" rx="16" ry="40" fill="none" stroke="#c8b4ff" stroke-width="1.5"/>
            <ellipse cx="110" cy="70" rx="40" ry="14" fill="none" stroke="#c8b4ff" stroke-width="1.5"/>
            ${[[70, 40], [150, 45], [92, 104], [140, 100]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4" fill="#ffd23f"/>`).join("")}`;
        else if (kind === "survival") fg = [[40, 30], [70, 18], [150, 26], [180, 44], [110, 14]].map(([x, y]) => `<path d="M${x} ${y} l10 4 -10 4 3 -4z" fill="#ff8a8a"/>`).join("")
            + `<polygon points="0,120 70,96 130,104 220,90 220,120" fill="#1a0619"/><text x="196" y="112" font-size="16" fill="#ff8a8a" font-weight="900" text-anchor="end">∞</text>`;
        else if (kind === "free") fg = `<circle cx="170" cy="34" r="16" fill="#fff6c8"/><path d="M0 92 Q40 70 80 88 T160 80 T220 84 V120 H0Z" fill="#6aa06a"/>
            <path d="M0 104 Q60 92 120 104 T220 100 V120 H0Z" fill="#4a7f4a"/><ellipse cx="60" cy="40" rx="26" ry="8" fill="#fff" opacity=".8"/>`;
        else fg = `<polygon points="0,120 50,80 90,100 140,60 190,92 220,76 220,120" fill="#083a44"/>
            <circle cx="182" cy="30" r="14" fill="#fff6c8" opacity=".9"/>
            ${[[40, 30], [70, 50], [120, 24]].map(([x, y]) => `<path d="M${x} ${y} l10 4 -10 4 3 -4z" fill="#e8fff9" opacity=".75"/>`).join("")}`;
        return `<svg class="mp-art" viewBox="0 0 220 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            <defs><linearGradient id="mp-${kind}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient></defs>
            <rect width="220" height="120" fill="url(#mp-${kind})"/>${fg}</svg>`;
    }

    function locked(c) {
        const D = window.BitFlightMode;
        return c.three && D && D.access && !D.access().ok;
    }

    function available(c) {
        return !!document.querySelector(`input[name="mode"][value="${c.id}"]`);
    }

    function current() {
        const r = document.querySelector('input[name="mode"]:checked');
        return r ? r.value : "combat";
    }

    function card(c) {
        const img = plane(), lock = locked(c);
        const planes = c.art === "survival" ? [[36, 44, -10]] : c.art === "online" ? [[18, 34, -18], [44, 52, -10], [64, 26, -24]] : c.art === "combat" ? [[18, 40, -20], [56, 30, 160]] : [[c.art === "race" ? 30 : 46, 40, -14]];
        return `<button type="button" class="mp-card ${c.featured ? "featured" : ""} ${pick === c.id ? "on" : ""} ${lock ? "locked" : ""}" data-id="${c.id}">
            ${art(c.art)}
            ${img ? planes.map(([x, y, r]) => `<img class="mp-plane" alt="" src="${img}" style="left:${x}%;top:${y}%;transform:rotate(${r}deg)">`).join("") : ""}
            ${c.featured ? '<span class="mp-ribbon">NEW</span>' : ""}
            <span class="mp-label"><b>${lock ? "🔒 " : ""}${c.name}</b><small>${c.sub}</small></span>
        </button>`;
    }

    function render() {
        const list = CARDS.filter(available);
        if (!list.some(c => c.id === pick)) pick = list[0] && list[0].id;
        const c = CARDS.find(x => x.id === pick) || list[0];
        const top = list.filter(x => !x.featured), feat = list.filter(x => x.featured);
        const lock = c && locked(c);
        const needsServer = c && c.id === "flightonline" && window.BitFlightMode && window.BitFlightMode.skyAvailable && !window.BitFlightMode.skyAvailable();
        el.innerHTML = `<div class="mp-box" role="dialog" aria-label="Choose an activity mode">
            <div class="mp-grid">
                <div class="mp-row">${top.map(card).join("")}</div>
                ${feat.length ? `<div class="mp-row mp-feature">${feat.map(card).join("")}</div>` : ""}
            </div>
            ${c ? `<aside class="mp-info">
                <span class="mp-tag ${c.featured ? "hot" : ""}">${c.tag}</span>
                <h2>${c.name}</h2>
                <p class="mp-sub">${c.sub}</p>
                <p class="mp-text">${c.text}</p>
                ${c.bots && window.BitFlightMode && window.BitFlightMode.DIFFICULTIES ? difficultyRow() : ""}
                ${lock ? '<p class="mp-warn">🔒 Unlocks at level 10, or with a special plane.</p>' : ""}
                ${needsServer ? '<p class="mp-warn">Needs the online server, which isn\'t set up here.</p>' : ""}
                <div class="mp-buttons">
                    <button type="button" class="mp-back">Back</button>
                    <button type="button" class="mp-accept">Accept</button>
                </div>
            </aside>` : ""}
        </div>`;
    }

    function difficultyRow() {
        const F = window.BitFlightMode, cur = F.difficulty(), d = F.DIFFICULTIES.find(x => x.id === cur);
        return `<div class="mp-diff"><span>Bot difficulty</span>
            <div class="mp-diff-row">${F.DIFFICULTIES.map(x => `<button type="button" class="mp-diff-btn ${x.id === cur ? "on" : ""}" data-diff="${x.id}">${x.name}</button>`).join("")}</div>
            <small>${d.text}${d.pay !== 1 ? ` · ${d.pay > 1 ? "+" : ""}${Math.round((d.pay - 1) * 100)}% credits per kill` : ""}</small></div>`;
    }

    function accept() {
        const r = document.querySelector(`input[name="mode"][value="${pick}"]`);
        if (r) {
            r.checked = true;
            r.dispatchEvent(new Event("change", {bubbles: true}));
        }
        close();
        if (window.BitShowMode) window.BitShowMode();
    }

    function open() {
        if (!el) {
            el = document.createElement("div");
            el.className = "mode-picker";
            document.body.appendChild(el);
            el.addEventListener("click", ev => {
                const t = ev.target;
                const cardEl = t.closest(".mp-card");
                if (cardEl) {
                    if (pick === cardEl.dataset.id && ev.detail >= 2) return accept();
                    pick = cardEl.dataset.id;
                    return render();
                }
                const df = t.closest(".mp-diff-btn");
                if (df) {
                    window.BitFlightMode.difficulty(df.dataset.diff);
                    return render();
                }
                if (t.closest(".mp-accept")) return accept();
                if (t === el || t.closest(".mp-back")) close();
            });
            document.addEventListener("keydown", ev => {
                if (!el || el.hidden) return;
                if (ev.key === "Escape") close();
                else if (ev.key === "Enter") accept();
            });
        }
        pick = current();
        render();
        el.hidden = false;
    }

    function close() {
        if (el) el.hidden = true;
    }

    window.BitModePicker = {open, close, cards: CARDS};
})();
