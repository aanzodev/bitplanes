window.BitProgress = (function () {
    const KEY = "progress";
    const MAX_LEVEL = 500;
    const XP_FOR = {killed: 100, hits: 2, matches: 50, flySeconds: 1 / 6};
    const UPGRADE_TIERS = [10, 25, 50];
    // Past level 500, every PRESTIGE_XP is one prestige (no limit). Each pays PRESTIGE_COINS.
    const PRESTIGE_XP = 25000, PRESTIGE_COINS = 2500;

    let state = {xp: 0, seen: null, rewardedLevel: 1};
    try {
        state = Object.assign(state, JSON.parse(localStorage.getItem(KEY) || "{}"));
    } catch (e) {}
    const listeners = [], gainers = [];

    function save() {
        try {
            localStorage.setItem(KEY, JSON.stringify(state));
        } catch (e) {}
        listeners.forEach(fn => {
            try {
                fn();
            } catch (e) {}
        });
    }


    // XP for the next level: grows up to level 100, then slowly (15,275 at 101, 25,250 at 499).
    function needFor(n) {
        return n <= 100 ? 400 + 150 * (n - 1) : 15250 + 25 * (n - 100);
    }

    function levelInfo(xp = state.xp) {
        let level = 1, left = Math.floor(xp);
        while (level < MAX_LEVEL && left >= needFor(level)) {
            left -= needFor(level);
            level++;
        }
        const need = level < MAX_LEVEL ? needFor(level) : 0;
        const prestige = need ? 0 : Math.floor(left / PRESTIGE_XP), pInto = need ? 0 : left - prestige * PRESTIGE_XP;
        // badge: the number the level crest shows. 1-500, then 500 + prestige.
        return {level, into: left, need, frac: need ? left / need : 1, xp: Math.floor(xp),
            prestige, pInto, pNeed: PRESTIGE_XP, pFrac: need ? 0 : pInto / PRESTIGE_XP, badge: level + prestige};
    }

    function levelReward(n) {
        if (n > 100) return 1500 + (n % 10 === 0 ? 5000 : 0);
        return 100 * n + (n % 5 === 0 ? 500 : 0);
    }

    function upgradeBonus() {
        const l = levelInfo().level;
        return UPGRADE_TIERS.filter(t => l >= t).length;
    }

    function nextTier() {
        const l = levelInfo().level;
        return UPGRADE_TIERS.find(t => l < t) || null;
    }

    function addXp(n, reason) {
        n = Math.max(0, Math.round(n || 0));
        if (!n) return;
        const before = levelInfo().level, pBefore = levelInfo().prestige;
        state.xp += n;
        gainers.forEach(fn => {
            try {
                fn(n);
            } catch (e) {}
        });
        const after = levelInfo().level, pAfter = levelInfo().prestige;
        if (pAfter > pBefore && pAfter > (state.rewardedP500 || 0)) {
            const coins = PRESTIGE_COINS * (pAfter - Math.max(pBefore, state.rewardedP500 || 0));
            state.rewardedP500 = pAfter;
            window.BitMarket && window.BitMarket.addCoins(coins);
            window.BitStatistics && window.BitStatistics.addEarned(coins);
            toast(`<span class="toast-big">PRESTIGE ${pAfter}!</span> A new crest · +${coins.toLocaleString()} <i class="coin"></i>`, "level", 4200);
            window.BitSoundFx && window.BitSoundFx.fanfare();
        }
        if (reason) toast(`<b>+${n} XP</b> ${reason}`, "xp", 1600);
        if (after > before) {
            let coins = 0;
            for (let l = Math.max(before, state.rewardedLevel) + 1; l <= after; l++) coins += levelReward(l);
            state.rewardedLevel = Math.max(state.rewardedLevel, after);
            if (coins) {
                window.BitMarket && window.BitMarket.addCoins(coins);
                window.BitStatistics && window.BitStatistics.addEarned(coins);
            }
            const tier = UPGRADE_TIERS.includes(after) ? "<br><small>New upgrade levels unlocked in the Aircraft Market!</small>" : "";
            toast(`<span class="toast-big">LEVEL UP!</span> Level ${after}${coins ? ` · +${coins.toLocaleString()} <i class="coin"></i>` : ""}${tier}`, "level", 4200);
            window.BitSoundFx && window.BitSoundFx.fanfare();
        }
        save();
    }

    // Admin only (the console checks the code first). No credits for the
    // skipped levels, and it doesn't count toward the Battle Pass.
    function setLevel(n, prestige = 0) {
        n = Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(n) || 1)));
        prestige = n === MAX_LEVEL ? Math.max(0, Math.floor(Number(prestige) || 0)) : 0;
        let xp = 0;
        for (let l = 1; l < n; l++) xp += needFor(l);
        state.xp = xp + prestige * PRESTIGE_XP;
        state.rewardedLevel = n;
        state.rewardedP500 = Math.max(state.rewardedP500 || 0, prestige);
        save();
        return n;
    }

    function tick() {
        const s = window.BitStatistics && window.BitStatistics.get();
        if (!s) return;
        const now = {};
        for (const k of Object.keys(XP_FOR)) now[k] = s[k] || 0;
        if (!state.seen) {
            state.seen = Object.fromEntries(Object.keys(XP_FOR).map(k => [k, 0]));
        }
        let xp = 0;
        for (const k of Object.keys(XP_FOR)) {
            const d = now[k] - (state.seen[k] || 0);
            if (d > 0) xp += d * XP_FOR[k];
            if (d !== 0) state.seen[k] = now[k];
        }
        state.carry = (state.carry || 0) + xp;
        if (state.carry >= 1) {
            const whole = Math.floor(state.carry);
            state.carry -= whole;
            addXp(whole);
        } else if (xp) save();
    }


    let toasts;

    function toast(html, kind = "", ms = 2500) {
        if (!toasts) {
            toasts = document.createElement("div");
            toasts.className = "toasts";
            document.body.appendChild(toasts);
        }
        const t = document.createElement("div");
        t.className = "toast " + kind;
        t.innerHTML = html;
        toasts.appendChild(t);
        while (toasts.children.length > 4) toasts.firstChild.remove();
        setTimeout(() => t.classList.add("out"), ms);
        setTimeout(() => t.remove(), ms + 600);
    }


    function renderBadge() {
        const info = levelInfo();
        document.querySelectorAll(".lobby-level").forEach(el => {
            el.querySelector("b").textContent = info.level;
            el.querySelector(".level-fill").style.width = Math.round(info.frac * 100) + "%";
            el.title = info.need ? `Pilot Level ${info.level} · ${info.into.toLocaleString()} / ${info.need.toLocaleString()} XP to level ${info.level + 1}` : `Pilot Level ${info.level} (max)`;
        });
    }

    function init() {
        listeners.push(renderBadge);
        renderBadge();
        setInterval(tick, 1000);
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else init();

    return {
        addXp, levelInfo, needFor, levelReward, upgradeBonus, nextTier, tiers: UPGRADE_TIERS,
        toast, setLevel, maxLevel: MAX_LEVEL, prestigeXp: PRESTIGE_XP, onChange: fn => listeners.push(fn), onGain: fn => gainers.push(fn),
        xp: () => state.xp,
    };
})();
