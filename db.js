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

// 🚀 AUTO-INITIALIZE DATABASE
async function initializeDatabase() {
  try {
    const schemaPath = path.join(__dirname, 'schema.sql');
    
    if (!fs.existsSync(schemaPath)) {
      console.warn('⚠️ schema.sql not found, skipping auto-init.');
      return;
    }

    const schema = fs.readFileSync(schemaPath, 'utf8');

    const connection = await mysql.createConnection({
      host: process.env.DB_HOST,
      port: parseInt(process.env.DB_PORT),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      multipleStatements: true,
    });

    console.log('🔄 Initializing database tables...');
    await connection.query(schema);
    await connection.end();
    console.log('✅ Database tables initialized successfully!');
    
  } catch (error) {
    console.error('❌ Database initialization failed:', error.message);
    console.log('⚠️ Server will still start, but database might be missing tables.');
  }
}

module.exports = { pool, initializeDatabase };
