// Item Shop: a new set of discounted planes and pilots every day (local
// midnight), the same for everyone on the same day. Also redeem codes.
window.BitItemShop = (function () {
    const CODES = {
        BITPLANES: {coins: 1000, text: "1,000 credits"},
        THUNDER: {coins: 500, text: "500 credits"},
        SKYHIGH: {coins: 750, text: "750 credits"},
        WELCOME: {coins: 300, text: "300 credits"},
        MAYDAY: {coins: 400, text: "400 credits"},
    };
    let el = null, note = "";

    const shop = () => window.BitMarket;
    const skins = () => window.BitCustomization;
    const esc = s => String(s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));

    function today() {
        const d = new Date();
        return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    }

    // Small seeded random numbers, so a day's shop is the same on every device.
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

    function offers() {
        const r = rng("bitplanes-shop-" + today()), m = shop(), S = skins();
        if (!m || !S) return [];
        const planes = m.planes.filter(p => p.price > 0 && !p.exclusive);
        const pilots = (S.shopList || S.list).filter(s => s.price > 0);
        const fancy = pilots.filter(s => s.rarity === "legendary" || s.rarity === "epic");
        const featured = pickN(fancy, 1, r);
        const rest = pickN(pilots.filter(s => !featured.includes(s)), 3, r);
        const off = (lo, hi) => Math.round((lo + r() * (hi - lo)) / 5) * 5;
        return [
            ...featured.map(s => ({kind: "skin", id: s.id, off: off(30, 45), featured: true})),
            ...pickN(planes, 2, r).map(p => ({kind: "plane", id: p.id, off: off(15, 30)})),
            ...rest.map(s => ({kind: "skin", id: s.id, off: off(10, 30)})),
        ].map(o => {
            const item = o.kind === "plane" ? m.planes.find(p => p.id === o.id) : S.get(o.id);
            return Object.assign(o, {item, price: Math.round(item.price * (1 - o.off / 100) / 10) * 10});
        });
    }

    function owns(o) {
        return o.kind === "plane" ? shop().state().owned.includes(o.id) : skins().state().owned.includes(o.id);
    }

    function buy(id) {
        const o = offers().find(x => x.id === id);
        if (!o || owns(o) || !shop().spend(o.price)) return false;
        if (o.kind === "plane") {
            shop().give(o.id);
            shop().selectPlane(o.id);
        } else {
            skins().grant(o.id);
            skins().equip(o.id);
        }
        note = `Bought ${o.item.name} for ${o.price.toLocaleString()} credits.`;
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

    function timeLeft() {
        const now = new Date(), next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
        const ms = next - now, h = Math.floor(ms / 36e5), m = Math.floor(ms / 6e4) % 60;
        return h ? `${h} h ${m} min` : `${m} min`;
    }

    function art(o) {
        if (o.kind === "skin") return `<img class="is-skin" src="${skins().image(o.item)}" alt="">`;
        return window.bitPlaneImage ? `<img class="is-plane" src="${window.bitPlaneImage(o.item.color, true, o.item.skin, "")}" alt="">` : "";
    }

    function card(o) {
        const have = owns(o), coins = shop().state().coins;
        const r = o.kind === "skin" ? skins().rarity[o.item.rarity] : {name: o.item.special ? "Special plane" : "Plane", color: o.item.special ? "#8e44ad" : "#2a7de1"};
        return `<div class="is-card ${o.featured ? "featured" : ""} ${have ? "have" : ""}" style="--rar: ${r.color}">
            <span class="is-off">-${o.off}%</span>
            <div class="is-art">${art(o)}</div>
            <b>${esc(o.item.name)}</b>
            <small>${r.name}${o.kind === "skin" ? " pilot" : ""}</small>
            ${have ? `<span class="is-owned">✓ Owned</span>` : `<button type="button" class="is-buy" data-buy="${o.id}" ${coins < o.price ? "disabled" : ""}>
                <s>${o.item.price.toLocaleString()}</s> ${o.price.toLocaleString()} <i class="coin"></i></button>`}
        </div>`;
    }

    function render() {
        renderSide();
        if (!el || el.hidden) return;
        const list = offers(), coins = shop().state().coins;
        const typed = el.querySelector(".is-code") ? el.querySelector(".is-code").value : "";
        el.querySelector(".is-body").innerHTML = `
            <p class="is-timer">New items in <b>${timeLeft()}</b>. Every pilot gets the same shop today.</p>
            ${note ? `<p class="is-note">${esc(note)}</p>` : ""}
            <div class="is-grid">${list.map(card).join("")}</div>
            <div class="is-redeem">
                <b>🎁 Redeem a code</b>
                <input type="text" class="is-code" maxlength="20" placeholder="Code" autocomplete="off" spellcheck="false" value="${esc(typed)}">
                <button type="button" class="is-go">Redeem</button>
            </div>`;
        el.querySelectorAll(".coin-count").forEach(c => (c.textContent = coins.toLocaleString()));
    }

    function renderSide() {
        const box = document.querySelector(".side-shop-list");
        if (!box || !shop() || !skins()) return;
        const list = offers().slice(0, 3);
        const key = today() + list.map(o => o.id + owns(o)).join();
        if (box.dataset.key === key) return;
        box.dataset.key = key;
        box.innerHTML = list.map(o => `<button type="button" class="side-shop-item open-itemshop" title="${esc(o.item.name)}">
            ${art(o)}<span>-${o.off}%</span></button>`).join("");
    }

    function open() {
        note = "";
        el.hidden = false;
        render();
    }

    function init() {
        el = document.createElement("div");
        el.className = "itemshop panel-backdrop";
        el.hidden = true;
        el.innerHTML = `<div class="panel is-panel" role="dialog" aria-label="Item Shop">
            <div class="shop-header"><h2>Item Shop</h2>
                <span class="wallet"><i class="coin"></i> <span class="coin-count">0</span></span>
                <button type="button" class="close-shop is-close" aria-label="Close">×</button></div>
            <div class="is-body"></div>
        </div>`;
        document.body.appendChild(el);
        el.addEventListener("click", ev => {
            const t = ev.target;
            if (t === el || t.closest(".is-close")) return (el.hidden = true);
            const b = t.closest(".is-buy");
            if (b) return buy(b.dataset.buy);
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
        document.addEventListener("keydown", ev => ev.key === "Escape" && (el.hidden = true));
        document.addEventListener("click", ev => {
            if (ev.target.closest && ev.target.closest(".open-itemshop")) open();
        });
        const timer = document.querySelector(".side-shop-time");
        const tick = () => {
            if (timer) timer.textContent = timeLeft();
            render();
        };
        tick();
        setInterval(tick, 30000);
        if (shop()) shop().onChange(render);
        if (skins()) skins().onChange(render);
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else init();

    return {open, offers, buy, redeem, codes: () => Object.keys(CODES)};
})();
