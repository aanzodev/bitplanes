(function () {
    const STORAGE_KEY = "shop";
    const COINS_PER_KILL = 50;
    const BASE_THRUST = 17;
    const {planes: PLANES, upgrades: UPGRADES, paints: PAINTS, patterns: PATTERNS} = window.BitCatalog;
    const SEASON_PAINTS = window.BitCatalog.seasonPaints || [];
    const SHOP_PAINTS = window.BitCatalog.shopPaints || [];

    // Regular paints, plus the season paints this pilot has unlocked.
    function paints() {
        const B = window.BitBattlePass, M = window.BitMastery;
        const bought = state.paintsOwned || [];
        const ADMIN = window.BitCatalog.adminPaints || [];
        return PAINTS.concat(SEASON_PAINTS.filter(p => B && B.ownsPaint(p.color)), SHOP_PAINTS.filter(p => bought.includes(p.color)),
            ADMIN.filter(p => bought.includes(p.color)), M ? M.paintsFor(selectedPlane().id) : []);
    }

    let state = {coins: 0, owned: ["classic"], selected: "classic", upgrades: {}, paint: {}, pattern: {}};
    try {
        state = Object.assign(state, JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}"));
    } catch (e) {}

    const listeners = [];

    function save() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        } catch (e) {}
        listeners.forEach(fn => fn());
    }

    function level(id) {
        return state.upgrades[id] || 0;
    }

    function maxOf(u) {
        return u.max + (u.df || !window.BitProgress ? 0 : window.BitProgress.upgradeBonus());
    }

    function upgradeCost(u) {
        return u.base * (level(u.id) + 1);
    }

    function selectedPlane() {
        return PLANES.find(p => p.id === state.selected) || PLANES[0];
    }

    function patternOf(p) {
        return (state.pattern && state.pattern[p.id]) || "";
    }

    // Free patterns (no price, no season) belong to everyone; the rest are bought
    // in the Item Shop or earned in the Battle Pass.
    const freePattern = x => !x.price && !x.season;
    function ownsPattern(id) {
        const x = PATTERNS.find(y => y.id === id);
        return !!x && (freePattern(x) || (state.patternsOwned || []).includes(id));
    }

    function setPattern(id) {
        const p = selectedPlane();
        if (!PATTERNS.some(x => x.id === id) || !ownsPattern(id)) return false;
        state.pattern = state.pattern || {};
        if (id) state.pattern[p.id] = id;
        else delete state.pattern[p.id];
        save();
        return true;
    }

    function colorOf(p) {
        return (state.paint && state.paint[p.id]) || p.color;
    }

    function statsOf(p, color, lvl = () => 0) {
        return {
            planeId: p.id,
            color,
            skin: p.skin || "",
            thrust: p.thrust * (1 + 0.08 * lvl("engine")),
            turn: p.turn * (1 + 0.08 * lvl("handling")),
            reload: p.reload * (1 - 0.1 * lvl("reload")) / (1 + 0.03 * lvl("trigger")),
            bulletSpeed: (p.bulletSpeed || 1) * (1 + 0.06 * lvl("barrels")),
            missileReload: 1 - 0.12 * lvl("loader"),
            repair: lvl("repair"),
            life: p.life + lvl("armor"),
            ammo: p.ammo + 3 * lvl("ammo"),
            missiles: p.missiles + lvl("missiles"),
            flares: (p.flares || 0) + lvl("flares"),
        };
    }

    function loadout() {
        const p = selectedPlane();
        return Object.assign(statsOf(p, colorOf(p), level), {pattern: patternOf(p),
            pilotSkin: window.BitCustomization ? window.BitCustomization.selected().id : "",
            pilotLevel: window.BitProgress ? window.BitProgress.levelInfo().badge : 1});
    }

    // Bots never fly exclusive planes or planes with smart missiles.
    const BOT_PLANES = PLANES.filter(p => !p.exclusive && !p.smartMissiles && (!p.special || p.bots));

    function botLoadout() {
        const p = BOT_PLANES[Math.floor(Math.random() * BOT_PLANES.length)];
        const free = PATTERNS.filter(x => x.id && freePattern(x));
        const pattern = Math.random() < 0.3 ? free[Math.floor(Math.random() * free.length)].id : "";
        return Object.assign(statsOf(p, p.color), {pattern});
    }

    function apply(plane) {
        const player = plane.player;
        if (!player) return;
        if (plane.shopPlayer === player) return repair(plane);
        const online = window.BitOnline && window.BitOnline.role;
        const l = player.loadout || (player.isHuman ? loadout() : !online && botLoadout());
        if (!l) return;
        plane.shopPlayer = player;
        plane.planeId = l.planeId;
        plane.smartMissiles = !!(PLANES.find(p => p.id === l.planeId) || {}).smartMissiles;
        plane.maxThrust = Math.round(BASE_THRUST * l.thrust);
        plane.turnRate = l.turn;
        plane.reloadRate = l.reload;
        plane.bulletSpeed = l.bulletSpeed;
        plane.missileReloadRate = l.missileReload || 1;
        plane.repairLevel = l.repair || 0;
        plane.lastRepair = performance.now();
        plane.life = plane.maxLife = Math.max(1, plane.life + l.life);
        plane.maxAmmo = Math.max(1, plane.maxAmmo + l.ammo);
        plane.ammo = Math.max(0, Math.min(plane.maxAmmo, plane.ammo + l.ammo));
        plane.maxMissiles += l.missiles;
        plane.missiles += l.missiles;
        plane.maxFlares = plane.flares = l.flares || 0;
        if (plane.thrust > plane.maxThrust) plane.thrust = plane.maxThrust;
        if (plane.setSkin) {
            const color = player.team ? plane.color : (player.loadoutColor || l.color);
            const pattern = l.pattern || "";
            if (color !== plane.color || l.skin !== (plane.skin || "") || pattern !== (plane.pattern || "")) plane.setSkin(color, l.skin, pattern);
            player.color = color;
        }
    }

    function repair(plane) {
        const now = performance.now();
        if (!plane.repairLevel || !(plane.life < plane.maxLife) || plane.life <= 0) {
            plane.lastRepair = now;
            return;
        }
        if (now - plane.lastRepair >= (30 - 5 * plane.repairLevel) * 1000) {
            plane.life++;
            plane.lastRepair = now;
        }
    }

    function onKill(player) {
        if (player.isHuman) reward();
        else if (player.remote && window.BitNet) window.BitNet.rewardRemote(player);
    }

    function reward() {
        state.coins += COINS_PER_KILL;
        save();
        const log = document.querySelector(".log");
        if (log) {
            const div = document.createElement("div");
            div.innerHTML = `<span class="message coin-message">+${COINS_PER_KILL} <i class="coin"></i></span>`;
            log.appendChild(div);
            setTimeout(() => div.classList.add("hide"), 3000);
            setTimeout(() => div.remove(), 3300);
        }
    }

    function buyPlane(id) {
        const p = PLANES.find(p => p.id === id);
        if (!p || state.owned.includes(id) || state.coins < p.price) return;
        state.coins -= p.price;
        state.owned.push(id);
        state.selected = id;
        save();
    }

    function spend(amount) {
        amount = Math.floor(Number(amount) || 0);
        if (amount < 0 || state.coins < amount) return false;
        state.coins -= amount;
        save();
        return true;
    }

    function selectPlane(id) {
        if (!state.owned.includes(id)) return;
        state.selected = id;
        save();
    }

    function buyUpgrade(id) {
        const u = UPGRADES.find(u => u.id === id);
        if (!u || level(id) >= maxOf(u)) return;
        const cost = upgradeCost(u);
        if (state.coins < cost) return;
        state.coins -= cost;
        state.upgrades[id] = level(id) + 1;
        save();
    }

    function setPaint(color) {
        const p = selectedPlane();
        if (color !== null && !paints().some(x => x.color === color)) return;
        state.paint = state.paint || {};
        if (color) state.paint[p.id] = color;
        else delete state.paint[p.id];
        save();
    }


    function addCoins(amount = 1000) {
        state.coins = Math.max(0, state.coins + Math.floor(Number(amount) || 0));
        save();
        return state.coins;
    }

    function setCoins(amount) {
        state.coins = Math.max(0, Math.floor(Number(amount) || 0));
        save();
        return state.coins;
    }

    function resetShop() {
        state = {coins: 0, owned: ["classic"], selected: "classic", upgrades: {}, paint: {}, pattern: {}};
        save();
        return "Aircraft Market reset";
    }

    function give(id) {
        if (!PLANES.some(p => p.id === id)) return false;
        if (!state.owned.includes(id)) state.owned.push(id);
        save();
        return true;
    }

    function unlockAll() {
        state.owned = PLANES.map(p => p.id);
        UPGRADES.forEach(u => state.upgrades[u.id] = maxOf(u));
        state.patternsOwned = [...new Set((state.patternsOwned || []).concat(PATTERNS.filter(x => x.price && !x.season).map(x => x.id)))];
        save();
        return "Everything unlocked";
    }

    window.addCoins = addCoins;
    window.setCoins = setCoins;
    window.resetShop = resetShop;
    window.unlockAll = unlockAll;
    console.info("Shop test commands: addCoins(1000), setCoins(10000), unlockAll(), resetShop(). " +
        "Or open the page with ?coins=10000");

    const params = new URLSearchParams(location.search);
    if (params.has("coins")) {
        addCoins(params.get("coins"));
        params.delete("coins");
        const query = params.toString();
        history.replaceState(null, "", location.pathname + (query ? "?" + query : "") + location.hash);
    }

    window.BitMarket = {
        apply, reward, onKill, loadout, addCoins, setCoins, spend,
        buyPlane, selectPlane, buyUpgrade, setPaint, colorOf, setPattern, patternOf, level, upgradeCost, maxOf, give, unlockAll, resetShop,
        planes: PLANES,
        upgrades: UPGRADES,
        get paints() {
            return paints();
        },
        seasonPaints: SEASON_PAINTS,
        shopPaints: SHOP_PAINTS,
        ownsPaint: color => (state.paintsOwned || []).includes(color),
        ownsPattern, botLoadout,
        ownedPatterns: () => PATTERNS.filter(x => ownsPattern(x.id)),
        shopPatterns: PATTERNS.filter(x => x.price && !x.season),
        // Item Shop patterns, or season patterns from the Battle Pass (fromPass).
        givePattern(id, fromPass) {
            const x = PATTERNS.find(y => y.id === id);
            if (!x || freePattern(x) || (x.season && !fromPass)) return false;
            state.patternsOwned = [...new Set((state.patternsOwned || []).concat(id))];
            save();
            return true;
        },
        givePaint(color) {
            if (!SHOP_PAINTS.some(p => p.color === color)) return false;
            state.paintsOwned = [...new Set((state.paintsOwned || []).concat(color))];
            save();
            return true;
        },
        patterns: PATTERNS,
        selected: selectedPlane,
        state: () => state,
        onChange: fn => listeners.push(fn),
    };
})();
