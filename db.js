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

async function safeAlter(conn, sql) {
  try { await conn.query(sql); }
  catch (e) {
    if (!/Duplicate column|already exists|Can't DROP|Unknown column/i.test(e.message)) {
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

    // Core columns
    await safeAlter(conn, `ALTER TABLE users ADD COLUMN role ENUM('master_admin','admin','co_admin','user') DEFAULT 'user'`);
    await safeAlter(conn, `ALTER TABLE users ADD COLUMN balance DECIMAL(20,6) DEFAULT 0`);
    await safeAlter(conn, `ALTER TABLE users ADD COLUMN frozen  DECIMAL(20,6) DEFAULT 0`);
    await safeAlter(conn, `ALTER TABLE users ADD COLUMN equity  DECIMAL(20,6) DEFAULT 0`);

    // Fix column types
    await safeAlter(conn, `ALTER TABLE deposits MODIFY voucher_url LONGTEXT`);
    await safeAlter(conn, `ALTER TABLE deposits MODIFY amount DECIMAL(20,6) NOT NULL DEFAULT 0`);
    await safeAlter(conn, `ALTER TABLE deposits MODIFY user_id INT NOT NULL`);

    // NXCT + profit control
    await safeAlter(conn, `ALTER TABLE users ADD COLUMN nxct_balance DECIMAL(20,6) DEFAULT 0`);
    await safeAlter(conn, `ALTER TABLE users ADD COLUMN always_profit TINYINT(1) DEFAULT 0`);

    // Profile fields
    await safeAlter(conn, `ALTER TABLE users ADD COLUMN full_name VARCHAR(100) DEFAULT ''`);
    await safeAlter(conn, `ALTER TABLE users ADD COLUMN phone VARCHAR(20) DEFAULT ''`);
    await safeAlter(conn, `ALTER TABLE users ADD COLUMN country VARCHAR(50) DEFAULT ''`);
    await safeAlter(conn, `ALTER TABLE users ADD COLUMN id_type VARCHAR(20) DEFAULT ''`);
    await safeAlter(conn, `ALTER TABLE users ADD COLUMN id_full_name VARCHAR(100) DEFAULT ''`);
    await safeAlter(conn, `ALTER TABLE users ADD COLUMN id_number VARCHAR(50) DEFAULT ''`);
    await safeAlter(conn, `ALTER TABLE users ADD COLUMN identity_status VARCHAR(20) DEFAULT 'none'`);
    await safeAlter(conn, `ALTER TABLE users ADD COLUMN trading_password VARCHAR(255) DEFAULT ''`);

    await conn.end();
    console.log('✅ Database tables + columns ensured');
  } catch (e) {
    console.error('❌ DB init failed:', e.message);
    try { if (conn) await conn.end(); } catch (_) {}
  }
}

module.exports = { pool, initializeDatabase };