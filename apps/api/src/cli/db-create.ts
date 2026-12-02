// Creates the database (utf8mb4) if it doesn't exist. Works with XAMPP's root user.
import mysql from 'mysql2/promise';
import { loadConfig } from '../config/config.js';

const config = loadConfig();
const conn = await mysql.createConnection({
  host: config.DB_HOST,
  port: config.DB_PORT,
  user: config.DB_USER,
  password: config.DB_PASSWORD,
});
try {
  const [rows] = await conn.query('SELECT VERSION() AS v');
  const version = (rows as { v: string }[])[0].v;
  // DB_NAME is validated to [A-Za-z0-9_] in config, so it is safe to inline.
  await conn.query(`CREATE DATABASE IF NOT EXISTS \`${config.DB_NAME}\` CHARACTER SET utf8mb4`);
  console.log(`Database "${config.DB_NAME}" ready on ${config.DB_HOST}:${config.DB_PORT} (server ${version}).`);
  if (/mariadb/i.test(version) && config.DB_TYPE !== 'mariadb') {
    console.warn('Note: the server is MariaDB (e.g. XAMPP); set DB_TYPE=mariadb in .env.');
  }
} finally {
  await conn.end();
}
