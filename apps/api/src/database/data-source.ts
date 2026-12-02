import { DataSource, DefaultNamingStrategy, type DataSourceOptions, type NamingStrategyInterface } from 'typeorm';
import type { AppConfig } from '../config/config.js';
import { ENTITIES } from './entities/index.js';
import { InitialSchema1764633600000 } from './migrations/1764633600000-InitialSchema.js';

/** `createdAt` → `created_at`, matching docs/erd/schema.sql. */
export class SnakeNamingStrategy extends DefaultNamingStrategy implements NamingStrategyInterface {
  override columnName(propertyName: string, customName: string | undefined, prefixes: string[]): string {
    const name = customName ?? [...prefixes, propertyName].join('_');
    return customName ? name : name.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
  }
}

export function dataSourceOptions(config: AppConfig): DataSourceOptions {
  return {
    type: config.DB_TYPE,
    host: config.DB_HOST,
    port: config.DB_PORT,
    username: config.DB_USER,
    password: config.DB_PASSWORD,
    database: config.DB_NAME,
    charset: 'utf8mb4',
    // Values are converted as UTC; the session time zone is forced to UTC below.
    timezone: 'Z',
    // DECIMAL and BIGINT come back as strings: money is never a JS float.
    supportBigNumbers: true,
    bigNumberStrings: true,
    // DATE columns (business dates, expiry dates) stay 'YYYY-MM-DD' strings.
    dateStrings: ['DATE'],
    poolSize: config.DB_POOL_SIZE,
    entities: ENTITIES,
    migrations: [InitialSchema1764633600000],
    migrationsTransactionMode: 'each',
    synchronize: false,
    namingStrategy: new SnakeNamingStrategy(),
    logging: config.DB_LOG_SQL ? 'all' : ['error', 'warn'],
  };
}

type Pool = {
  on(event: 'connection', cb: (conn: { query(sql: string): unknown }) => void): void;
  query(sql: string, cb: (err: Error | null) => void): void;
};

/**
 * Every pooled connection must run in UTC. XAMPP's MySQL/MariaDB uses the PC's
 * local time zone (IST), which would make DEFAULT CURRENT_TIMESTAMP columns
 * 5½ hours off from the UTC values the app writes. '+00:00' needs no time-zone
 * tables, so it works on a fresh XAMPP install.
 */
export async function forceUtcSessions(ds: DataSource): Promise<void> {
  const pool = (ds.driver as unknown as { pool?: Pool }).pool;
  if (!pool) return;
  pool.on('connection', (conn) => conn.query("SET time_zone = '+00:00'"));
  // TypeORM opened (and released) one connection before we could listen.
  await new Promise<void>((ok, fail) => pool.query("SET time_zone = '+00:00'", (e) => (e ? fail(e) : ok())));
}

/** Standalone DataSource for CLI scripts (migrate, seed). */
export async function connect(config: AppConfig): Promise<DataSource> {
  const ds = new DataSource(dataSourceOptions(config));
  await ds.initialize();
  await forceUtcSessions(ds);
  return ds;
}
