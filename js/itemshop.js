// Item Shop: three big Featured Items (new every Monday) and six Daily Items (new
// every local midnight). Everyone sees the same shop on the same day. Some
// paints are sold only here. Also redeem codes.
window.BitItemShop = (function () {
    const CODES = {
        BITPLANES: {coins: 1000, text: "1,000 credits"},
        THUNDER: {coins: 500, text: "500 credits"},
        SKYHIGH: {coins: 750, text: "750 credits"},
        WELCOME: {coins: 300, text: "300 credits"},
        MAYDAY: {coins: 400, text: "400 credits"},
    };
    // Card colors by rarity (shop cards only).
    const LOOK = {
        common: {name: "Common", color: "#3fa34d"},
        rare: {name: "Rare", color: "#2a7de1"},
        epic: {name: "Epic", color: "#9b3fd1"},
        legendary: {name: "Legendary", color: "#e07b0a"},
    };
    let el = null, note = "", clock = 0;

    const shop = () => window.BitMarket;
    const skins = () => window.BitCustomization;
    const esc = s => String(s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));

    function dayKey(d = new Date()) {
        return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    }

    // The Monday that starts this week.
    function weekStart(d = new Date()) {
        const m = new Date(d.getFullYear(), d.getMonth(), d.getDate());
        m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
        return m;
    }

    // Small seeded random numbers, so the shop is the same on every device.
    function rng(seed) {
        let h = 2166136261;
        for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
        return () => {
            h += 0x6d2b79f5;
            let t = h;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function pickN(list, n, r) {
        const a = list.slice();
        for (let i = a.length - 1; i > 0; i--) {
            const j = Math.floor(r() * (i + 1));
            [a[i], a[j]] = [a[j], a[i]];
        }
        return a.slice(0, n);
    }

    function planeRarity(p) {
        return p.exclusive || p.price >= 20000 ? "legendary" : p.special || p.price >= 8000 ? "epic" : p.price >= 2000 ? "rare" : "common";
    }

    // Everything the shop can sell, as {kind, id, item, rarity, type, price}.
    function pool() {
        const m = shop(), S = skins();
        if (!m || !S) return [];
        return [
            ...(S.shopList || S.list).filter(s => s.price > 0).map(s => ({kind: "skin", id: s.id, item: s, rarity: s.rarity === "legendary" || s.rarity === "epic" || s.rarity === "rare" ? s.rarity : "common",
                type: s.anim ? "Animated pilot" : "Pilot", price: s.price})),
            ...m.planes.filter(p => p.price > 0 && !p.exclusive).map(p => ({kind: "plane", id: p.id, item: p, rarity: planeRarity(p), type: "Plane", price: p.price})),
            ...(m.shopPatterns || []).map(x => ({kind: "pattern", id: "pattern:" + x.id, item: x, rarity: x.rarity || "rare", type: "Pattern", price: x.price})),
            ...(m.shopPaints || []).map(p => ({kind: "paint", id: p.color, item: p, rarity: p.rarity, type: ({chrome: "Reflective paint", anim: "Animated paint", both: "Reflective + animated paint"})[p.finish] || "Paint", price: p.price})),
        ];
    }

    function offers() {
        const all = pool();
        if (!all.length) return [];
        const wk = weekStart();
        const rw = rng("bitplanes-week-" + dayKey(wk)), rd = rng("bitplanes-day-" + dayKey());
        const big = all.filter(o => o.rarity === "legendary" || o.rarity === "epic");
        // Featured (weekly): one big pilot, one big paint or plane, and one more big item.
        const weekly = pickN(big.filter(o => o.kind === "skin"), 1, rw).concat(pickN(big.filter(o => o.kind !== "skin"), 1, rw));
        weekly.push(...pickN(big.filter(o => !weekly.includes(o)), 1, rw));
        const left = all.filter(o => !weekly.includes(o));
        // Daily: two pilots and one plane, paint and pattern where there are enough, then anything to make six.
        const daily = [];
        for (const [k, n] of [["skin", 2], ["plane", 1], ["paint", 1], ["pattern", 1]]) daily.push(...pickN(left.filter(o => o.kind === k), n, rd));
        daily.push(...pickN(left.filter(o => !daily.includes(o)), 6 - daily.length, rd));
        daily.length = Math.min(daily.length, 6);
        return weekly.map(o => Object.assign({}, o, {section: "weekly"})).concat(daily.map(o => Object.assign({}, o, {section: "daily"})));
    }

    function owns(o) {
        if (o.kind === "plane") return shop().state().owned.includes(o.id);
        if (o.kind === "paint") return shop().ownsPaint(o.id);
        if (o.kind === "pattern") return shop().ownsPattern(o.item.id);
        return skins().state().owned.includes(o.id);
    }

    function buy(id) {
        const o = offers().find(x => x.id === id);
        if (!o || owns(o) || !shop().spend(o.price)) return false;
        if (o.kind === "plane") {
            shop().give(o.id);
            shop().selectPlane(o.id);
        } else if (o.kind === "paint") {
            shop().givePaint(o.id);
            shop().setPaint(o.id);
        } else if (o.kind === "pattern") {
            shop().givePattern(o.item.id);
            shop().setPattern(o.item.id);
        } else {
            skins().grant(o.id);
            skins().equip(o.id);
        }
        note = `Bought ${o.item.name} for ${o.price.toLocaleString()} credits.${o.kind === "paint" || o.kind === "pattern" ? " It's on your plane now; change planes and pick it in the Locker." : ""}`;
        render();
        return true;
    }

    function redeemed() {
        try {
            return JSON.parse(localStorage.getItem("redeemed") || "[]") || [];
        } catch (e) {
            return [];
        }
    }

    function redeem(text) {
        const code = String(text || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
        const c = CODES[code];
        if (!c) return {ok: false, text: "That code doesn't exist."};
        const used = redeemed();
        if (used.includes(code)) return {ok: false, text: "You already used that code."};
        used.push(code);
        try {
            localStorage.setItem("redeemed", JSON.stringify(used));
        } catch (e) {}
        if (c.coins && shop()) shop().addCoins(c.coins);
        if (window.BitStatistics && window.BitStatistics.addEarned) window.BitStatistics.addEarned(c.coins || 0);
        return {ok: true, text: `Code redeemed: ${c.text}!`};
    }

    function dailyLeft() {
        const now = new Date(), next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
        const s = Math.max(0, Math.floor((next - now) / 1000));
        const pad = n => String(n).padStart(2, "0");
        return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
    }

    function weeklyLeft() {
        const end = weekStart();
        end.setDate(end.getDate() + 7);
        const days = Math.ceil((end - new Date()) / 864e5);
        return `${days} Day${days === 1 ? "" : "s"}`;
    }

    function shortLeft() {
        const t = dailyLeft().split(":");
        return Number(t[0]) ? `${Number(t[0])} h ${Number(t[1])} min` : `${Number(t[1])} min`;
    }

    function art(o) {
        if (o.kind === "skin") return `<img class="is-skin" src="${skins().image(o.item)}" alt="">`;
        if (!window.bitPlaneImage) return "";
        const m = shop();
        if (o.kind === "paint") {
            const p = m.selected();
            return `<img class="is-plane" src="${window.bitPlaneImage(o.item.color, true, p.skin, "")}" alt="">`;
        }
        if (o.kind === "pattern") {
            const p = m.selected();
            return `<img class="is-plane" src="${window.bitPlaneImage(m.colorOf(p) || p.color, true, p.skin, o.item.id)}" alt="">`;
        }
        return `<img class="is-plane" src="${window.bitPlaneImage(o.item.color, true, o.item.skin, "")}" alt="">`;
    }

    // NEW! on items this device has never seen in the shop before.
    let seen = null, fresh = new Set();
    function markSeen(list) {
        if (!seen) {
            try {
                seen = new Set(JSON.parse(localStorage.getItem("shopSeen") || "[]"));
            } catch (e) {
                seen = new Set();
            }
            fresh = new Set(list.filter(o => !seen.has(o.kind + ":" + o.id)).map(o => o.kind + ":" + o.id));
        }
        let changed = false;
        for (const o of list) if (!seen.has(o.kind + ":" + o.id)) (seen.add(o.kind + ":" + o.id)), (changed = true);
        if (changed) {
            try {
                localStorage.setItem("shopSeen", JSON.stringify([...seen]));
            } catch (e) {}
        }
    }

    function ribbon(o) {
        if (o.kind === "paint" && o.item.finish) return ({chrome: "REFLECTIVE!", anim: "ANIMATED!", both: "REFLECTIVE + ANIMATED!", galaxy: "GALAXY!"})[o.item.finish];
        if (o.kind === "skin" && o.item.anim) return "ANIMATED!";
        if (fresh.has(o.kind + ":" + o.id)) return "NEW!";
        return "";
    }

    function card(o) {
        const have = owns(o), coins = shop().state().coins, look = LOOK[o.rarity] || LOOK.common;
        const rb = ribbon(o);
        return `<button type="button" class="is-card ${o.section} ${o.rarity} ${have ? "have" : ""}" data-buy="${esc(o.id)}" style="--rar: ${look.color}"
                ${have || coins < o.price ? "aria-disabled=\"true\"" : ""} title="${esc(o.item.desc || o.item.name)} · ${look.name}">
            ${rb ? `<span class="is-ribbon">${rb}</span>` : ""}
            <span class="is-art">${art(o)}</span>
            <span class="is-label"><b>${esc(o.item.name)}</b><small>${o.type} · ${look.name}</small></span>
            <span class="is-price">${have ? "✓ Owned" : `<i class="coin"></i> ${o.price.toLocaleString()}`}</span>
        </button>`;
    }

    function render() {
        renderSide();
        if (!el || el.hidden) return;
        const list = offers(), coins = shop().state().coins;
        markSeen(list);
        const typed = el.querySelector(".is-code") ? el.querySelector(".is-code").value : "";
        el.querySelector(".is-body").innerHTML = `
            ${note ? `<p class="is-note">${esc(note)}</p>` : ""}
            <div class="is-sections">
                <section class="is-section is-weekly">
                    <div class="is-bar"><span>Featured Items</span><b class="is-week-time">⏱ ${weeklyLeft().toUpperCase()}</b></div>
                    <div class="is-grid weekly">${list.filter(o => o.section === "weekly").map(card).join("")}</div>
                </section>
                <section class="is-section is-daily">
                    <div class="is-bar"><span>Daily Items</span><b>⏱ <span class="is-day-time">${dailyLeft()}</span></b></div>
                    <div class="is-grid daily">${list.filter(o => o.section === "daily").map(card).join("")}</div>
                </section>
            </div>
            <p class="is-foot">These items are looks only and give no advantage in the air. Planes fly the same whether you buy them here or in the Aircraft Market. Battle Pass rewards are never sold here.</p>
            <div class="is-redeem">
                <b>🎁 Redeem a code</b>
                <input type="text" class="is-code" maxlength="20" placeholder="Code" autocomplete="off" spellcheck="false" value="${esc(typed)}">
                <button type="button" class="is-go">Redeem</button>
            </div>`;
        el.querySelectorAll(".coin-count").forEach(c => (c.textContent = coins.toLocaleString()));
    }

    function renderSide() {
        const box = document.querySelector(".side-shop-list");
        const timer = document.querySelector(".side-shop-time");
        if (timer) timer.textContent = shortLeft();
        if (!box || !shop() || !skins()) return;
        const list = offers().slice(0, 3);
        const key = dayKey() + list.map(o => o.id + owns(o)).join();
        if (box.dataset.key === key) return;
        box.dataset.key = key;
        box.innerHTML = list.map(o => `<button type="button" class="side-shop-item open-itemshop" title="${esc(o.item.name)}" style="--rar: ${(LOOK[o.rarity] || LOOK.common).color}">
            ${art(o)}<span>${o.section === "weekly" ? "WEEKLY" : "DAILY"}</span></button>`).join("");
    }

    function tickClock() {
        if (!el || el.hidden) return;
        const d = el.querySelector(".is-day-time");
        if (d) d.textContent = dailyLeft();
        if (dailyLeft() === "00:00:00") setTimeout(render, 1500);
    }

    function open() {
        note = "";
        el.hidden = false;
        const nav = document.querySelector(".lobby-nav");
        const r = nav && nav.getBoundingClientRect();
        el.style.top = r && r.bottom > 0 ? Math.round(r.bottom + 8) + "px" : "";
        el.classList.toggle("under-nav", !!(r && r.bottom > 0));
        document.querySelectorAll(".lobby-nav .nav-tab").forEach(t => t.classList.toggle("active", t.classList.contains("open-itemshop")));
        render();
        clearInterval(clock);
        clock = setInterval(tickClock, 1000);
    }

    function close() {
        el.hidden = true;
        document.querySelectorAll(".lobby-nav .nav-tab").forEach((t, i) => t.classList.toggle("active", i === 0));
        clearInterval(clock);
    }

    function init() {
        el = document.createElement("div");
        el.className = "itemshop";
        el.hidden = true;
        el.innerHTML = `<div class="is-panel" role="dialog" aria-label="Item Shop">
            <div class="shop-header"><h2>Item Shop</h2>
                <span class="wallet"><i class="coin"></i> <span class="coin-count">0</span></span>
                <button type="button" class="close-shop is-close" aria-label="Close">×</button></div>
            <div class="is-body"></div>
        </div>`;
        document.body.appendChild(el);
        el.addEventListener("click", ev => {
            const t = ev.target;
            if (t === el || t.closest(".is-close")) return close();
            const b = t.closest(".is-card");
            if (b) {
                if (b.getAttribute("aria-disabled")) {
                    const o = offers().find(x => x.id === b.dataset.buy);
                    note = o && owns(o) ? `You already own ${o.item.name}.` : o ? `You need ${(o.price - shop().state().coins).toLocaleString()} more credits for ${o.item.name}.` : "";
                    return render();
                }
                return buy(b.dataset.buy);
            }
            if (t.closest(".is-go")) {
                const input = el.querySelector(".is-code");
                note = redeem(input.value).text;
                input.value = "";
                render();
            }
        });
        el.addEventListener("keydown", ev => {
            if (ev.key === "Enter" && ev.target.classList.contains("is-code")) el.querySelector(".is-go").click();
        });
        document.addEventListener("keydown", ev => ev.key === "Escape" && !el.hidden && close());
        document.addEventListener("click", ev => {
            if (!ev.target.closest) return;
            if (ev.target.closest(".open-itemshop")) return open();
            // Another top-row tab closes the shop page.
            if (!el.hidden && ev.target.closest(".lobby-nav .nav-tab")) close();
        });
        renderSide();
        setInterval(renderSide, 30000);
        if (shop()) shop().onChange(render);
        if (skins()) skins().onChange(render);
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else init();

    return {open, offers, buy, redeem, pool, codes: () => Object.keys(CODES)};
})();
