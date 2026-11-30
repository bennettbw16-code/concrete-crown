// Concrete Crown — database. Postgres when DATABASE_URL is set (production), otherwise a local SQLite file
// in ./data (development). Queries use "?" placeholders; they're converted for Postgres.
const path = require("path");
const fs = require("fs");

const PG = !!process.env.DATABASE_URL;
let pool = null, lite = null;

if (PG) {
  const { Pool, types } = require("pg");
  types.setTypeParser(20, (v) => parseInt(v, 10)); // BIGINT columns come back as numbers
  pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL) ? false : { rejectUnauthorized: false }, max: 8 });
} else {
  process.removeAllListeners("warning"); // node:sqlite prints an "experimental" warning
  const { DatabaseSync } = require("node:sqlite");
  const file = process.env.SQLITE_FILE || path.join(__dirname, "data", "concrete-crown.db");
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  lite = new DatabaseSync(file);
  lite.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 3000;");
}

const toPg = (sql) => { let i = 0; return sql.replace(/\?/g, () => "$" + ++i).replace(/\bINSERT OR IGNORE\b/i, "INSERT"); };
const fixRow = (r) => { if (!r) return r; for (const k in r) if (typeof r[k] === "bigint") r[k] = Number(r[k]); return r; };

// run(sql, params) → { rows, changes }
function runner(client) {
  return async (sql, params = []) => {
    if (PG) {
      let q = toPg(sql);
      if (/^\s*INSERT OR IGNORE/i.test(sql)) q += " ON CONFLICT DO NOTHING";
      const r = await client.query(q, params);
      return { rows: r.rows, changes: r.rowCount };
    }
    const st = lite.prepare(sql.replace(/\s+FOR UPDATE\b/i, ""));
    if (/^\s*(SELECT|WITH)/i.test(sql) || /\bRETURNING\b/i.test(sql)) return { rows: st.all(...params).map(fixRow), changes: 0 };
    const r = st.run(...params);
    return { rows: [], changes: Number(r.changes) };
  };
}
const run = PG ? runner(pool) : runner(null);

// transactions: Postgres gets its own connection; SQLite is one connection, so transactions take turns
let liteQueue = Promise.resolve();
async function tx(fn) {
  if (PG) {
    const c = await pool.connect();
    try { await c.query("BEGIN"); const out = await fn(runner(c)); await c.query("COMMIT"); return out; }
    catch (e) { await c.query("ROLLBACK").catch(() => {}); throw e; }
    finally { c.release(); }
  }
  const job = liteQueue.then(async () => {
    lite.exec("BEGIN IMMEDIATE");
    try { const out = await fn(run); lite.exec("COMMIT"); return out; }
    catch (e) { try { lite.exec("ROLLBACK"); } catch {} throw e; }
  });
  liteQueue = job.catch(() => {});
  return job;
}

async function migrate() {
  const big = PG ? "BIGINT" : "INTEGER";
  const stmts = [
    `CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY, username TEXT UNIQUE, username_lower TEXT UNIQUE, pass_hash TEXT,
      created ${big} NOT NULL, coins INTEGER NOT NULL DEFAULT 0, profile TEXT NOT NULL,
      daily_last TEXT, daily_streak INTEGER NOT NULL DEFAULT 0,
      ads_day TEXT, ads_count INTEGER NOT NULL DEFAULT 0, ads_last_at ${big} NOT NULL DEFAULT 0, chest_at ${big} NOT NULL DEFAULT 0,
      earned_day TEXT, earned_today INTEGER NOT NULL DEFAULT 0)`,
    `CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, account_id TEXT NOT NULL, created ${big} NOT NULL, last_seen ${big} NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS tickets (id TEXT PRIMARY KEY, account_id TEXT NOT NULL, mode TEXT NOT NULL, info TEXT NOT NULL,
      started ${big} NOT NULL, finished ${big}, prize INTEGER NOT NULL DEFAULT 0, doubled INTEGER NOT NULL DEFAULT 0)`,
    `CREATE TABLE IF NOT EXISTS payments (id TEXT PRIMARY KEY, account_id TEXT NOT NULL, coins INTEGER NOT NULL, created ${big} NOT NULL, reversed INTEGER NOT NULL DEFAULT 0)`,
    `CREATE TABLE IF NOT EXISTS ledger (account_id TEXT NOT NULL, delta INTEGER NOT NULL, balance INTEGER NOT NULL, reason TEXT NOT NULL, created ${big} NOT NULL)`,
    `CREATE INDEX IF NOT EXISTS ledger_account ON ledger (account_id, created)`,
    `CREATE INDEX IF NOT EXISTS sessions_account ON sessions (account_id)`,
  ];
  for (const s of stmts) await run(s);
  // columns added after launch (safe to re-run)
  for (const alter of ["ALTER TABLE payments ADD COLUMN kind TEXT"]) { try { await run(alter); } catch {} }
}

module.exports = { run, tx, migrate, kind: PG ? "postgres" : "sqlite" };
