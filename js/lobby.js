window.BitLobby = (function () {
    const TIPS = [
        "Press Esc in flight for the menu: change aircraft or paint mid-flight.",
        "Every elimination earns 50 credits.",
        "Reach Pilot Level 10 or own a special jet to unlock 3D Flight Mode.",
        "Claim your daily reward every day: day 7 pays 1,000 credits.",
        "Press Q to drop countermeasures when a missile is on your tail.",
        "Upgrades apply to whichever aircraft you fly.",
    ];
    let tip = Math.floor(Math.random() * TIPS.length);

    function fmt(n) {
        return Math.round(n).toLocaleString();
    }

    function renderLevel() {
        const P = window.BitProgress;
        if (!P) return;
        const info = P.levelInfo();
        document.querySelectorAll(".side-lv").forEach(el => (el.textContent = info.level));
        const B = window.BitBadge, crest = document.querySelector(".side-crest"), plain = document.querySelector(".side-badge");
        if (B && crest) {
            // A new crest every 20 levels; level 100 also gets the galaxy banner behind the career card.
            if (crest.dataset.lv !== String(info.badge)) crest.innerHTML = B.html(info.badge, 80);
            crest.dataset.lv = info.badge;
            crest.hidden = false;
            if (plain) plain.style.display = "none";
            const card = crest.closest(".side-level") || crest.parentElement;
            card.classList.toggle("galaxy-banner", B.banner(info.level));
            const title = document.querySelector(".side-level-title");
            if (title) title.dataset.crest = B.name(info.badge);
        }
        const num = document.querySelector(".side-xp-num"), fill = document.querySelector(".side-xp-fill"), next = document.querySelector(".side-next");
        if (!num) return;
        num.textContent = info.need ? `${fmt(info.into)} / ${fmt(info.need)} XP` : `${fmt(info.pInto)} / ${fmt(info.pNeed)} XP to next prestige`;
        fill.style.width = Math.round((info.need ? info.frac : info.pFrac) * 100) + "%";
        const parts = [];
        if (info.need && P.levelReward) parts.push(`<span>Level ${info.level + 1}</span><b>+${fmt(P.levelReward(info.level + 1))} <i class="coin"></i></b>`);
        const tier = P.nextTier && P.nextTier();
        if (tier) parts.push(`<span>Level ${tier}</span><b>+1 upgrade tier</b>`);
        next.innerHTML = parts.map(p => `<div class="side-reward">${p}</div>`).join("");
    }

    function renderChallenges() {
        const C = window.BitChallenges, box = document.querySelector(".side-list");
        if (!C || !box) return;
        const list = C.list("daily");
        if (!list.length) {
            box.innerHTML = `<p class="side-empty">Fly a session to get today's challenges.</p>`;
            return;
        }
        box.innerHTML = list.map(q => {
            const pct = Math.round(100 * q.progress / q.goal);
            const goal = q.time ? `${Math.floor(q.progress / 60)} / ${Math.floor(q.goal / 60)} min` : `${fmt(q.progress)} / ${fmt(q.goal)}`;
            return `<button type="button" class="side-quest${q.done ? " done" : ""}${q.claimed ? " claimed" : ""}">
                <span class="side-quest-text">${q.text}</span>
                <span class="side-quest-row"><span class="side-bar"><i style="width: ${pct}%"></i></span>
                    <span class="side-quest-goal">${q.claimed ? "Claimed ✓" : q.done ? "Claim!" : goal}</span>
                    <b class="side-quest-reward">${fmt(q.coins)} <i class="coin"></i></b></span>
            </button>`;
        }).join("");
    }

    function render() {
        renderLevel();
        renderChallenges();
    }

    function init() {
        const rooms = () => {
            const b = document.querySelector(".open-friends");
            if (b) b.click();
        };
        const friends = () => (window.BitSocial ? window.BitSocial.openFriends() : rooms());
        document.querySelectorAll(".invite-slot, .bar-friends").forEach(b => b.addEventListener("click", friends));
        document.querySelector(".side-list")?.addEventListener("click", ev => {
            if (ev.target.closest(".side-quest") && window.BitChallenges) window.BitChallenges.show("daily");
        });
        const tipEl = document.querySelector(".bar-tip");
        const showTip = () => tipEl && (tipEl.textContent = "Tip: " + TIPS[tip++ % TIPS.length]);
        showTip();
        setInterval(showTip, 9000);
        if (window.BitProgress && window.BitProgress.onChange) window.BitProgress.onChange(renderLevel);
        render();
        setInterval(render, 2000);
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else setTimeout(init, 0);

    return {render};
})();
