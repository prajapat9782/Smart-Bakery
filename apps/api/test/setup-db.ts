import mysql from 'mysql2/promise';
import { loadConfig, type AppConfig } from '../src/config/config.js';

export const OWNER_EMAIL = 'owner@e2e.test';
export const OWNER_PASSWORD = 'Owner-Pass-123';

/** Config for e2e runs: a throwaway database (default smart_bakery_e2e) on the configured server. */
export function e2eConfig(): AppConfig {
  return loadConfig({
    ...process.env,
    NODE_ENV: 'test',
    DB_NAME: process.env.E2E_DB_NAME ?? 'smart_bakery_e2e',
    JWT_ACCESS_SECRET: 'e2e-secret-that-is-at-least-32-bytes-long',
    SEED_OWNER_EMAIL: OWNER_EMAIL,
    SEED_OWNER_PASSWORD: OWNER_PASSWORD,
    RATE_LIMIT_PER_MINUTE: '100000',
    RATE_LIMIT_LOGIN_PER_MINUTE: '100000',
  });
}

/** Drops and recreates the e2e database. Refuses to touch anything not named *_e2e. */
export async function resetDatabase(config: AppConfig): Promise<{ version: string; timeZone: string }> {
  if (!config.DB_NAME.endsWith('_e2e')) throw new Error(`Refusing to reset "${config.DB_NAME}": e2e databases must end with _e2e`);
  const conn = await mysql.createConnection({ host: config.DB_HOST, port: config.DB_PORT, user: config.DB_USER, password: config.DB_PASSWORD });
  try {
    await conn.query(`DROP DATABASE IF EXISTS \`${config.DB_NAME}\``);
    await conn.query(`CREATE DATABASE \`${config.DB_NAME}\` CHARACTER SET utf8mb4`);
    const [rows] = await conn.query('SELECT VERSION() AS version, @@global.time_zone AS tz, @@system_time_zone AS sys');
    const r = (rows as { version: string; tz: string; sys: string }[])[0];
    return { version: r.version, timeZone: r.tz === 'SYSTEM' ? `SYSTEM(${r.sys})` : r.tz };
  } finally {
    await conn.end();
  }
}
