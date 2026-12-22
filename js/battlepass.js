// Battle Pass: one season at a time, 100 tiers. Every XP you earn fills the tiers.
// Free tiers pay out for everyone; the rest need the pass (5,000 credits).
// A new season starts every 4 weeks, with no warning. Season skins and paints are never sold,
// and once a season ends its rewards can't be earned anymore. XP past tier 100 carries over.
window.BitBattlePass = (function () {
    const KEY = "battlePass";
    const TIERS_N = 100, TIER_XP = 500, PRICE = 5000;
    const DAY = 864e5, LEN = 28 * DAY;
    const S1_END = new Date("2027-01-19T00:00:00").getTime();
    const startOf = i => S1_END + (i - 1) * LEN;

    // The season's own rewards in tier order; the last one is the tier 100 prize.
    const HAND = [
        {title: "Thunderstorm", items: [
            {paint: "#5b2a86"}, {skin: "stormchaser"}, {paint: "#0f8b8d"}, {paint: "#4a5566"}, {skin: "skypirate"}, {paint: "#ffcc1a"},
            {paint: "#2f6f5a"}, {skin: "aurora"}, {paint: "#2fe08a"}, {paint: "#b8c4d6"}, {skin: "cloudbreaker"}, {paint: "#6a6f8a"},
            {paint: "#ffcc1b"}, {skin: "tempest"}, {paint: "#3a2a6b"}, {skin: "thunderbolt"}, {paint: "#18c8fe"}, {paint: "#07031a"}]},
        {title: "Chrome Rush", items: [
            {paint: "#c9d1d9"}, {skin: "hologram"}, {paint: "#3a6fd8"}, {paint: "#2bffe5"}, {skin: "plasma"}, {paint: "#e89ab0"},
            {paint: "#ff6fb5"}, {skin: "prism"}, {paint: "#e6b422"}, {skin: "neonflux"}, {paint: "#ff4fd7"}, {paint: "#9aa4b0"},
            {pattern: "lightning"}, {skin: "chromeace"}, {paint: "#ff3b6a"}, {pattern: "hexgrid"}, {paint: "#2a0a5d"}]},
    ];
    // Later seasons are made from a theme, so there is always a next one.
    const THEMES = [
        {title: "Neon Nights", word: "Neon", hue: 300}, {title: "Deep Freeze", word: "Frost", hue: 195}, {title: "Solar Flare", word: "Solar", hue: 32},
        {title: "Jungle Ops", word: "Jungle", hue: 115}, {title: "Ghost Squadron", word: "Ghost", hue: 225}, {title: "Magma", word: "Magma", hue: 8},
        {title: "Cyber Sky", word: "Cyber", hue: 172}, {title: "Royal Wings", word: "Royal", hue: 268},
    ];

    function hex(h, sat, l, n) {
        sat /= 100;
        l /= 100;
        const f = k => {
            const x = (k + h / 30) % 12, c = l - sat * Math.min(l, 1 - l) * Math.max(-1, Math.min(x - 3, 9 - x, 1));
            return Math.round(255 * c);
        };
        const rgb = [f(0), f(8), f(4)];
        rgb[2] = (rgb[2] & 0xf0) | (n % 16); // keeps every season's colors different
        return "#" + rgb.map(v => v.toString(16).padStart(2, "0")).join("");
    }

    function generated(i) {
        const n = i + 1, th = THEMES[(n - 3) % THEMES.length], round = Math.floor((n - 3) / THEMES.length);
        const tag = round ? " " + ["", "II", "III", "IV", "V", "VI"][Math.min(5, round)] : "";
        const id = "s" + n, w = th.word, h = (th.hue + round * 17) % 360;
        const c = (dh, sa, l) => hex((h + dh + 360) % 360, sa, l, n);
        const paints = [
            {name: `${w} Dusk${tag}`, color: c(0, 55, 32)}, {name: `${w} Steel${tag}`, color: c(10, 18, 55)},
            {name: `${w} Chrome${tag}`, color: c(0, 60, 70), finish: "chrome"}, {name: `${w} Glow${tag}`, color: c(-20, 85, 55)},
            {name: `${w} Pulse${tag}`, color: c(0, 80, 50), finish: "anim", colors: [c(0, 80, 50), c(40, 90, 60), c(0, 60, 15)], speed: 1.1},
            {name: `${w} Shade${tag}`, color: c(25, 45, 22)}, {name: `${w} Mirror${tag}`, color: c(180, 30, 60), finish: "chrome"},
            {name: `${w} Wave${tag}`, color: c(-30, 80, 45), finish: "anim", colors: [c(-30, 80, 45), c(30, 80, 45), c(90, 70, 60)], speed: 0.7},
            {name: `${w} Legend${tag}`, color: c(5, 85, 48), finish: "both", colors: [c(5, 85, 48), c(60, 90, 65), c(200, 80, 55)], speed: 0.6},
        ].map(p => Object.assign(p, {season: id}));
        const skins = [
            {id: id + "p1", name: `${w} Cadet${tag}`, anim: null, a: c(0, 50, 35), b: c(30, 70, 60)},
            {id: id + "p2", name: `${w} Raider${tag}`, anim: null, a: c(20, 60, 25), b: c(-30, 80, 55), stars: true},
            {id: id + "p3", name: `${w} Ace${tag}`, anim: ["plasma"], a: c(0, 30, 15), b: c(0, 90, 60)},
            {id: id + "p4", name: `${w} Legend${tag}`, anim: ["prism", "chrome"], a: c(0, 15, 80), b: c(0, 85, 55)},
        ].map((k, j) => ({
            id: k.id, name: k.name, rarity: "pass", season: id, price: 0,
            desc: `Season ${n} Battle Pass${j === 3 ? ", final pilot" : ""}.${k.anim ? " Animated." : ""}`,
            cap: j % 2 ? "jet" : "leather", capColor: k.a, stripe: k.b, visor: k.b, lens: k.b, jacket: k.a, pants: c(0, 30, 12), scarf: k.b, collar: k.b,
            skin: ["#ffdbac", "#e0ac69", "#c68642", "#8d5524"][(n + j) % 4], gloves: k.b, stars: k.stars ? k.b : undefined,
            anim: k.anim || undefined, colors: k.anim ? [k.b, c(60, 90, 60), c(180, 80, 55), c(270, 80, 60)] : undefined, glow: k.anim ? k.b : undefined,
            neon: k.anim ? k.b : undefined, chevrons: j === 0 ? k.b : undefined, medals: j === 3,
        }));
        const items = [paints[0], skins[0], paints[1], paints[2], skins[1], paints[3], paints[4], skins[2], paints[5], paints[6], paints[7], skins[3], paints[8]]
            .map(x => (x.cap ? {skin: x.id} : {paint: x.color}));
        return {title: th.title + tag, items, paints, skins};
    }

    function layout(items) {
        const at = new Map(items.map((it, k) => [Math.round(((k + 1) * TIERS_N) / items.length), it]));
        const out = [];
        for (let t = 1; t <= TIERS_N; t++) {
            if (at.has(t)) out.push(Object.assign({tier: t}, at.get(t)));
            else if (t % 3 === 1) out.push({tier: t, coins: 50 * (2 + Math.floor(t / 20)), free: true});
            else out.push({tier: t, coins: 50 * (3 + Math.floor(t / 10))});
        }
        return out;
    }

    function season(i) {
        const g = i < HAND.length ? null : generated(i);
        const def = HAND[i] || g;
        return {id: "s" + (i + 1), name: "Season " + (i + 1), title: def.title, index: i, price: PRICE, tierXp: TIER_XP,
            starts: new Date(startOf(i)).toISOString(), ends: new Date(startOf(i + 1) - 1000).toISOString(), tiers: layout(def.items), gen: g};
    }

    const now = () => Date.now();
    const indexAt = t => Math.max(0, Math.floor((t - startOf(0)) / LEN));
    const CUR = indexAt(now());
    const SEASONS = Array.from({length: CUR + 1}, (_, i) => season(i));
    // Generated seasons bring their own paints and pilots: register every season so far,
    // so anything earned in an old season still shows up in the Locker.
    SEASONS.forEach(S => {
        if (!S.gen) return;
        const C = window.BitCatalog, K = window.BitCustomization;
        if (C && C.seasonPaints) S.gen.paints.forEach(p => C.seasonPaints.some(x => x.color === p.color) || C.seasonPaints.push(p));
        if (K && K.list) S.gen.skins.forEach(k => K.list.some(x => x.id === k.id) || K.list.push(k));
    });
    const SEASON = SEASONS[CUR];
    const TIERS = SEASON.tiers;
    const keyOf = t => (t.skin ? "skin:" + t.skin : t.paint ? "paint:" + t.paint : t.pattern ? "pattern:" + t.pattern : "t" + t.tier);

    // Saves from before the 100-tier passes: 25 tiers of 1,000 XP, claimed by tier number.
    const OLD = {
        s1: [{coins: 1}, {paint: "#5b2a86"}, {coins: 1}, {skin: "stormchaser"}, {coins: 1}, {coins: 1}, {paint: "#0f8b8d"}, {coins: 1}, {coins: 1}, {skin: "skypirate"},
            {coins: 1}, {coins: 1}, {paint: "#ffcc1a"}, {coins: 1}, {skin: "aurora"}, {coins: 1}, {paint: "#2fe08a"}, {coins: 1}, {coins: 1}, {skin: "thunderbolt"},
            {coins: 1}, {paint: "#6a6f8a"}, {paint: "#ffcc1b"}, {coins: 1}, {paint: "#18c8fe"}],
        s2: [{coins: 1}, {paint: "#c9d1d9"}, {coins: 1}, {skin: "hologram"}, {coins: 1}, {coins: 1}, {paint: "#3a6fd8"}, {coins: 1}, {coins: 1}, {skin: "plasma"},
            {coins: 1}, {coins: 1}, {paint: "#e89ab0"}, {coins: 1}, {skin: "prism"}, {coins: 1}, {paint: "#e6b422"}, {coins: 1}, {coins: 1}, {skin: "chromeace"},
            {coins: 1}, {paint: "#ff4fd7"}, {coins: 1}, {paint: "#ff3b6a"}, {paint: "#2a0a5d"}],
    };
    function migrate(saved) {
        if (saved.v === 2) return saved;
        const old = OLD[saved.season] || [], keys = [];
        let coins = 0;
        for (const n of saved.claimed || []) {
            const t = old[n - 1];
            if (!t) continue;
            if (t.coins) coins++;
            else keys.push(keyOf(t));
        }
        const S = SEASONS.find(x => x.id === saved.season);
        if (S) S.tiers.filter(t => t.coins).slice(0, coins).forEach(t => keys.push(keyOf(t)));
        return Object.assign({}, saved, {v: 2, claimed: keys, xp: saved.xp || 0, oldMax: 25000});
    }

    let state = {v: 2, season: SEASON.id, owned: false, xp: 0, claimed: [], paintsKept: [], carried: 0};
    try {
        let saved = JSON.parse(localStorage.getItem(KEY) || "{}");
        if (saved && saved.season) saved = migrate(saved);
        if (saved && saved.season === SEASON.id) state = Object.assign(state, saved);
        else if (saved && saved.season) {
            // A new season. Keep every paint earned before (pilots stay in the pilot list).
            // Nothing else from the old season pays out anymore; only XP past its last tier carries over.
            const earned = (saved.claimed || []).filter(k => String(k).startsWith("paint:")).map(k => k.slice(6));
            state.paintsKept = [...new Set((saved.paintsKept || []).concat(earned))];
            const oldMax = saved.oldMax || TIERS_N * TIER_XP;
            state.carried = state.xp = Math.min(TIERS_N * TIER_XP, Math.max(0, (saved.xp || 0) - oldMax));
        }
        delete state.oldMax;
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
    const extra = () => Math.max(0, state.xp - maxXp);
    const tier = () => Math.min(TIERS.length, Math.floor(state.xp / SEASON.tierXp));
    const canHave = t => t.free || state.owned;

    function paintName(color) {
        const p = ((window.BitCatalog && window.BitCatalog.seasonPaints) || []).find(x => x.color === color);
        return p ? p.name : color;
    }

    function finishName(color) {
        const f = window.BitCatalog && window.BitCatalog.finishName ? window.BitCatalog.finishName(color) : "";
        return f ? f + " paint" : "Paint";
    }

    function rewardName(t) {
        if (t.coins) return `${t.coins.toLocaleString()} credits`;
        if (t.skin) {
            const s = window.BitCustomization && window.BitCustomization.get(t.skin);
            return s ? `${s.name} pilot` : t.skin;
        }
        if (t.paint) return `${paintName(t.paint)} paint`;
        if (t.pattern) {
            const x = ((window.BitCatalog && window.BitCatalog.patterns) || []).find(y => y.id === t.pattern);
            return `${x ? x.name : t.pattern} pattern`;
        }
        return "";
    }

    // Pays out every tier you've reached and are allowed to have.
    function claim() {
        const got = [];
        for (const t of TIERS) {
            if (over() || t.tier > tier() || !canHave(t) || state.claimed.includes(keyOf(t))) continue;
            state.claimed.push(keyOf(t));
            if (t.coins && window.BitMarket) {
                window.BitMarket.addCoins(t.coins);
                if (window.BitStatistics && window.BitStatistics.addEarned) window.BitStatistics.addEarned(t.coins);
            }
            if (t.skin && window.BitCustomization) window.BitCustomization.grant(t.skin);
            if (t.pattern && window.BitMarket && window.BitMarket.givePattern) window.BitMarket.givePattern(t.pattern, true);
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
        if (over()) return;
        // No cap: XP past the last tier is kept and carried over into the next season.
        state.xp += n;
        save();
        claim();
    }

    // Admin only (the console checks the code first): jump to a tier this season.
    // Rewards up to that tier pay out as usual (pass rewards only if the pass is unlocked).
    function setTier(n) {
        n = Math.max(0, Math.min(TIERS.length, Math.floor(Number(n) || 0)));
        state.xp = n * SEASON.tierXp;
        save();
        return claim();
    }

    function buy() {
        if (state.owned || over() || !window.BitMarket || !window.BitMarket.spend(SEASON.price)) return false;
        state.owned = true;
        save();
        claim();
        return true;
    }

    function ownsPaint(color) {
        return TIERS.some(t => t.paint === color && state.claimed.includes(keyOf(t))) || (state.paintsKept || []).includes(color);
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
        if (t.pattern) {
            const shop = window.BitMarket, p = shop && shop.selected();
            const img = p && window.bitPlaneImage ? window.bitPlaneImage(shop.colorOf(p) || p.color, true, p.skin, t.pattern) : "";
            return `<span class="bp-paint">${img ? `<img src="${img}" alt="">` : ""}</span>`;
        }
        return `<span class="bp-coins"><i class="coin"></i><b>${t.coins >= 1000 ? t.coins / 1000 + "K" : t.coins}</b></span>`;
    }

    function timeLeft() {
        const ms = new Date(SEASON.ends).getTime() - now();
        if (ms <= 0) return "Season over";
        const d = Math.floor(ms / 864e5);
        return d > 0 ? `${d} day${d === 1 ? "" : "s"} left` : `${Math.ceil(ms / 36e5)} hours left`;
    }

    function dot() {
        const waiting = !state.owned && !over() && TIERS.some(t => !t.free && t.tier <= tier() && !state.claimed.includes(keyOf(t)));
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
                    <p>${full ? `Every tier reached! ${extra() ? `${extra().toLocaleString()} extra XP` : "Extra XP"} carries over to the next season.` : `${into.toLocaleString()} / ${SEASON.tierXp.toLocaleString()} XP to tier ${now + 1}`} · every XP you earn counts</p>
                </div>
                <div class="bp-cta">${buyBtn}${state.owned ? "" : `<small>Your progress counts even before you unlock. Pass rewards pay out the moment you do.</small>`}</div>
            </div>
            <div class="bp-track">${TIERS.map(t => {
                const claimed = state.claimed.includes(keyOf(t)), reached = t.tier <= now, locked = !canHave(t);
                return `<div class="bp-card ${t.free ? "free" : "pass"} ${claimed ? "claimed" : ""} ${reached ? "reached" : ""} ${t.tier === now + 1 ? "next" : ""}" title="${rewardName(t)}">
                    <span class="bp-num">${t.tier}</span>
                    <span class="bp-kind">${t.free ? "Free" : "Pass"}</span>
                    <div class="bp-art">${art(t)}</div>
                    <span class="bp-name">${rewardName(t)}</span>
                    <span class="bp-state">${claimed ? "✓ Claimed" : reached && locked ? "🔒 Unlock the pass" : reached ? "Ready" : locked ? "🔒" : ""}</span>
                    ${t.paint && finishName(t.paint) !== "Paint" ? `<span class="bp-fx">${finishName(t.paint).replace(" paint", "")}</span>` : ""}
                    ${t.skin || t.paint || t.pattern ? `<span class="bp-excl">Season exclusive</span>` : ""}
                </div>`;
            }).join("")}</div>
            ${state.carried ? `<p class="bp-carry">${state.carried.toLocaleString()} XP carried over from last season.</p>` : ""}`;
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
        season: SEASON, tiers: TIERS, seasons: SEASONS, open, keyOf, setTier, seasonAt: t => season(indexAt(t)), buy, claim, ownsPaint, rewardName,
        state: () => state, tier, owned: () => state.owned, over,
        onChange: fn => listeners.push(fn),
    };
})();
