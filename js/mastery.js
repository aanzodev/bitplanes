// Plane mastery: every plane levels up (1 to 10) the more you fly it and the
// more you shoot down with it. Levels 3, 6 and 10 unlock mastery paints for
// that plane only.
window.BitMastery = (function () {
    const LEVELS = [0, 40, 120, 250, 420, 650, 950, 1350, 1850, 2500];
    const PAINTS = [
        {level: 3, name: "Bronze Mastery", color: "#b0743a", mastery: 3},
        {level: 6, name: "Silver Mastery", color: "#cfd6dd", mastery: 6},
        {level: 10, name: "Gold Mastery", color: "#e6b422", mastery: 10},
    ];
    let announced = {};
    try {
        announced = JSON.parse(localStorage.getItem("masterySeen") || "{}") || {};
    } catch (e) {}

    function stats() {
        return window.BitStatistics && window.BitStatistics.get ? window.BitStatistics.get() : null;
    }

    // Points: one per 6 seconds in the air, 10 per elimination.
    function points(id) {
        const s = stats();
        if (!s) return 0;
        return Math.floor(((s.planeSeconds && s.planeSeconds[id]) || 0) / 6 + ((s.planeKills && s.planeKills[id]) || 0) * 10);
    }

    function info(id) {
        const pts = points(id);
        let level = 1;
        while (level < LEVELS.length && pts >= LEVELS[level]) level++;
        const max = level >= LEVELS.length;
        const from = LEVELS[level - 1], to = max ? from : LEVELS[level];
        return {level, points: pts, frac: max ? 1 : (pts - from) / (to - from), next: max ? 0 : to - pts, max};
    }

    function paintsFor(id) {
        const l = info(id).level;
        return PAINTS.filter(p => l >= p.level);
    }

    function check() {
        const shop = window.BitMarket, P = window.BitProgress;
        if (!shop || !stats()) return;
        let changed = false;
        for (const id of shop.state().owned) {
            const l = info(id).level, seen = announced[id];
            if (seen === undefined) {
                announced[id] = l;
                changed = true;
            } else if (l > seen) {
                announced[id] = l;
                changed = true;
                const plane = shop.planes.find(p => p.id === id);
                const paint = PAINTS.find(p => p.level === l);
                if (P && plane) P.toast(`<span class="toast-big">MASTERY ${l}</span> ${plane.name}${paint ? `<br><small>New paint for this plane: ${paint.name}</small>` : ""}`, "level", 4200);
            }
        }
        if (changed) {
            try {
                localStorage.setItem("masterySeen", JSON.stringify(announced));
            } catch (e) {}
        }
    }

    function init() {
        // The first check only records levels; later ones announce new levels.
        setInterval(check, 5000);
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else setTimeout(init, 0);

    return {info, paintsFor, paints: PAINTS, levels: LEVELS};
})();
