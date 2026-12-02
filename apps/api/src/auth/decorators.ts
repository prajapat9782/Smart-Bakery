import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Request } from 'express';

/** What the access guard attaches to every authenticated request. */
export interface AuthUser {
  id: string;
  sessionId: string;
  /** Active branch from X-Branch-Id (null on branch-less routes). */
  branchId: string | null;
  /** Effective permissions in branchId (or the union, on branch-less routes). */
  permissions: Set<string>;
  /** true when the request was authenticated by cookie (web), false for bearer (mobile). */
  viaCookie: boolean;
}

export type AuthedRequest = Request & { auth?: AuthUser };

export const IS_PUBLIC = 'sb:isPublic';
export const BRANCH_MODE = 'sb:branchMode';
export const PERMISSION = 'sb:permission';

/** No sign-in needed. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/**
 * Branch handling (docs/api: `X-Branch-Id`).
 * - 'required' (default): header required, user must have a role in that branch.
 * - 'optional': used when present (e.g. /auth/me), otherwise null.
 * - 'none': ignored.
 */
export const Branch = (mode: 'required' | 'optional' | 'none') => SetMetadata(BRANCH_MODE, mode);

/** Permission code from docs/rbac/permissions.yaml (the `x-permission` of the operation). */
export const RequirePermission = (code: string) => SetMetadata(PERMISSION, code);

/** The authenticated user; throws if used on a public route without a user. */
export const Auth = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser => {
  const auth = ctx.switchToHttp().getRequest<AuthedRequest>().auth;
  if (!auth) throw new Error('@Auth() used on a route without authentication');
  return auth;
});

/** Active branch id; only on branch-required routes. */
export const BranchId = createParamDecorator((_: unknown, ctx: ExecutionContext): string => {
  const branchId = ctx.switchToHttp().getRequest<AuthedRequest>().auth?.branchId;
  if (!branchId) throw new Error('@BranchId() used on a route without a required branch');
  return branchId;
});
