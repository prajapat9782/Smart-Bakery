import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';

const bool = z
  .enum(['true', 'false', '1', '0'])
  .transform((v) => v === 'true' || v === '1');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),

  // Database: XAMPP ships MariaDB; production should run MySQL 8.
  DB_TYPE: z.enum(['mysql', 'mariadb']).default('mariadb'),
  DB_HOST: z.string().default('127.0.0.1'),
  DB_PORT: z.coerce.number().int().positive().default(3306),
  DB_USER: z.string().default('root'),
  DB_PASSWORD: z.string().default(''),
  DB_NAME: z.string().regex(/^[A-Za-z0-9_]+$/, 'letters, digits and _ only').default('smart_bakery'),
  DB_LOG_SQL: bool.default(false),
  DB_POOL_SIZE: z.coerce.number().int().positive().default(10),

  // Auth
  JWT_ACCESS_SECRET: z
    .string()
    .refine((s) => Buffer.byteLength(s) >= 32, 'must be at least 32 bytes (openssl rand -base64 32)'),
  ACCESS_TOKEN_TTL_MINUTES: z.coerce.number().int().positive().default(15),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(7),
  COOKIE_SECURE: bool.optional(),
  CORS_ORIGINS: z.string().default('http://localhost:5173'),
  LOGIN_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  LOGIN_LOCK_MINUTES: z.coerce.number().int().positive().default(15),

  // Rate limits (per minute). Tests raise them.
  RATE_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(300),
  RATE_LIMIT_LOGIN_PER_MINUTE: z.coerce.number().int().positive().default(5),

  // First owner account created by `npm run seed`
  SEED_OWNER_NAME: z.string().default('Owner'),
  SEED_OWNER_EMAIL: z.string().email().default('owner@bakery.local'),
  SEED_OWNER_PASSWORD: z.string().min(10).optional(),
  SEED_BRANCH_CODE: z.string().default('MAIN'),
  SEED_BRANCH_NAME: z.string().default('Main branch'),
});

export type AppConfig = Omit<z.infer<typeof schema>, 'COOKIE_SECURE'> & {
  COOKIE_SECURE: boolean;
  corsOrigins: string[];
};

export const APP_CONFIG = Symbol('APP_CONFIG');

/** Loads `.env` from the API folder (if present) and validates the environment. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const envFile = resolve(import.meta.dirname, '../../.env');
  if (env === process.env && existsSync(envFile)) process.loadEnvFile(envFile);

  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid configuration (check apps/api/.env):\n${problems}`);
  }
  const c = parsed.data;
  return {
    ...c,
    COOKIE_SECURE: c.COOKIE_SECURE ?? c.NODE_ENV === 'production',
    corsOrigins: c.CORS_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean),
  };
}
