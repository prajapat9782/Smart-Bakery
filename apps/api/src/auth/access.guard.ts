import { timingSafeEqual } from 'node:crypto';
import { type CanActivate, type ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AppError, badRequest, forbidden, unauthenticated } from '../common/errors.js';
import { requestContext } from '../common/request-context.js';
import { UUID_RE } from '../database/ids.js';
import { AccessService } from './access.service.js';
import { COOKIE_ACCESS, COOKIE_CSRF } from './cookies.js';
import { type AuthedRequest, BRANCH_MODE, IS_PUBLIC, PERMISSION } from './decorators.js';
import { TokensService } from './tokens.service.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export const branchDenied = () =>
  new AppError(HttpStatus.FORBIDDEN, 'BRANCH_ACCESS_DENIED', 'You have no access to this branch');

/** Compares the X-CSRF-Token header with the sb_csrf cookie (double-submit). */
export function csrfValid(req: AuthedRequest): boolean {
  const header = req.header('x-csrf-token');
  const cookie = (req.cookies as Record<string, string> | undefined)?.[COOKIE_CSRF];
  if (!header || !cookie || header.length !== cookie.length) return false;
  return timingSafeEqual(Buffer.from(header), Buffer.from(cookie));
}

/**
 * One global guard, so the order is explicit:
 *   1. authenticate (Bearer for mobile, sb_at cookie for web) + CSRF for cookie writes
 *   2. resolve X-Branch-Id and check the user has a role there
 *   3. check the route's permission in that branch
 * Routes are closed by default; @Public() opens one.
 */
@Injectable()
export class AccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokensService,
    private readonly access: AccessService,
    private readonly ds: DataSource,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;
    const req = context.switchToHttp().getRequest<AuthedRequest>();

    // 1. authentication
    const bearer = /^Bearer (.+)$/i.exec(req.header('authorization') ?? '')?.[1];
    const cookie = (req.cookies as Record<string, string> | undefined)?.[COOKIE_ACCESS];
    const token = bearer ?? cookie;
    if (!token) throw unauthenticated();
    const viaCookie = !bearer;
    if (viaCookie && !SAFE_METHODS.has(req.method) && !csrfValid(req)) {
      throw forbidden('Missing or invalid CSRF token');
    }
    const payload = await this.tokens.verifyAccess(token);

    // 2. branch
    const mode = this.reflector.getAllAndOverride<'required' | 'optional' | 'none'>(BRANCH_MODE, targets) ?? 'required';
    const header = req.header('x-branch-id');
    let branchId: string | null = null;
    if (mode !== 'none' && (header || mode === 'required')) {
      if (!header) throw badRequest('X-Branch-Id header is required', [{ field: 'X-Branch-Id', message: 'required' }]);
      if (!UUID_RE.test(header)) throw badRequest('X-Branch-Id must be a UUID', [{ field: 'X-Branch-Id', message: 'invalid' }]);
      const active: unknown[] = await this.ds.query(
        'SELECT 1 FROM branches WHERE id = ? AND is_active = 1 AND deleted_at IS NULL',
        [header],
      );
      if (!active.length || !(await this.access.canAccessBranch(payload.sub, header))) throw branchDenied();
      branchId = header;
    }

    // 3. permission
    const permissions = await this.access.permissions(payload.sub, branchId);
    const required = this.reflector.getAllAndOverride<string | undefined>(PERMISSION, targets);
    if (required && !permissions.has(required)) throw forbidden();

    req.auth = { id: payload.sub, sessionId: payload.sid, branchId, permissions, viaCookie };
    const ctx = requestContext.get();
    if (ctx) Object.assign(ctx, { userId: payload.sub, branchId });
    return true;
  }
}
