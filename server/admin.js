// Admin commands (setlevel) need a secret code. The code lives only in the
// ADMIN_CODE setting on the server (Render: Environment), never in the repo.
const crypto = require("crypto");

const sha = s => crypto.createHash("sha256").update(String(s)).digest();

function handle(ws, msg, send) {
    if (msg.op !== "admin") return false;
    const now = Date.now();
    ws.adminTries = (ws.adminTries || []).filter(t => now - t < 60000);
    ws.adminTries.push(now);
    if (ws.adminTries.length > 5) return send(ws, {op: "admin", ok: false, why: "slow-down"}), true;
    const code = process.env.ADMIN_CODE || "";
    if (code.length < 6) return send(ws, {op: "admin", ok: false, why: "not-set"}), true;
    const ok = typeof msg.code === "string" && crypto.timingSafeEqual(sha(msg.code), sha(code));
    send(ws, {op: "admin", ok, why: ok ? "" : "wrong"});
    return true;
}

module.exports = {handle};
