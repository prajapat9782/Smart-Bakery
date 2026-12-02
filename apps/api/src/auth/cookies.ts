import { randomBytes } from 'node:crypto';
import type { CookieOptions, Response } from 'express';
import type { AppConfig } from '../config/config.js';
import type { IssuedTokens } from './tokens.service.js';

export const COOKIE_ACCESS = 'sb_at';
export const COOKIE_REFRESH = 'sb_rt';
export const COOKIE_CSRF = 'sb_csrf';

const base = (config: AppConfig): CookieOptions => ({ secure: config.COOKIE_SECURE, sameSite: 'strict' });

/**
 * Web (cookie) mode: access + refresh in HttpOnly cookies, CSRF token readable by the SPA.
 * Pass the current CSRF value on refresh: the token stays the same for the whole session,
 * so requests already in flight with it are not rejected when a refresh lands.
 */
export function setSessionCookies(res: Response, config: AppConfig, tokens: IssuedTokens, keepCsrf?: string): void {
  res.cookie(COOKIE_ACCESS, tokens.accessToken, { ...base(config), httpOnly: true, path: '/api', expires: tokens.accessExpiresAt });
  res.cookie(COOKIE_REFRESH, tokens.refreshToken, {
    ...base(config),
    httpOnly: true,
    path: '/api/v1/auth',
    expires: tokens.refreshExpiresAt,
  });
  res.cookie(COOKIE_CSRF, keepCsrf ?? randomBytes(24).toString('base64url'), { ...base(config), httpOnly: false, path: '/', expires: tokens.refreshExpiresAt });
}

export function clearSessionCookies(res: Response, config: AppConfig): void {
  res.clearCookie(COOKIE_ACCESS, { ...base(config), httpOnly: true, path: '/api' });
  res.clearCookie(COOKIE_REFRESH, { ...base(config), httpOnly: true, path: '/api/v1/auth' });
  res.clearCookie(COOKIE_CSRF, { ...base(config), path: '/' });
}
