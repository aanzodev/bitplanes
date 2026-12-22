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

    function items() {
        const m = shop(), S = skins(), st = m.state(), p = m.selected();
        if (tab === "pilot") {
            const owned = S.state().owned;
            return S.list.filter(s => owned.includes(s.id)).map(s => ({
                id: s.id, name: s.name, on: S.selected().id === s.id, img: S.image(s), season: s.season || "",
                sub: S.rarity[s.rarity].name, color: S.rarity[s.rarity].color,
            }));
        }
        if (tab === "plane") {
            return m.planes.filter(x => st.owned.includes(x.id)).map(x => ({
                id: x.id, name: x.name, on: x.id === p.id, img: planeImg(x), wide: true, mastery: window.BitMastery && window.BitMastery.info(x.id),
                sub: x.exclusive ? "Exclusive" : x.special ? "Special" : "Plane", color: x.exclusive ? "#e5a50a" : x.special ? "#8e44ad" : "#2a7de1",
            }));
        }
        if (tab === "paint") {
            const current = (st.paint && st.paint[p.id]) || null;
            return m.paints.map(x => ({
                id: x.color || "", name: x.name, on: (x.color || null) === current, img: planeImg(p, x.color || null), wide: true, season: x.season || "",
                sub: (x.season ? `Season ${x.season.slice(1)}` : x.price ? "Item Shop" : "") + (x.admin ? "Admin exclusive" : "") + (x.finish ? `${x.season || x.price || x.admin ? " · " : ""}${({chrome: "reflective", anim: "animated", both: "reflective + animated", galaxy: "galaxy"})[x.finish]}` : "") || (x.mastery ? `Mastery ${x.mastery}` : x.color ? "Paint" : "Factory"), color: x.season ? "#18c8ff" : x.color || p.color, swatch: x.color || p.color, masteryPaint: !!x.mastery, admin: !!x.admin,
            }));
        }
        const pat = m.patternOf(p);
        return m.patterns.map(x => ({id: x.id, name: x.name, on: x.id === pat, img: planeImg(p, undefined, x.id), wide: true, sub: "Pattern", color: "#2a7de1"}));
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
        const m = shop(), S = skins(), p = m.selected(), skin = S.selected();
        const list = items();
        setTimeout(() => {
            const stage = el.querySelector(".lk-stage");
            if (stage) window.BitHangar.mount(stage, {shape: p.skin || "", color: m.colorOf(p) || p.color, id: p.id, pattern: m.patternOf(p) || ""})
                .then(ok => ok || stage.closest(".lk-preview").classList.remove("lk-hangar"));
        });
        const hangar = tab !== "pilot" && window.BitHangar;
        const fin = window.BitCatalog.finishName ? window.BitCatalog.finishName(m.colorOf(p)) : "";
        el.querySelector(".lk-body").innerHTML = `
            <div class="lk-preview ${hangar ? "lk-hangar" : ""}">
                ${hangar ? `<div class="lk-stage"></div><span class="lk-drag">Drag to turn${fin ? ` · ${esc(fin)} paint` : ""}</span>
                    <button type="button" class="lk-photo" title="Save a picture of your plane">📸</button>` : ""}
                <img class="lk-hero" src="${S.image(skin)}" alt="${esc(skin.name)}">
                <img class="lk-plane" src="${planeImg(p)}" alt="${esc(p.name)}">
                <div class="lk-loadout">
                    <span><small>Pilot</small><b>${esc(skin.name)}</b></span>
                    <span><small>Plane</small><b>${esc(p.name)}</b></span>
                </div>
            </div>
            <div class="lk-main">
                <div class="lk-tabs">${TABS.map(t => `<button type="button" class="lk-tab ${t.id === tab ? "on" : ""}" data-tab="${t.id}">${t.icon} ${t.name}</button>`).join("")}</div>
                <p class="lk-note">${tab === "plane" ? "★ is plane mastery: fly a plane and shoot down planes with it to level it up. Levels 3, 6 and 10 unlock mastery paints. " : ""}${tab === "paint" || tab === "pattern" ? `For your ${esc(p.name)}. ` : ""}${list.length} item${list.length === 1 ? "" : "s"}.</p>
                <div class="lk-buy">
                    <button type="button" class="open-market lk-buy-btn">✈ Buy planes &amp; upgrades</button>
                    <button type="button" class="open-customization lk-buy-btn">🧑‍✈️ Buy pilots</button>
                    <button type="button" class="open-itemshop lk-buy-btn">🛒 Item Shop</button>
                </div>
                <div class="lk-grid ${list[0] && list[0].wide ? "wide" : ""}">${list.map(it => `
                    <button type="button" class="lk-item ${it.on ? "on" : ""}" data-id="${esc(it.id)}" style="--rar: ${it.color}" title="${esc(it.name)}">
                        ${it.season ? `<span class="lk-season">${it.season.toUpperCase()}</span>` : ""}${it.masteryPaint ? `<span class="lk-season lk-mastery">★</span>` : ""}${it.admin ? `<span class="lk-season lk-admin">ADMIN</span>` : ""}
                        ${it.mastery ? `<span class="lk-mlevel" title="Mastery ${it.mastery.level}: ${it.mastery.max ? "max" : it.mastery.next + " points to the next level"}">★${it.mastery.level}<i style="width: ${Math.round(it.mastery.frac * 100)}%"></i></span>` : ""}
                        ${it.swatch ? `<span class="lk-swatch" style="background: ${it.swatch}"></span>` : ""}
                        <span class="lk-art"><img src="${it.img}" alt=""></span>
                        <b>${esc(it.name)}</b><small>${it.on ? "Equipped" : esc(it.sub)}</small>
                    </button>`).join("")}</div>
            </div>`;
    }

    function open(which) {
        if (which) tab = which;
        el.hidden = false;
        render();
    }

    function init() {
        el = document.createElement("div");
        el.className = "locker panel-backdrop";
        el.hidden = true;
        el.innerHTML = `<div class="panel lk-panel" role="dialog" aria-label="Locker">
            <div class="shop-header"><h2>Locker</h2><button type="button" class="close-shop lk-close" aria-label="Close">×</button></div>
            <div class="lk-body"></div>
        </div>`;
        document.body.appendChild(el);
        el.addEventListener("click", ev => {
            const t = ev.target;
            if (t === el || t.closest(".lk-close")) return (el.hidden = true);
            if (t.closest(".lk-buy-btn")) el.hidden = true;
            if (t.closest(".lk-photo") && window.BitShare) return window.BitShare.savePicture(window.BitHangar.snapshot(), "bitplanes-" + shop().selected().id);
            const tb = t.closest(".lk-tab");
            if (tb) {
                tab = tb.dataset.tab;
                return render();
            }
            const it = t.closest(".lk-item");
            if (it) pick(it.dataset.id);
        });
        document.addEventListener("keydown", ev => ev.key === "Escape" && (el.hidden = true));
        document.querySelectorAll(".open-locker").forEach(b => b.addEventListener("click", () => open()));
        if (shop()) shop().onChange(render);
        if (skins()) skins().onChange(render);
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else init();

    window.BitLocker = {open};
})();
