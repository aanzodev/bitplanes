// Invite friends: a link with your friend code (opening it sends you a friend request),
// one-tap sharing to chat apps, and a picture of your plane from the hangar.
window.BitShare = (function () {
    let el = null;
    const esc = s => String(s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
    const base = () => location.origin + location.pathname.replace(/play\.html$|index\.html$/, "");

    function link() {
        const code = window.BitSocial && window.BitSocial.code && window.BitSocial.code();
        return base() + (code ? "?friend=" + encodeURIComponent(code) : "");
    }

    function text() {
        const P = window.BitProgress, lv = P ? P.levelInfo().badge : 1;
        return `Fly with me in BitPlanes! Free plane dogfights in your browser, 2D and 3D. I'm ${window.BitBadge ? window.BitBadge.text(lv).toLowerCase() : "level " + lv}. Add me:`;
    }

    function targets(url, msg) {
        const u = encodeURIComponent(url), m = encodeURIComponent(msg);
        return [
            {name: "WhatsApp", icon: "💬", href: `https://wa.me/?text=${m}%20${u}`},
            {name: "X", icon: "✖", href: `https://twitter.com/intent/tweet?text=${m}&url=${u}`},
            {name: "Reddit", icon: "👽", href: `https://www.reddit.com/submit?url=${u}&title=${m}`},
            {name: "Facebook", icon: "📘", href: `https://www.facebook.com/sharer/sharer.php?u=${u}`},
            {name: "Telegram", icon: "✈", href: `https://t.me/share/url?url=${u}&text=${m}`},
            {name: "Email", icon: "✉", href: `mailto:?subject=${encodeURIComponent("Fly with me in BitPlanes")}&body=${m}%20${u}`},
        ];
    }

    async function copy(s) {
        try {
            await navigator.clipboard.writeText(s);
            return true;
        } catch (e) {
            const t = document.createElement("textarea");
            t.value = s;
            document.body.appendChild(t);
            t.select();
            let ok = false;
            try {
                ok = document.execCommand("copy");
            } catch (e2) {}
            t.remove();
            return ok;
        }
    }

    function render() {
        const url = link(), msg = text();
        el.querySelector(".share-body").innerHTML = `
            <p class="share-lead">Send this link to friends. When they open it, they get a friend request from you and can jump right in. No download, no sign-up.</p>
            <div class="share-link"><input class="share-url" readonly value="${esc(url)}"><button type="button" class="btn share-copy">Copy link</button></div>
            ${navigator.share ? `<button type="button" class="btn share-native">📤 Share…</button>` : ""}
            <div class="share-targets">${targets(url, msg).map(t => `<a class="share-target" href="${esc(t.href)}" target="_blank" rel="noopener noreferrer"><span>${t.icon}</span>${t.name}</a>`).join("")}</div>
            <p class="share-note">Tip: open the Locker, park your best plane in the hangar and tap 📸 to save a picture to post with your link. In 3D, press P for photo mode.</p>`;
    }

    function open() {
        el.hidden = false;
        render();
    }

    function init() {
        el = document.createElement("div");
        el.className = "share panel-backdrop";
        el.hidden = true;
        el.innerHTML = `<div class="panel share-panel" role="dialog" aria-label="Invite friends">
            <div class="shop-header"><h2>Invite friends</h2><button type="button" class="close-shop share-close" aria-label="Close">×</button></div>
            <div class="share-body"></div></div>`;
        document.body.appendChild(el);
        el.addEventListener("click", async ev => {
            const t = ev.target;
            if (t === el || t.closest(".share-close")) return (el.hidden = true);
            if (t.closest(".share-copy")) {
                const ok = await copy(link());
                t.textContent = ok ? "Copied ✓" : "Select and copy";
                if (!ok) el.querySelector(".share-url").select();
            }
            if (t.closest(".share-native")) navigator.share({title: "BitPlanes", text: text(), url: link()}).catch(() => {});
        });
        document.addEventListener("keydown", ev => ev.key === "Escape" && (el.hidden = true));
        document.addEventListener("click", ev => ev.target.closest && ev.target.closest(".open-share") && open());
    }

    // A picture of the hangar, ready to post.
    function savePicture(url, name) {
        try {
            if (!url) return false;
            const a = document.createElement("a");
            a.download = (name || "bitplanes-hangar") + ".png";
            a.href = url;
            document.body.appendChild(a);
            a.click();
            a.remove();
            return true;
        } catch (e) {
            return false;
        }
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else init();

    return {open, link, savePicture};
})();
