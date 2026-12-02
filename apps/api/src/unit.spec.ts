import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { HttpException, HttpStatus } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { AppError } from './common/errors.js';
import { ErrorFilter } from './common/http.js';
import { istDayStartUtc } from './common/query.js';
import { parseSort } from './common/schemas.js';
import { loadConfig } from './config/config.js';
import { SnakeNamingStrategy } from './database/data-source.js';
import { UUID_RE, uuidv7 } from './database/ids.js';
import { INITIAL_SCHEMA_STATEMENTS } from './database/schema/initial-schema.generated.js';
import { fiscalYear } from './database/seed/seed.js';

const SECRET = 'x'.repeat(32);

describe('uuidv7', () => {
  it('is a valid RFC 9562 v7 UUID', () => {
    const id = uuidv7();
    expect(id).toMatch(UUID_RE);
    expect(id[14]).toBe('7');
    expect('89ab').toContain(id[19]);
  });

  it('sorts by creation time (index-friendly primary keys)', () => {
    const a = uuidv7(1_700_000_000_000);
    const b = uuidv7(1_700_000_000_001);
    expect(a < b).toBe(true);
  });
});

describe('config', () => {
  it('applies XAMPP-friendly defaults', () => {
    const c = loadConfig({ JWT_ACCESS_SECRET: SECRET });
    expect(c).toMatchObject({ DB_TYPE: 'mariadb', DB_HOST: '127.0.0.1', DB_PORT: 3306, DB_USER: 'root', DB_PASSWORD: '', DB_NAME: 'smart_bakery', COOKIE_SECURE: false });
  });

  it('rejects a JWT secret shorter than 32 bytes', () => {
    expect(() => loadConfig({ JWT_ACCESS_SECRET: 'short' })).toThrow(/JWT_ACCESS_SECRET: must be at least 32 bytes/);
  });

  it('rejects a database name that could break SQL', () => {
    expect(() => loadConfig({ JWT_ACCESS_SECRET: SECRET, DB_NAME: 'x`; DROP' })).toThrow(/DB_NAME/);
  });

  it('uses secure cookies in production by default', () => {
    expect(loadConfig({ JWT_ACCESS_SECRET: SECRET, NODE_ENV: 'production' }).COOKIE_SECURE).toBe(true);
  });
});

describe('business dates', () => {
  it('Indian financial year runs April to March', () => {
    expect(fiscalYear(new Date('2026-12-02T00:00:00Z'))).toBe('2026-27');
    expect(fiscalYear(new Date('2027-03-31T12:00:00Z'))).toBe('2026-27');
    expect(fiscalYear(new Date('2027-04-01T00:00:00Z'))).toBe('2027-28');
  });

  it('an IST business day starts at 18:30 UTC the previous day', () => {
    expect(istDayStartUtc('2026-12-02').toISOString()).toBe('2026-12-01T18:30:00.000Z');
  });
});

describe('SnakeNamingStrategy', () => {
  it('maps properties to the schema column names', () => {
    const n = new SnakeNamingStrategy();
    expect(n.columnName('createdAt', undefined, [])).toBe('created_at');
    expect(n.columnName('refreshTokenHash', undefined, [])).toBe('refresh_token_hash');
    expect(n.columnName('x', 'custom_name', [])).toBe('custom_name');
  });
});

describe('parseSort', () => {
  it('maps allowed fields and direction', () => {
    expect(parseSort('-createdAt,name', { createdAt: 'u.created_at', name: 'u.name' }, 'name')).toEqual([
      { column: 'u.created_at', dir: 'DESC' },
      { column: 'u.name', dir: 'ASC' },
    ]);
  });

  it('rejects unknown fields with VALIDATION_ERROR', () => {
    expect(() => parseSort('password', { name: 'u.name' }, 'name')).toThrow(AppError);
  });
});

describe('ErrorFilter', () => {
  const run = (error: unknown) => {
    let status = 0;
    let body: Record<string, unknown> = {};
    const res = { headersSent: false, status: (s: number) => ((status = s), res), json: (b: Record<string, unknown>) => (body = b) };
    new ErrorFilter().catch(error, { switchToHttp: () => ({ getResponse: () => res }) } as never);
    return { status, body };
  };

  it('renders AppError as the API error envelope', () => {
    const { status, body } = run(new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'INSUFFICIENT_STOCK', 'Insufficient inventory', [{ field: 'lines[0].quantity', message: 'only 1' }]));
    expect(status).toBe(422);
    expect(body).toMatchObject({ success: false, errorCode: 'INSUFFICIENT_STOCK', message: 'Insufficient inventory', details: [{ field: 'lines[0].quantity' }] });
  });

  it('maps a MySQL duplicate key to 409 DUPLICATE', () => {
    const err = new QueryFailedError('INSERT', [], Object.assign(new Error('dup'), { code: 'ER_DUP_ENTRY', sqlMessage: "Duplicate entry 'X' for key 'product_variants.uq_variants_sku'" }));
    const { status, body } = run(err);
    expect(status).toBe(409);
    expect(body).toMatchObject({ errorCode: 'DUPLICATE', details: [{ code: 'uq_variants_sku' }] });
  });

  it('maps throttling to 429 RATE_LIMITED', () => {
    expect(run(new HttpException('Too Many Requests', 429)).body.errorCode).toBe('RATE_LIMITED');
  });

  it('hides internal errors behind a generic 500', () => {
    const { status, body } = run(new Error('secret stack detail'));
    expect(status).toBe(500);
    expect(body.errorCode).toBe('INTERNAL_ERROR');
    expect(String(body.message)).not.toContain('secret');
  });
});

describe('initial schema migration', () => {
  it('is in sync with docs/erd/schema.sql (run scripts/sync-schema.mjs)', () => {
    const doc = readFileSync(resolve(import.meta.dirname, '../../../docs/erd/schema.sql'), 'utf8');
    const docTables = [...doc.matchAll(/CREATE TABLE (\w+)/g)].map((m) => m[1]);
    const migTables = INITIAL_SCHEMA_STATEMENTS.map((s) => /^CREATE TABLE (\w+)/.exec(s)?.[1]).filter(Boolean);
    expect(migTables).toEqual(docTables);
    expect(migTables).toHaveLength(82);
    // every statement is one complete statement
    for (const s of INITIAL_SCHEMA_STATEMENTS) expect(s.trim().endsWith(';')).toBe(false);
  });

  it('declares utf8mb4 on every table', () => {
    for (const s of INITIAL_SCHEMA_STATEMENTS.filter((x) => x.startsWith('CREATE TABLE'))) {
      expect(s).toContain('DEFAULT CHARSET=utf8mb4');
    }
  });
});
