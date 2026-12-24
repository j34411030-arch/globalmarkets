const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: parseInt(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
});

// Run an ALTER but ignore "duplicate column" / "already exists" errors
async function safeAlter(conn, sql) {
  try { await conn.query(sql); }
  catch (e) {
    if (!/Duplicate column|already exists|Can't DROP/i.test(e.message)) {
      console.warn('migration skip:', e.message);
    }
  }
}

async function initializeDatabase() {
  let conn;
  try {
    const schemaPath = path.join(__dirname, 'schema.sql');
    if (!fs.existsSync(schemaPath)) { console.warn('⚠️ schema.sql missing'); return; }
    conn = await mysql.createConnection({
      host: process.env.DB_HOST, port: parseInt(process.env.DB_PORT),
      user: process.env.DB_USER, password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME, multipleStatements: true,
    });
    await conn.query(fs.readFileSync(schemaPath, 'utf8'));

    // ⚠️ CREATE TABLE IF NOT EXISTS will NOT add columns to a table that
    // already exists from an older schema. Patch them explicitly:
    await safeAlter(conn, `ALTER TABLE users  ADD COLUMN role ENUM('master_admin','admin','co_admin','user') DEFAULT 'user'`);
    await safeAlter(conn, `ALTER TABLE users  ADD COLUMN balance DECIMAL(20,6) DEFAULT 0`);
    await safeAlter(conn, `ALTER TABLE users  ADD COLUMN frozen  DECIMAL(20,6) DEFAULT 0`);
    await safeAlter(conn, `ALTER TABLE users  ADD COLUMN equity  DECIMAL(20,6) DEFAULT 0`);
// Fix: change amount from VARCHAR to DECIMAL so arithmetic works
	await safeAlter(conn, `ALTER TABLE deposits MODIFY amount DECIMAL(20,6) NOT NULL DEFAULT 0`);
	await safeAlter(conn, `ALTER TABLE deposits MODIFY user_id INT NOT NULL`);	
    // voucher base64 can blow past TEXT(64KB) -> widen to LONGTEXT
    await safeAlter(conn, `ALTER TABLE deposits MODIFY voucher_url LONGTEXT`);

    await conn.end();
    console.log('✅ Database tables + columns ensured');
  } catch (e) {
    console.error('❌ DB init failed:', e.message);
    try { if (conn) await conn.end(); } catch (_) {}
  }
}

module.exports = { pool, initializeDatabase };