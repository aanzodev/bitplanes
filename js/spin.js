window.BitSpin = (function () {
    const KEY = "dailySpin";
    const PRIZES = [
        {coins: 100, weight: 22, color: "#3aa7f0"},
        {coins: 250, weight: 18, color: "#7b2ff7"},
        {coins: 150, weight: 20, color: "#2e9e44"},
        {coins: 500, weight: 12, color: "#ff7a00"},
        {coins: 200, weight: 18, color: "#1f4fd1"},
        {coins: 1000, weight: 6, color: "#e8202e"},
        {coins: 300, weight: 14, color: "#00a8b5"},
        {coins: 2000, weight: 2, color: "#d4a017"},
    ];
    let el, spinning = false, angle = 0;

    function today() {
        return new Date().toLocaleDateString("en-CA");
    }

    function last() {
        try {
            return (JSON.parse(localStorage.getItem(KEY) || "{}") || {}).last || "";
        } catch (e) {
            return "";
        }
    }

    function ready() {
        return last() !== today();
    }

    function pick() {
        const total = PRIZES.reduce((s, p) => s + p.weight, 0);
        let r = Math.random() * total;
        for (let i = 0; i < PRIZES.length; i++) {
            r -= PRIZES[i].weight;
            if (r < 0) return i;
        }
        return 0;
    }

    function wheelStyle() {
        const n = PRIZES.length, step = 360 / n;
        return "conic-gradient(" + PRIZES.map((p, i) => `${p.color} ${i * step}deg ${(i + 1) * step}deg`).join(", ") + ")";
    }

    function refresh() {
        document.querySelectorAll(".spin-dot").forEach(d => (d.hidden = !ready()));
        if (!el) return;
        const btn = el.querySelector(".spin-go");
        btn.disabled = spinning || !ready();
        btn.textContent = ready() ? "Spin!" : "Come back tomorrow";
    }

    function spin() {
        if (spinning || !ready()) return;
        spinning = true;
        try {
            localStorage.setItem(KEY, JSON.stringify({last: today()}));
        } catch (e) {}
        refresh();
        const i = pick(), n = PRIZES.length, step = 360 / n;
        const target = 360 - (i * step + step / 2);
        angle += 360 * 5 + ((target - (angle % 360)) + 360) % 360;
        const wheel = el.querySelector(".spin-wheel");
        wheel.style.transform = `rotate(${angle}deg)`;
        el.querySelector(".spin-result").textContent = "";
        setTimeout(() => {
            spinning = false;
            const prize = PRIZES[i].coins;
            if (window.BitMarket) window.BitMarket.addCoins(prize);
            if (window.BitStatistics && window.BitStatistics.addEarned) window.BitStatistics.addEarned(prize);
            el.querySelector(".spin-result").innerHTML = `You won <b>${prize.toLocaleString()}</b> <i class="coin"></i>!`;
            refresh();
        }, 4200);
    }

    function build() {
        el = document.createElement("div");
        el.className = "spin panel-backdrop";
        el.hidden = true;
        const n = PRIZES.length, step = 360 / n;
        el.innerHTML = `<div class="panel spin-panel" role="dialog" aria-label="Daily Spin">
            <div class="shop-header"><h2>Daily Spin</h2><button type="button" class="close-shop spin-close" aria-label="Close">×</button></div>
            <p class="shop-note">One free spin every day. Big prizes are rarer.</p>
            <div class="spin-stage">
                <div class="spin-pointer"></div>
                <div class="spin-wheel" style="background: ${wheelStyle()}">
                    ${PRIZES.map((p, i) => `<span style="transform: rotate(${i * step + step / 2}deg)"><b>${p.coins.toLocaleString()}</b></span>`).join("")}
                </div>
                <div class="spin-hub">✈</div>
            </div>
            <p class="spin-result"></p>
            <button type="button" class="btn spin-go">Spin!</button>
        </div>`;
        document.body.appendChild(el);
        el.addEventListener("click", ev => {
            if (ev.target === el || ev.target.closest(".spin-close")) el.hidden = true;
            if (ev.target.closest(".spin-go")) spin();
        });
        document.addEventListener("keydown", ev => ev.key === "Escape" && !spinning && (el.hidden = true));
    }

    function show() {
        el.hidden = false;
        refresh();
    }

    function init() {
        build();
        document.querySelectorAll(".open-spin").forEach(b => b.addEventListener("click", show));
        refresh();
        setInterval(refresh, 30000);
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else setTimeout(init, 0);

    return {show, ready, prizes: PRIZES};
})();
