const URL = process.env.DATABASE_URL || "";
let pool = null;

async function init(tries = 5) {
    if (!URL) return false;
    const {Pool} = require("pg");
    const local = /@(localhost|127\.0\.0\.1)[:/]/.test(URL);
    for (let i = 1; i <= tries; i++) {
        try {
            pool = new Pool({connectionString: URL, max: 4, ssl: local || /sslmode=disable/.test(URL) ? false : {rejectUnauthorized: true}});
            pool.on("error", e => console.log("Database connection error:", e.message));
            await pool.query(`create table if not exists bitplanes_kv (
                name text primary key,
                data jsonb not null,
                updated timestamptz not null default now()
            )`);
            console.log("Saving to the database");
            return true;
        } catch (e) {
            console.log(`Couldn't reach the database (try ${i} of ${tries}):`, e.message);
            await pool.end().catch(() => {});
            pool = null;
            if (i < tries) await new Promise(r => setTimeout(r, 3000));
        }
    }
    console.log("Saving to files instead");
    return false;
}

function usingDb() {
    return !!pool;
}

async function getAll(prefix) {
    const r = await pool.query("select name, data from bitplanes_kv where name like $1", [prefix.replace(/[%_\\]/g, "\\$&") + "%"]);
    return r.rows;
}

async function get(name) {
    const r = await pool.query("select data from bitplanes_kv where name = $1", [name]);
    return r.rows.length ? r.rows[0].data : null;
}

async function put(name, data) {
    await pool.query(`insert into bitplanes_kv (name, data, updated) values ($1, $2, now())
        on conflict (name) do update set data = excluded.data, updated = now()`, [name, JSON.stringify(data)]);
}

async function close() {
    if (pool) await pool.end().catch(() => {});
}

module.exports = {init, usingDb, getAll, get, put, close};
