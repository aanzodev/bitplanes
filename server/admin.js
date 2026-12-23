// Admin commands (setlevel) need a secret code. The code lives only in the
// ADMIN_CODE setting on the server (Render: Environment), never in the repo.
const crypto = require("crypto");

const sha = s => crypto.createHash("sha256").update(String(s)).digest();

// "" when the code is right, otherwise why not. At most 5 tries a minute per connection.
function check(ws, given) {
    const now = Date.now();
    ws.adminTries = (ws.adminTries || []).filter(t => now - t < 60000);
    ws.adminTries.push(now);
    if (ws.adminTries.length > 5) return "slow-down";
    const code = process.env.ADMIN_CODE || "";
    if (code.length < 6) return "not-set";
    return typeof given === "string" && crypto.timingSafeEqual(sha(given), sha(code)) ? "" : "wrong";
}

function handle(ws, msg, send) {
    if (msg.op !== "admin") return false;
    const why = check(ws, msg.code);
    send(ws, {op: "admin", ok: !why, why});
    return true;
}

module.exports = {handle, check};
