// Battle Pass: one season at a time. Every XP you earn fills the tiers.
// Free tiers pay out for everyone; the rest need the pass (5,000 credits).
// The season's skins and paints can't be bought anywhere else.
window.BitBattlePass = (function () {
    const KEY = "battlePass";
    const tiers = list => list.map((t, i) => Object.assign({tier: i + 1}, t));
    // Each season starts the moment the one before it ends.
    const SEASONS = [
        {id: "s1", name: "Season 1", title: "Thunderstorm", starts: "2026-01-01T00:00:00", ends: "2027-03-31T23:59:59", price: 5000, tierXp: 1000,
            tiers: tiers([
                {coins: 250, free: true}, {paint: "#5b2a86"}, {coins: 300, free: true}, {skin: "stormchaser"}, {coins: 1000},
                {coins: 400, free: true}, {paint: "#0f8b8d"}, {coins: 1500}, {coins: 500, free: true}, {skin: "skypirate"},
                {coins: 1500}, {coins: 600, free: true}, {paint: "#ffcc1a"}, {coins: 2000}, {skin: "aurora"},
                {coins: 800, free: true}, {paint: "#2fe08a"}, {coins: 2500}, {coins: 1000, free: true}, {skin: "thunderbolt"},
                {coins: 1200, free: true}, {paint: "#6a6f8a"}, {paint: "#ffcc1b"}, {coins: 3000}, {paint: "#18c8fe"},
            ])},
        {id: "s2", name: "Season 2", title: "Chrome Rush", starts: "2027-04-01T00:00:00", ends: "2027-06-30T23:59:59", price: 5000, tierXp: 1000,
            blurb: "Animated pilots, reflective chrome paints and animated plane paints.",
            tiers: tiers([
                {coins: 250, free: true}, {paint: "#c9d1d9"}, {coins: 300, free: true}, {skin: "hologram"}, {coins: 1000},
                {coins: 400, free: true}, {paint: "#3a6fd8"}, {coins: 1500}, {coins: 500, free: true}, {skin: "plasma"},
                {coins: 1500}, {coins: 600, free: true}, {paint: "#e89ab0"}, {coins: 2000}, {skin: "prism"},
                {coins: 800, free: true}, {paint: "#e6b422"}, {coins: 2500}, {coins: 1000, free: true}, {skin: "chromeace"},
                {coins: 1200, free: true}, {paint: "#ff4fd7"}, {coins: 3000}, {paint: "#ff3b6a"}, {paint: "#2a0a5d"},
            ])},
    ];
    const now = () => Date.now();
    const current = () => SEASONS.find(s => now() <= new Date(s.ends).getTime()) || SEASONS[SEASONS.length - 1];
    const SEASON = current();
    const TIERS = SEASON.tiers;
    const UPCOMING = SEASONS[SEASONS.indexOf(SEASON) + 1] || null;

    let state = {season: SEASON.id, owned: false, xp: 0, claimed: [], paintsKept: []};
    try {
        const saved = JSON.parse(localStorage.getItem(KEY) || "{}");
        if (saved && saved.season === SEASON.id) state = Object.assign(state, saved);
        else if (saved && saved.season) {
            // A new season: keep every paint earned before. Skins are kept by the pilot list already.
            const old = SEASONS.find(s => s.id === saved.season);
            const earned = old ? old.tiers.filter(t => t.paint && (saved.claimed || []).includes(t.tier)).map(t => t.paint) : [];
            state.paintsKept = [...new Set((saved.paintsKept || []).concat(earned))];
        }
    } catch (e) {}
    state.paintsKept = Array.isArray(state.paintsKept) ? state.paintsKept : [];
    state.claimed = Array.isArray(state.claimed) ? state.claimed : [];
    const listeners = [];
    let el = null;

    function save() {
        try {
            localStorage.setItem(KEY, JSON.stringify(state));
        } catch (e) {}
        listeners.forEach(fn => {
            try {
                fn();
            } catch (e) {}
        });
        render();
    }

    const over = () => now() > new Date(SEASON.ends).getTime();
    const maxXp = TIERS.length * SEASON.tierXp;
    const tier = () => Math.min(TIERS.length, Math.floor(state.xp / SEASON.tierXp));
    const canHave = t => t.free || state.owned;

    function paintName(color) {
        const p = ((window.BitCatalog && window.BitCatalog.seasonPaints) || []).find(x => x.color === color);
        return p ? p.name : color;
    }

    function finishName(color) {
        const sp = window.BitCatalog && window.BitCatalog.special && window.BitCatalog.special(color);
        return sp ? (sp.finish === "chrome" ? "Reflective paint" : "Animated paint") : "Paint";
    }

    function rewardName(t) {
        if (t.coins) return `${t.coins.toLocaleString()} credits`;
        if (t.skin) {
            const s = window.BitCustomization && window.BitCustomization.get(t.skin);
            return s ? `${s.name} pilot` : t.skin;
        }
        if (t.paint) return `${paintName(t.paint)} paint`;
        return "";
    }

    // Pays out every tier you've reached and are allowed to have.
    function claim() {
        const got = [];
        for (const t of TIERS) {
            if (t.tier > tier() || !canHave(t) || state.claimed.includes(t.tier)) continue;
            state.claimed.push(t.tier);
            if (t.coins && window.BitMarket) {
                window.BitMarket.addCoins(t.coins);
                if (window.BitStatistics && window.BitStatistics.addEarned) window.BitStatistics.addEarned(t.coins);
            }
            if (t.skin && window.BitCustomization) window.BitCustomization.grant(t.skin);
            got.push(t);
        }
        if (got.length) {
            save();
            const P = window.BitProgress;
            if (P) P.toast(`<span class="toast-big">BATTLE PASS</span> Tier ${got[got.length - 1].tier}: ${got.map(rewardName).join(", ")}`, "level", 4200);
        }
        return got;
    }

    function gain(n) {
        if (over() || state.xp >= maxXp) return;
        state.xp = Math.min(maxXp, state.xp + n);
        save();
        claim();
    }

    function buy() {
        if (state.owned || over() || !window.BitMarket || !window.BitMarket.spend(SEASON.price)) return false;
        state.owned = true;
        save();
        claim();
        return true;
    }

    function ownsPaint(color) {
        return TIERS.some(t => t.paint === color && state.claimed.includes(t.tier)) || (state.paintsKept || []).includes(color);
    }

    function art(t) {
        if (t.skin) {
            const S = window.BitCustomization, s = S && S.get(t.skin);
            return s ? `<img class="bp-skin" src="${S.image(s)}" alt="">` : "";
        }
        if (t.paint) {
            const shop = window.BitMarket, p = shop && shop.selected();
            const img = p && window.bitPlaneImage ? window.bitPlaneImage(t.paint, true, p.skin, "") : "";
            return `<span class="bp-paint" style="--paint: ${t.paint}">${img ? `<img src="${img}" alt="">` : ""}</span>`;
        }
        return `<span class="bp-coins"><i class="coin"></i><b>${t.coins >= 1000 ? t.coins / 1000 + "K" : t.coins}</b></span>`;
    }

    function preview() {
        if (!UPCOMING) return "";
        const S = window.BitCustomization, starts = new Date(UPCOMING.starts);
        const items = UPCOMING.tiers.filter(t => t.skin || t.paint);
        return `<div class="bp-next">
            <div class="bp-next-head"><small>Coming next · starts ${starts.toLocaleDateString(undefined, {month: "long", day: "numeric", year: "numeric"})}</small>
                <h3>${UPCOMING.name}: ${UPCOMING.title}</h3><p>${UPCOMING.blurb || ""} A new pass, the same ${UPCOMING.price.toLocaleString()} credits. Paints and pilots from this season stay yours.</p></div>
            <div class="bp-next-items">${items.map(t => {
                const s = t.skin && S && S.get(t.skin);
                return `<div class="bp-next-item" title="${rewardName(t)}">${art(t)}<span>${t.skin ? (s ? s.name : t.skin) : paintName(t.paint)}</span>
                    <small>${t.skin ? "Animated pilot" : finishName(t.paint)}</small></div>`;
            }).join("")}</div>
        </div>`;
    }

    function timeLeft() {
        const ms = new Date(SEASON.ends).getTime() - now();
        if (ms <= 0) return "Season over";
        const d = Math.floor(ms / 864e5);
        return d > 0 ? `${d} day${d === 1 ? "" : "s"} left` : `${Math.ceil(ms / 36e5)} hours left`;
    }

    function dot() {
        const waiting = !state.owned && !over() && TIERS.some(t => !t.free && t.tier <= tier());
        document.querySelectorAll(".bp-dot").forEach(d => (d.hidden = !waiting));
    }

    function render() {
        dot();
        if (!el || el.hidden) return;
        const now = tier(), into = state.xp - now * SEASON.tierXp, full = now >= TIERS.length;
        const coins = window.BitMarket ? window.BitMarket.state().coins : 0;
        const buyBtn = state.owned ? `<span class="bp-owned">✓ Battle Pass unlocked</span>`
            : over() ? `<span class="bp-owned">This season is over</span>`
            : `<button type="button" class="bp-buy" ${coins < SEASON.price ? "disabled" : ""}>Unlock Battle Pass · ${SEASON.price.toLocaleString()} <i class="coin"></i></button>`;
        el.querySelector(".bp-body").innerHTML = `
            <div class="bp-head">
                <div class="bp-season"><small>${SEASON.name}</small><h3>${SEASON.title}</h3><span>${timeLeft()}</span></div>
                <div class="bp-progress">
                    <div class="bp-tier"><small>Tier</small><b>${now}</b><small>of ${TIERS.length}</small></div>
                    <div class="bp-bar"><i style="width: ${full ? 100 : 100 * into / SEASON.tierXp}%"></i></div>
                    <p>${full ? "Every tier reached!" : `${into.toLocaleString()} / ${SEASON.tierXp.toLocaleString()} XP to tier ${now + 1}`} · every XP you earn counts</p>
                </div>
                <div class="bp-cta">${buyBtn}${state.owned ? "" : `<small>Your progress counts even before you unlock. Pass rewards pay out the moment you do.</small>`}</div>
            </div>
            <div class="bp-track">${TIERS.map(t => {
                const claimed = state.claimed.includes(t.tier), reached = t.tier <= now, locked = !canHave(t);
                return `<div class="bp-card ${t.free ? "free" : "pass"} ${claimed ? "claimed" : ""} ${reached ? "reached" : ""} ${t.tier === now + 1 ? "next" : ""}" title="${rewardName(t)}">
                    <span class="bp-num">${t.tier}</span>
                    <span class="bp-kind">${t.free ? "Free" : "Pass"}</span>
                    <div class="bp-art">${art(t)}</div>
                    <span class="bp-name">${rewardName(t)}</span>
                    <span class="bp-state">${claimed ? "✓ Claimed" : reached && locked ? "🔒 Unlock the pass" : reached ? "Ready" : locked ? "🔒" : ""}</span>
                    ${t.paint && finishName(t.paint) !== "Paint" ? `<span class="bp-fx">${finishName(t.paint) === "Reflective paint" ? "✨ Reflective" : "🌈 Animated"}</span>` : ""}
                    ${t.skin || t.paint ? `<span class="bp-excl">Season exclusive</span>` : ""}
                </div>`;
            }).join("")}</div>${preview()}`;
        el.querySelectorAll(".coin-count").forEach(c => (c.textContent = coins.toLocaleString()));
    }

    function open() {
        el.hidden = false;
        render();
        const next = el.querySelector(".bp-card.next") || el.querySelector(".bp-card");
        if (next) next.scrollIntoView({block: "nearest", inline: "center"});
    }

    function init() {
        el = document.createElement("div");
        el.className = "battlepass panel-backdrop";
        el.hidden = true;
        el.innerHTML = `<div class="panel bp-panel" role="dialog" aria-label="Battle Pass">
            <div class="shop-header"><h2>Battle Pass</h2>
                <span class="wallet"><i class="coin"></i> <span class="coin-count">0</span></span>
                <button type="button" class="close-shop bp-close" aria-label="Close">×</button></div>
            <div class="bp-body"></div>
        </div>`;
        document.body.appendChild(el);
        el.addEventListener("click", ev => {
            const t = ev.target;
            if (t === el || t.closest(".bp-close")) return (el.hidden = true);
            if (t.closest(".bp-buy")) buy();
        });
        document.addEventListener("keydown", ev => ev.key === "Escape" && (el.hidden = true));
        document.querySelectorAll(".open-battlepass").forEach(b => b.addEventListener("click", open));
        if (window.BitProgress && window.BitProgress.onGain) window.BitProgress.onGain(gain);
        if (window.BitMarket) window.BitMarket.onChange(render);
        claim();
        dot();
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else init();

    return {
        season: SEASON, tiers: TIERS, seasons: SEASONS, upcoming: UPCOMING, open, buy, claim, ownsPaint, rewardName,
        state: () => state, tier, owned: () => state.owned, over,
        onChange: fn => listeners.push(fn),
    };
})();
