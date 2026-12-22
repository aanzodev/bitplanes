// Locker: everything you own in one place. Pick your pilot, plane, paint
// and pattern; it all applies right away.
(function () {
    const TABS = [
        {id: "pilot", name: "Pilot", icon: "🧑‍✈️"},
        {id: "plane", name: "Plane", icon: "✈"},
        {id: "paint", name: "Paint", icon: "🎨"},
        {id: "pattern", name: "Pattern", icon: "🐯"},
    ];
    let el = null, tab = "pilot";

    const shop = () => window.BitMarket;
    const skins = () => window.BitCustomization;
    const esc = s => String(s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));

    function planeImg(p, color, pattern) {
        const m = shop();
        if (!window.bitPlaneImage) return "";
        return window.bitPlaneImage(color === undefined ? m.colorOf(p) : color || p.color, true, p.skin, pattern === undefined ? m.patternOf(p) : pattern);
    }

    function items(t = tab) {
        const m = shop(), S = skins(), st = m.state(), p = m.selected();
        if (t === "pilot") {
            const owned = S.state().owned;
            return S.list.filter(s => owned.includes(s.id)).map(s => ({
                id: s.id, name: s.name, on: S.selected().id === s.id, img: S.image(s), season: s.season || "",
                sub: S.rarity[s.rarity].name, color: S.rarity[s.rarity].color, rar: /season|pass/.test(s.rarity) ? "pass" : s.rarity, rarName: S.rarity[s.rarity].name,
            }));
        }
        if (t === "plane") {
            return m.planes.filter(x => st.owned.includes(x.id)).map(x => ({
                id: x.id, name: x.name, on: x.id === p.id, img: planeImg(x), wide: true, mastery: window.BitMastery && window.BitMastery.info(x.id),
                sub: x.exclusive ? "Exclusive" : x.special ? "Special" : "Plane", color: x.exclusive ? "#e5a50a" : x.special ? "#8e44ad" : "#2a7de1",
                rar: x.exclusive ? "legendary" : x.special ? "epic" : x.price >= 2000 ? "rare" : "common", rarName: x.exclusive ? "Exclusive" : x.special ? "Special" : x.price >= 2000 ? "Rare" : "Common",
            }));
        }
        if (t === "paint") {
            const current = (st.paint && st.paint[p.id]) || null;
            return m.paints.map(x => ({
                id: x.color || "", name: x.name, on: (x.color || null) === current, img: planeImg(p, x.color || null), wide: true, season: x.season || "",
                sub: (x.season ? `Season ${x.season.slice(1)}` : x.price ? "Item Shop" : "") + (x.admin ? "Admin exclusive" : "") + (x.finish ? `${x.season || x.price || x.admin ? " · " : ""}${({chrome: "reflective", anim: "animated", both: "reflective + animated", galaxy: "galaxy"})[x.finish]}` : "") || (x.mastery ? `Mastery ${x.mastery}` : x.color ? "Paint" : "Factory"), color: x.season ? "#18c8ff" : x.color || p.color, swatch: x.color || p.color, masteryPaint: !!x.mastery, admin: !!x.admin,
                rar: x.admin ? "admin" : x.season ? "pass" : x.rarity || (x.mastery ? "epic" : "paint"), paintColor: x.color || p.color, rarName: x.admin ? "Admin" : x.season ? "Battle Pass" : x.rarity ? x.rarity[0].toUpperCase() + x.rarity.slice(1) : x.mastery ? "Mastery" : "Common",
            }));
        }
        const pat = m.patternOf(p);
        return m.ownedPatterns().map(x => ({id: x.id, name: x.name, on: x.id === pat, img: planeImg(p, undefined, x.id), wide: true, sub: x.season ? "Battle Pass" : "Pattern", color: "#2a7de1",
            season: x.season, rar: x.season ? "pass" : x.rarity || (x.id ? "rare" : "common"), rarName: x.season ? "Battle Pass" : x.rarity ? x.rarity[0].toUpperCase() + x.rarity.slice(1) : x.id ? "Rare" : "Common"}));
    }

    function pick(id) {
        const m = shop();
        if (tab === "pilot") skins().equip(id);
        else if (tab === "plane") m.selectPlane(id);
        else if (tab === "paint") m.setPaint(id || null);
        else m.setPattern(id);
        if (window.BitOnline && window.BitOnline.role === "guest" && window.BitOnline.sendToHost) window.BitOnline.sendToHost({t: "loadout", l: m.loadout()});
        render();
    }

    function render() {
        if (!el || el.hidden) return;
        const m = shop(), S = skins(), p = m.selected();
        const lists = Object.fromEntries(TABS.map(t => [t.id, items(t.id)]));
        const list = lists[tab], T = TABS.find(t => t.id === tab);
        const on = list.find(it => it.on) || list[0];
        const slot = t => {
            const l = lists[t.id], cur = l.find(it => it.on) || l[0] || {};
            return `<button type="button" class="lk-tab lk-slot ${t.id} ${t.id === tab ? "on" : ""} rar-${cur.rar || "common"}" ${cur.paintColor ? `style="--paint: ${cur.paintColor}"` : ""} data-tab="${t.id}" title="${t.name}: ${esc(cur.name || "")}">
                <span class="lk-slot-art">${cur.img ? `<img src="${cur.img}" alt="">` : ""}</span>
                <span class="lk-slot-name"><small>${t.icon} ${t.name}</small><b>${esc(cur.name || "")}</b></span>
            </button>`;
        };
        el.querySelector(".lk-body").innerHTML = `
            <div class="lk-page">
                <div class="lk-left">
                    <div class="lk-heading"><span>Loadout</span><b>${T.name}</b></div>
                    <div class="lk-slots">${TABS.map(slot).join("")}</div>
                    <p class="lk-note">${list.length} ${T.name.toLowerCase()}${list.length === 1 ? "" : "s"} owned${tab === "paint" || tab === "pattern" ? ` · for your ${esc(p.name)}` : ""}${tab === "plane" ? " · ★ is plane mastery: levels 3, 6 and 10 unlock mastery paints" : ""}</p>
                    <div class="lk-grid ${list[0] && list[0].wide ? "wide" : ""}">${list.map(it => `
                        <button type="button" class="lk-item ${it.on ? "on" : ""} rar-${it.rar || "common"}" ${it.paintColor ? `style="--paint: ${it.paintColor}"` : ""} data-id="${esc(it.id)}" data-img="${esc(it.img)}" data-name="${esc(it.name)}"
                                data-rar="${esc(it.rar || "common")}" data-paint="${esc(it.paintColor || "")}" data-label="${esc((it.rarName || it.sub || "").toUpperCase() + " | " + T.name.toUpperCase())}" title="${esc(it.name)} · ${esc(it.sub)}">
                            ${it.season ? `<span class="lk-season">${it.season.toUpperCase()}</span>` : ""}${it.masteryPaint ? `<span class="lk-season lk-mastery">★</span>` : ""}${it.admin ? `<span class="lk-season lk-admin">ADMIN</span>` : ""}
                            ${it.mastery ? `<span class="lk-mlevel" title="Mastery ${it.mastery.level}: ${it.mastery.max ? "max" : it.mastery.next + " points to the next level"}">★${it.mastery.level}<i style="width: ${Math.round(it.mastery.frac * 100)}%"></i></span>` : ""}
                            <span class="lk-art"><img src="${it.img}" alt="" loading="lazy"></span>
                            <b>${esc(it.name)}</b>${it.on ? `<i class="lk-on">✓</i>` : ""}
                        </button>`).join("")}</div>
                    <div class="lk-buy">
                        <button type="button" class="open-market lk-buy-btn">✈ Buy planes &amp; upgrades</button>
                        <button type="button" class="open-customization lk-buy-btn">🧑‍✈️ Buy pilots</button>
                        <button type="button" class="open-itemshop lk-buy-btn">🛒 Item Shop</button>
                    </div>
                </div>
                <div class="lk-show ${tab === "pilot" ? "pilot" : "plane"}">
                    <span class="lk-platform"></span>
                    <img class="lk-big" src="${on ? on.img : ""}" alt="">
                    <div class="lk-banner rar-${on ? on.rar || "common" : "common"}" ${on && on.paintColor ? `style="--paint: ${on.paintColor}"` : ""}>
                        <small>${on ? esc((on.rarName || on.sub || "").toUpperCase() + " | " + T.name.toUpperCase()) : ""}</small>
                        <b>${on ? esc(on.name) : ""}</b>
                    </div>
                </div>
            </div>`;
    }

    // Hovering an item shows it big on the right without equipping it.
    function showcase(it) {
        const show = el.querySelector(".lk-show");
        if (!show) return;
        const src = it ? it.dataset : null, cur = el.querySelector(".lk-item.on") || el.querySelector(".lk-item");
        const d = src || (cur && cur.dataset);
        if (!d) return;
        show.querySelector(".lk-big").src = d.img;
        const ban = show.querySelector(".lk-banner");
        ban.className = "lk-banner rar-" + (d.rar || "common");
        ban.style.setProperty("--paint", d.paint || "");
        ban.querySelector("small").textContent = d.label;
        ban.querySelector("b").textContent = d.name;
    }

    function open(which) {
        if (which) tab = which;
        el.hidden = false;
        // A full page under the top row, like the Item Shop.
        const nav = document.querySelector(".lobby-nav"), r = nav && nav.getBoundingClientRect();
        el.style.top = r && r.bottom > 0 ? Math.round(r.bottom + 8) + "px" : "";
        document.querySelectorAll(".lobby-nav .nav-tab").forEach(t => t.classList.toggle("active", t.classList.contains("open-locker")));
        render();
    }

    function close() {
        el.hidden = true;
        document.querySelectorAll(".lobby-nav .nav-tab").forEach((t, i) => t.classList.toggle("active", i === 0));
    }

    function init() {
        el = document.createElement("div");
        el.className = "locker panel-backdrop lk-full";
        el.hidden = true;
        el.innerHTML = `<div class="lk-panel" role="dialog" aria-label="Locker">
            <button type="button" class="close-shop lk-close" aria-label="Close">×</button>
            <div class="lk-body"></div>
        </div>`;
        document.body.appendChild(el);
        el.addEventListener("click", ev => {
            const t = ev.target;
            if (t === el || t.closest(".lk-close")) return close();
            if (t.closest(".lk-buy-btn")) close();
            const tb = t.closest(".lk-tab");
            if (tb) {
                tab = tb.dataset.tab;
                return render();
            }
            const it = t.closest(".lk-item");
            if (it) pick(it.dataset.id);
        });
        el.addEventListener("mouseover", ev => {
            const it = ev.target.closest && ev.target.closest(".lk-item");
            if (it) showcase(it);
        });
        el.addEventListener("mouseout", ev => {
            if (ev.target.closest && ev.target.closest(".lk-grid") && !(ev.relatedTarget && ev.relatedTarget.closest && ev.relatedTarget.closest(".lk-grid"))) showcase(null);
        });
        document.addEventListener("keydown", ev => ev.key === "Escape" && !el.hidden && close());
        // Another top-row tab closes the Locker page.
        document.addEventListener("click", ev => {
            const t = ev.target.closest && ev.target.closest(".lobby-nav .nav-tab");
            if (t && !el.hidden && !t.classList.contains("open-locker")) close();
        });
        document.querySelectorAll(".open-locker").forEach(b => b.addEventListener("click", () => open(b.dataset.lockerTab)));
        if (shop()) shop().onChange(render);
        if (skins()) skins().onChange(render);
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else init();

    window.BitLocker = {open};
})();
