import { Body, Controller, Get, Headers, HttpCode, Inject, Post, Req, Res, SetMetadata } from '@nestjs/common';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { APP_CONFIG, type AppConfig } from '../config/config.js';
import { forbidden, unauthenticated } from '../common/errors.js';
import { uuid } from '../common/schemas.js';
import { csrfValid } from './access.guard.js';
import { AuthService } from './auth.service.js';
import { clearSessionCookies, COOKIE_CSRF, COOKIE_REFRESH, setSessionCookies } from './cookies.js';
import { Auth, type AuthUser, Branch, Public, RequirePermission } from './decorators.js';
import type { IssuedTokens } from './tokens.service.js';

export const LOGIN_THROTTLE = 'sb:loginThrottle';
const LoginThrottle = () => SetMetadata(LOGIN_THROTTLE, true);

const LoginRequest = z.object({
  login: z.string().trim().min(1).max(150),
  password: z.string().min(1).max(200),
  branchId: uuid.optional(),
});
const PinLoginRequest = z.object({
  userId: uuid,
  pin: z.string().regex(/^[0-9]{4,6}$/),
  registerCode: z.string().max(20).optional(),
});
const RefreshRequest = z.object({ refreshToken: z.string().min(20).max(200).optional() }).optional();
const ChangePasswordRequest = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: z.string().min(10, 'at least 10 characters').max(200),
});

type ClientType = string | undefined;
const isMobile = (clientType: ClientType) => clientType?.toLowerCase() === 'mobile';

/**
 * /auth (docs/api/openapi.yaml, tag Auth).
 * Web clients get HttpOnly cookies; `X-Client-Type: mobile` gets tokens in the body.
 */
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  @Public()
  @LoginThrottle()
  @Post('login')
  @HttpCode(200)
  async login(
    @Body({ schema: LoginRequest }) body: z.infer<typeof LoginRequest>,
    @Headers('x-client-type') clientType: ClientType,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { user, tokens } = await this.auth.login(body.login, body.password, body.branchId, this.meta(req));
    return this.respond(user, tokens, clientType, res);
  }

  @Branch('required')
  @RequirePermission('pos.access')
  @LoginThrottle()
  @Post('pin-login')
  @HttpCode(200)
  async pinLogin(
    @Body({ schema: PinLoginRequest }) body: z.infer<typeof PinLoginRequest>,
    @Auth() auth: AuthUser,
    @Headers('x-client-type') clientType: ClientType,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { user, tokens } = await this.auth.pinLogin(body.userId, body.pin, auth.branchId!, this.meta(req));
    return this.respond(user, tokens, clientType, res);
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  async refresh(
    @Body({ schema: RefreshRequest }) body: z.infer<typeof RefreshRequest>,
    @Headers('x-client-type') clientType: ClientType,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    let token = body?.refreshToken;
    if (!token) {
      // Cookie mode: the refresh cookie is sent automatically, so require the CSRF header too.
      token = (req.cookies as Record<string, string> | undefined)?.[COOKIE_REFRESH];
      if (token && !csrfValid(req)) throw forbidden('Missing or invalid CSRF token');
    }
    if (!token) throw unauthenticated();
    const { user, tokens } = await this.auth.refresh(token, this.meta(req));
    const csrf = (req.cookies as Record<string, string> | undefined)?.[COOKIE_CSRF];
    return this.respond(user, tokens, clientType, res, csrf);
  }

  @Branch('none')
  @Post('logout')
  @HttpCode(204)
  async logout(@Auth() auth: AuthUser, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.auth.logout(auth.sessionId);
    clearSessionCookies(res, this.config);
  }

  @Branch('optional')
  @Get('me')
  async me(@Auth() auth: AuthUser) {
    const user = await this.auth.currentUserBasics(auth.id);
    return this.auth.currentUser(auth.id, await this.auth.pickBranch(user, auth.branchId));
  }

  @Branch('none')
  @Post('change-password')
  @HttpCode(204)
  async changePassword(
    @Body({ schema: ChangePasswordRequest }) body: z.infer<typeof ChangePasswordRequest>,
    @Auth() auth: AuthUser,
  ): Promise<void> {
    await this.auth.changePassword(auth.id, auth.sessionId, body.currentPassword, body.newPassword);
  }

  private meta(req: Request) {
    return { userAgent: req.header('user-agent'), ip: req.ip ?? null };
  }

  private respond(user: unknown, tokens: IssuedTokens, clientType: ClientType, res: Response, keepCsrf?: string) {
    if (isMobile(clientType)) {
      return {
        user,
        tokens: {
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
          accessExpiresAt: tokens.accessExpiresAt.toISOString(),
          refreshExpiresAt: tokens.refreshExpiresAt.toISOString(),
        },
      };
    }
    setSessionCookies(res, this.config, tokens, keepCsrf);
    return { user, tokens: null };
  }
}
