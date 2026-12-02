// Checks the implemented routes against docs/api/openapi.yaml without a database:
// same method + path, same permission (x-permission), same branch-header rule,
// same public/private status, and every phase-1 operation implemented.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, MODULE_METADATA, PATH_METADATA } from '@nestjs/common/constants.js';
import { parse } from 'yaml';
import { AuthModule } from './auth/auth.module.js';
import { BRANCH_MODE, IS_PUBLIC, PERMISSION } from './auth/decorators.js';
import { HealthController } from './health/health.controller.js';
import { FEATURE_MODULES } from './modules/index.js';

type Op = { 'x-permission'?: string; 'x-phase': number; security?: unknown[]; parameters?: { $ref?: string }[] };
const spec = parse(readFileSync(resolve(import.meta.dirname, '../../../docs/api/openapi.yaml'), 'utf8')) as {
  paths: Record<string, Record<string, Op>>;
};

/** Phase-1 operations deliberately left for later, with the reason. */
const DEFERRED: Record<string, string> = {
  'POST /attachments': 'file storage (local disk vs S3) decided in phase 2',
  'GET /attachments/{id}': 'file storage (local disk vs S3) decided in phase 2',
  'POST /branches': 'multi-branch is phase 7 (x-phase 7 in the spec)',
};

interface Route {
  key: string;
  permission?: string;
  isPublic: boolean;
  branch: 'required' | 'optional' | 'none';
}

function routes(): Route[] {
  const controllers = [HealthController, ...[AuthModule, ...FEATURE_MODULES].flatMap((m) => (Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, m) ?? []) as (new (...a: never[]) => object)[])];
  const out: Route[] = [];
  for (const ctrl of controllers) {
    const base = String(Reflect.getMetadata(PATH_METADATA, ctrl) ?? '').replace(/^\/|\/$/g, '');
    for (const name of Object.getOwnPropertyNames(ctrl.prototype)) {
      const handler = (ctrl.prototype as Record<string, unknown>)[name];
      if (name === 'constructor' || typeof handler !== 'function') continue;
      const method = Reflect.getMetadata(METHOD_METADATA, handler) as RequestMethod | undefined;
      if (method === undefined) continue;
      const sub = String(Reflect.getMetadata(PATH_METADATA, handler) ?? '').replace(/^\/|\/$/g, '');
      const path = `/${[base, sub].filter(Boolean).join('/')}`.replace(/:(\w+)/g, '{$1}');
      const meta = <T>(key: string) => (Reflect.getMetadata(key, handler) ?? Reflect.getMetadata(key, ctrl)) as T | undefined;
      out.push({
        key: `${RequestMethod[method]} ${path}`,
        permission: meta<string>(PERMISSION),
        isPublic: meta<boolean>(IS_PUBLIC) ?? false,
        branch: meta<Route['branch']>(BRANCH_MODE) ?? 'required',
      });
    }
  }
  return out;
}

const implemented = routes();
const specOps = Object.entries(spec.paths).flatMap(([path, methods]) =>
  Object.entries(methods).map(([m, op]) => ({ key: `${m.toUpperCase()} ${path}`, op })),
);

describe('API contract (docs/api/openapi.yaml)', () => {
  it('has no duplicate routes', () => {
    const keys = implemented.map((r) => r.key);
    expect(keys.filter((k, i) => keys.indexOf(k) !== i)).toEqual([]);
  });

  it.each(implemented.map((r) => [r.key, r] as const))('%s matches the spec', (key, route) => {
    const op = specOps.find((o) => o.key === key)?.op;
    expect(op, `${key} is not in openapi.yaml`).toBeDefined();
    expect(route.permission, 'x-permission').toBe(op!['x-permission']);
    expect(route.isPublic, 'security: [] (public)').toBe(Array.isArray(op!.security) && op!.security.length === 0);
    const specNeedsBranch = (op!.parameters ?? []).some((p) => p.$ref?.endsWith('/BranchHeader'));
    if (route.isPublic) return; // the guard ignores branches on public routes
    if (specNeedsBranch) expect(route.branch, 'X-Branch-Id required').toBe('required');
    else expect(route.branch, 'X-Branch-Id not required').not.toBe('required');
  });

  it('implements every phase-1 operation (except the documented deferrals)', () => {
    const missing = specOps
      .filter((o) => o.op['x-phase'] === 1 && !DEFERRED[o.key])
      .map((o) => o.key)
      .filter((k) => !implemented.some((r) => r.key === k));
    expect(missing).toEqual([]);
  });
});
