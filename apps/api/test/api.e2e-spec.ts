// End-to-end tests against a real MySQL 8 / MariaDB server (CI runs both, with
// the server in IST like a PC running XAMPP). Needs DB_HOST/DB_PORT/DB_USER/DB_PASSWORD.
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { DataSource } from 'typeorm';
import { createApp } from '../src/app.factory.js';
import type { AppConfig } from '../src/config/config.js';
import { connect } from '../src/database/data-source.js';
import { seed } from '../src/database/seed/seed.js';
import { e2eConfig, OWNER_EMAIL, OWNER_PASSWORD, resetDatabase } from './setup-db.js';

let config: AppConfig;
let ds: DataSource;
let app: INestApplication;
let http: ReturnType<typeof request>;
let server: { version: string; timeZone: string };

let branchId: string;
let ownerToken: string;
const roleIds: Record<string, string> = {};

const api = (path: string) => `/api/v1${path}`;
const bearer = (token: string) => ({ Authorization: `Bearer ${token}`, 'X-Client-Type': 'mobile' });
const asOwner = () => ({ ...bearer(ownerToken), 'X-Branch-Id': branchId });

async function mobileLogin(login: string, password: string) {
  const res = await http.post(api('/auth/login')).set('X-Client-Type', 'mobile').send({ login, password });
  return res;
}

beforeAll(async () => {
  config = e2eConfig();
  server = await resetDatabase(config);
  ds = await connect(config);
  await ds.runMigrations();
  const report = await seed(ds, config);
  expect(report.ownerCreated).toBe(true);
  app = await createApp(config, { logger: false });
  await app.init();
  http = request(app.getHttpServer());

  const login = await mobileLogin(OWNER_EMAIL, OWNER_PASSWORD);
  expect(login.status).toBe(200);
  ownerToken = login.body.data.tokens.accessToken;
  branchId = login.body.data.user.activeBranchId;
  const roles = await http.get(api('/roles')).set(asOwner());
  for (const r of roles.body.data) roleIds[r.code] = r.id;
}, 120_000);

afterAll(async () => {
  await app?.close();
  await ds?.destroy();
});

describe(`database setup`, () => {
  it('reports the server under test', () => {
    console.log(`DB under test: ${server.version}, server time zone ${server.timeZone}`);
  });

  it('creates all 82 tables and is idempotent', async () => {
    const [{ n }] = await ds.query('SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = ?', [config.DB_NAME]);
    expect(Number(n)).toBe(82 + 1); // + TypeORM's migrations table
    expect(await ds.showMigrations()).toBe(false);
    const again = await seed(ds, config);
    expect(again.created).toEqual({});
  });

  it('stores timestamps in UTC even when the server runs in local time (XAMPP)', async () => {
    const [{ created_at }] = await ds.query('SELECT created_at FROM users WHERE email = ?', [OWNER_EMAIL]);
    const drift = Math.abs(new Date(created_at).getTime() - Date.now());
    expect(drift).toBeLessThan(10 * 60_000);
  });

  it('round-trips JSON columns (MariaDB stores JSON as LONGTEXT)', async () => {
    const res = await http.get(api('/settings')).set(asOwner());
    expect(res.status).toBe(200);
    const warning = res.body.data.find((s: { key: string }) => s.key === 'expiry.warningDays');
    expect(warning).toEqual({ key: 'expiry.warningDays', value: 3, scope: 'GLOBAL' });
  });
});

describe('envelope, health and validation', () => {
  it('GET /health is public', async () => {
    const res = await http.get(api('/health'));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ success: true, data: { status: 'ok', checks: { database: 'ok' } } });
    expect(res.headers['x-request-id']).toMatch(/^req_/);
  });

  it('rejects requests without a session', async () => {
    const res = await http.get(api('/auth/me'));
    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ success: false, errorCode: 'UNAUTHENTICATED', details: [] });
  });

  it('reports field-level validation errors', async () => {
    const res = await http.post(api('/units')).set(bearer(ownerToken)).send({ code: '', unitType: 'WEIGHT' });
    expect(res.status).toBe(400);
    expect(res.body.errorCode).toBe('VALIDATION_ERROR');
    const fields = res.body.details.map((d: { field: string }) => d.field);
    expect(fields).toEqual(expect.arrayContaining(['code', 'name', 'symbol', 'unitType']));
  });

  it('requires X-Branch-Id on branch-scoped routes and checks access', async () => {
    const missing = await http.get(api('/products')).set(bearer(ownerToken));
    expect(missing.status).toBe(400);
    const unknown = await http.get(api('/products')).set({ ...bearer(ownerToken), 'X-Branch-Id': '0193a4f2-0000-7000-8000-000000000000' });
    expect(unknown.status).toBe(403);
    expect(unknown.body.errorCode).toBe('BRANCH_ACCESS_DENIED');
  });
});

describe('auth: web cookie mode', () => {
  it('sets HttpOnly cookies, returns no tokens, and enforces CSRF on writes', async () => {
    const agent = request.agent(app.getHttpServer());
    const login = await agent.post(api('/auth/login')).send({ login: OWNER_EMAIL, password: OWNER_PASSWORD });
    expect(login.status).toBe(200);
    expect(login.body.data.tokens).toBeNull();
    const cookies = (login.headers['set-cookie'] as unknown as string[]).join('\n');
    expect(cookies).toMatch(/sb_at=.*HttpOnly/);
    expect(cookies).toMatch(/sb_rt=.*Path=\/api\/v1\/auth.*HttpOnly/);
    const csrf = /sb_csrf=([^;]+)/.exec(cookies)![1];

    expect((await agent.get(api('/auth/me'))).status).toBe(200);
    const noCsrf = await agent.post(api('/auth/change-password')).send({ currentPassword: 'x', newPassword: 'y'.repeat(12) });
    expect(noCsrf.status).toBe(403);
    const withCsrf = await agent.post(api('/auth/change-password')).set('X-CSRF-Token', csrf).send({ currentPassword: 'wrong', newPassword: 'y'.repeat(12) });
    expect(withCsrf.body.errorCode).toBe('INVALID_CREDENTIALS'); // past the CSRF check

    const refreshed = await agent.post(api('/auth/refresh')).set('X-CSRF-Token', csrf).send();
    expect(refreshed.status).toBe(200);
    // The CSRF token stays the same for the session, so requests racing a refresh still pass.
    const after = (refreshed.headers['set-cookie'] as unknown as string[]).join('\n');
    expect(/sb_csrf=([^;]+)/.exec(after)?.[1]).toBe(csrf);
    const logout = await agent.post(api('/auth/logout')).set('X-CSRF-Token', csrf);
    expect(logout.status).toBe(204);
  });
});

describe('auth: mobile token mode', () => {
  it('rotates refresh tokens and revokes the family on logout', async () => {
    const login = await mobileLogin(OWNER_EMAIL, OWNER_PASSWORD);
    const { accessToken, refreshToken } = login.body.data.tokens;

    const refreshed = await http.post(api('/auth/refresh')).set('X-Client-Type', 'mobile').send({ refreshToken });
    expect(refreshed.status).toBe(200);
    const next = refreshed.body.data.tokens;
    expect(next.refreshToken).not.toBe(refreshToken);

    // An access token issued before the rotation keeps working until it expires.
    expect((await http.get(api('/auth/me')).set(bearer(accessToken))).status).toBe(200);
    // The spent refresh token cannot be used again.
    expect((await http.post(api('/auth/refresh')).set('X-Client-Type', 'mobile').send({ refreshToken })).status).toBe(401);

    expect((await http.post(api('/auth/logout')).set(bearer(next.accessToken))).status).toBe(204);
    expect((await http.get(api('/auth/me')).set(bearer(next.accessToken))).status).toBe(401);
    expect((await http.post(api('/auth/refresh')).set('X-Client-Type', 'mobile').send({ refreshToken: next.refreshToken })).status).toBe(401);
  });

  it('returns the current user with branch, roles and permissions', async () => {
    const res = await http.get(api('/auth/me')).set(bearer(ownerToken));
    expect(res.body.data).toMatchObject({ email: OWNER_EMAIL, activeBranchId: branchId, mustChangePassword: true });
    expect(res.body.data.permissions).toHaveLength(88);
    expect(res.body.data.roles).toEqual([{ branchId: null, roleId: roleIds.OWNER, roleCode: 'OWNER' }]);
  });
});

describe('users, roles and permissions', () => {
  let cashierId: string;

  it('lists the 7 system roles and 88 permissions', async () => {
    const roles = await http.get(api('/roles')).set(asOwner());
    expect(roles.body.data.map((r: { code: string }) => r.code).sort()).toEqual(
      ['ACCOUNTANT', 'BAKER', 'CASHIER', 'INVENTORY', 'MANAGER', 'OWNER', 'PURCHASE_MANAGER'],
    );
    const perms = await http.get(api('/permissions')).set(bearer(ownerToken));
    expect(perms.body.data).toHaveLength(88);
  });

  it('creates a cashier who can sell but not see users or stock', async () => {
    const created = await http.post(api('/users')).set(asOwner()).send({
      name: 'Asha', phone: '9876543210', password: 'Cashier-Pass-1', roles: [{ branchId, roleId: roleIds.CASHIER }],
    });
    expect(created.status).toBe(201);
    cashierId = created.body.data.id;

    const dup = await http.post(api('/users')).set(asOwner()).send({
      name: 'Asha 2', phone: '9876543210', password: 'Cashier-Pass-1', roles: [{ branchId, roleId: roleIds.CASHIER }],
    });
    expect(dup.status).toBe(409);
    expect(dup.body.errorCode).toBe('DUPLICATE');

    const login = await mobileLogin('9876543210', 'Cashier-Pass-1');
    expect(login.status).toBe(200);
    const cashier = { ...bearer(login.body.data.tokens.accessToken), 'X-Branch-Id': branchId };
    expect((await http.get(api('/products')).set(cashier)).status).toBe(200);
    const users = await http.get(api('/users')).set(cashier);
    expect(users.status).toBe(403);
    expect(users.body.errorCode).toBe('FORBIDDEN');
    expect((await http.get(api('/items')).set(cashier)).status).toBe(403);
  });

  it('locks an account after 5 wrong passwords', async () => {
    for (let i = 0; i < 5; i++) {
      expect((await mobileLogin('9876543210', 'wrong-password')).body.errorCode).toBe('INVALID_CREDENTIALS');
    }
    const locked = await mobileLogin('9876543210', 'Cashier-Pass-1');
    expect(locked.status).toBe(401);
    expect(locked.body.errorCode).toBe('ACCOUNT_LOCKED');
    // unknown logins look the same as wrong passwords
    expect((await mobileLogin('nobody@e2e.test', 'whatever')).body.errorCode).toBe('INVALID_CREDENTIALS');
  });

  it('owner can reset the password, which unlocks the account', async () => {
    const reset = await http.post(api(`/users/${cashierId}/reset-password`)).set(asOwner()).send({ newPassword: 'Cashier-Pass-2' });
    expect(reset.status).toBe(204);
    expect((await mobileLogin('9876543210', 'Cashier-Pass-2')).status).toBe(200);
  });

  it('keeps at least one owner', async () => {
    const me = (await http.get(api('/auth/me')).set(bearer(ownerToken))).body.data;
    const res = await http.put(api(`/users/${me.id}/roles`)).set(asOwner()).send({ roles: [{ branchId, roleId: roleIds.MANAGER }] });
    expect(res.status).toBe(409);
  });

  it('custom roles: create, grant permissions, delete', async () => {
    const role = await http.post(api('/roles')).set(asOwner()).send({ code: 'SHIFT_LEAD', name: 'Shift lead', permissions: ['pos.access', 'sales.view'] });
    expect(role.status).toBe(201);
    expect(role.body.data.permissions).toEqual(['pos.access', 'sales.view']);
    const bad = await http.put(api(`/roles/${role.body.data.id}/permissions`)).set(asOwner()).send({ permissions: ['not.a_permission'] });
    expect(bad.status).toBe(422);
    const owner = await http.put(api(`/roles/${roleIds.OWNER}/permissions`)).set(asOwner()).send({ permissions: [] });
    expect(owner.status).toBe(409);
    expect((await http.delete(api(`/roles/${role.body.data.id}`)).set(asOwner())).status).toBe(204);
    expect((await http.delete(api(`/roles/${roleIds.CASHIER}`)).set(asOwner())).status).toBe(409);
  });
});

describe('catalog', () => {
  let taxId: string;
  let cakesId: string;
  let pcsId: string;
  let variantId: string;

  beforeAll(async () => {
    taxId = (await http.get(api('/tax-categories')).set(bearer(ownerToken))).body.data.find((t: { name: string }) => t.name === 'GST 5%').id;
    cakesId = (await http.get(api('/categories?scope=PRODUCT')).set(bearer(ownerToken))).body.data.find((c: { name: string }) => c.name === 'Cakes').id;
    pcsId = (await http.get(api('/units')).set(bearer(ownerToken))).body.data.find((u: { code: string }) => u.code === 'pcs').id;
  });

  it('creates a manufactured product and its stock item', async () => {
    const res = await http.post(api('/products')).set(asOwner()).send({
      categoryId: cakesId, name: 'Black Forest', productType: 'MANUFACTURED', inventoryPolicy: 'BATCH_TRACKED', taxCategoryId: taxId,
      variants: [{ name: '1 kg', sku: 'BF-1KG', barcode: '8901234567890', sellingPrice: '850.00', baseUnitId: pcsId }],
    });
    expect(res.status).toBe(201);
    const v = res.body.data.variants[0];
    variantId = v.id;
    expect(v).toMatchObject({ sku: 'BF-1KG', sellingPrice: '850.00', baseQuantity: '1.0000', version: 1, availableQty: '0.0000' });
    expect(v.itemId).toBeTruthy();
    expect(res.body.data.taxCategory).toMatchObject({ name: 'GST 5%', ratePercent: '5.00' });

    const item = await http.get(api(`/items/${v.itemId}`)).set(asOwner());
    expect(item.body.data).toMatchObject({ itemType: 'FINISHED_GOOD', sku: 'BF-1KG', isBatchTracked: true, stock: { stockStatus: 'OUT_OF_STOCK' } });
  });

  it('rejects a duplicate SKU and rolls back the auto-created item', async () => {
    const before = (await http.get(api('/items?pageSize=200')).set(asOwner())).body.meta.totalItems;
    const res = await http.post(api(`/products/${(await http.get(api('/products')).set(asOwner())).body.data[0].id}/variants`)).set(asOwner())
      .send({ name: '2 kg', sku: 'BF-1KG', sellingPrice: '1600.00', baseUnitId: pcsId });
    expect(res.status).toBe(409);
    expect(res.body.errorCode).toBe('DUPLICATE');
    expect((await http.get(api('/items?pageSize=200')).set(asOwner())).body.meta.totalItems).toBe(before);
  });

  it('uses optimistic locking on variant edits', async () => {
    const ok = await http.patch(api(`/variants/${variantId}`)).set(asOwner()).send({ mrp: '900.00', version: 1 });
    expect(ok.status).toBe(200);
    expect(ok.body.data.version).toBe(2);
    const stale = await http.patch(api(`/variants/${variantId}`)).set(asOwner()).send({ mrp: '950.00', version: 1 });
    expect(stale.status).toBe(409);
    expect(stale.body.errorCode).toBe('VERSION_CONFLICT');
  });

  it('changes price with history and an audit entry', async () => {
    const res = await http.post(api(`/variants/${variantId}/price`)).set(asOwner()).send({ newPrice: '899.00', reason: 'Cream cost increase', version: 2 });
    expect(res.status).toBe(200);
    expect(res.body.data.sellingPrice).toBe('899.00');
    const history = await http.get(api(`/variants/${variantId}/price-history`)).set(asOwner());
    expect(history.body.data[0]).toMatchObject({ oldPrice: '850.00', newPrice: '899.00', reason: 'Cream cost increase' });
    const audit = await http.get(api('/audit-logs?action=product.price_changed')).set(asOwner());
    expect(audit.body.data[0]).toMatchObject({ entityId: variantId, before: { sellingPrice: '850.00' }, after: { sellingPrice: '899.00' }, actorType: 'USER' });
  });

  it('looks up a variant by barcode for the POS', async () => {
    const res = await http.get(api('/variants/lookup?code=8901234567890')).set(asOwner());
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ productName: 'Black Forest', price: '899.00', taxRate: '5.00', stockControlled: true, availableQty: '0.0000' });
    expect((await http.get(api('/variants/lookup?code=nope')).set(asOwner())).status).toBe(404);
  });

  it('paginates product lists', async () => {
    const res = await http.get(api('/products?page=1&pageSize=1&sort=-createdAt')).set(asOwner());
    expect(res.body.meta).toEqual({ page: 1, pageSize: 1, totalItems: 1, totalPages: 1 });
    expect((await http.get(api('/products?sort=password')).set(asOwner())).status).toBe(400);
  });

  it('manages raw-material items and branch reorder settings', async () => {
    const kg = (await http.get(api('/units')).set(bearer(ownerToken))).body.data.find((u: { code: string }) => u.code === 'kg').id;
    const item = await http.post(api('/items')).set(asOwner()).send({ itemType: 'RAW_MATERIAL', name: 'Butter (Amul)', sku: 'RM-BUTTER', baseUnitId: kg, defaultShelfLife: { value: 90, unit: 'DAYS' } });
    expect(item.status).toBe(201);
    const settings = await http.put(api(`/items/${item.body.data.id}/branch-settings`)).set(asOwner()).send({ minStock: '10.0000', safetyStock: '2.5' });
    expect(settings.body.data).toMatchObject({ minStock: '10.0000', safetyStock: '2.5000', isStocked: true });
    const bad = await http.put(api(`/items/${item.body.data.id}/branch-settings`)).set(asOwner()).send({ maxStock: '5' });
    expect(bad.status).toBe(422);
    expect((await http.delete(api(`/items/${item.body.data.id}`)).set(asOwner())).status).toBe(204);
  });

  it('refuses to delete a category that still has products', async () => {
    const res = await http.delete(api(`/categories/${cakesId}`)).set(bearer(ownerToken));
    expect(res.status).toBe(409);
  });
});

describe('settings and reference data', () => {
  it('overrides a setting for the branch and rejects unknown keys', async () => {
    const ok = await http.patch(api('/settings')).set(asOwner()).send({ scope: 'BRANCH', values: { 'pos.maxDiscountPercent': 15 } });
    expect(ok.status).toBe(200);
    expect(ok.body.data.find((s: { key: string }) => s.key === 'pos.maxDiscountPercent')).toEqual({ key: 'pos.maxDiscountPercent', value: 15, scope: 'BRANCH' });
    const bad = await http.patch(api('/settings')).set(asOwner()).send({ scope: 'GLOBAL', values: { 'made.up': 1 } });
    expect(bad.status).toBe(400);
  });

  it('only allows mass↔volume conversions for a specific item', async () => {
    const units = (await http.get(api('/units')).set(bearer(ownerToken))).body.data;
    const id = (code: string) => units.find((u: { code: string }) => u.code === code).id;
    const res = await http.post(api('/unit-conversions')).set(bearer(ownerToken)).send({ fromUnitId: id('l'), toUnitId: id('kg'), factor: '1.03' });
    expect(res.status).toBe(422);
    expect(res.body.errorCode).toBe('UNIT_CONVERSION_NOT_FOUND');
  });

  it('lists seeded payment accounts and branches', async () => {
    const accounts = await http.get(api('/payment-accounts')).set(asOwner());
    expect(accounts.body.data.map((a: { name: string }) => a.name)).toEqual(['Bank account', 'Cash drawer', 'UPI QR']);
    const branches = await http.get(api('/branches')).set(bearer(ownerToken));
    expect(branches.body.data[0]).toMatchObject({ code: 'MAIN', timezone: 'Asia/Kolkata', currency: 'INR', businessDayCutoff: '04:00' });
  });
});
