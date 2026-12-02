import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { DataSource, IsNull } from 'typeorm';
import { APP_CONFIG, type AppConfig } from '../config/config.js';
import { unauthenticated } from '../common/errors.js';
import { AuthSession } from '../database/entities/index.js';
import { uuidv7 } from '../database/ids.js';

export interface IssuedTokens {
  userId: string;
  accessToken: string;
  refreshToken: string;
  accessExpiresAt: Date;
  refreshExpiresAt: Date;
  sessionId: string;
  familyId: string;
}

interface AccessPayload {
  sub: string;
  sid: string;
  fam: string;
}

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

/** Seconds a just-rotated refresh token may be presented again without counting as theft (two tabs refreshing at once). */
const REUSE_GRACE_MS = 30_000;

/**
 * Access JWT (short) + opaque refresh token stored hashed in auth_sessions.
 * Every refresh rotates: the old row is revoked and a new row joins the same family.
 * A refresh token presented after rotation (outside the grace window) is treated as
 * stolen and revokes the whole family (docs/api/README.md §3).
 */
@Injectable()
export class TokensService {
  constructor(
    private readonly ds: DataSource,
    private readonly jwt: JwtService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async issue(userId: string, meta: { userAgent?: string; ip?: string | null; familyId?: string }): Promise<IssuedTokens> {
    const now = Date.now();
    const sessionId = uuidv7();
    const familyId = meta.familyId ?? uuidv7();
    const refreshToken = randomBytes(32).toString('base64url');
    const refreshExpiresAt = new Date(now + this.config.REFRESH_TOKEN_TTL_DAYS * 86_400_000);
    const accessExpiresAt = new Date(now + this.config.ACCESS_TOKEN_TTL_MINUTES * 60_000);

    await this.ds.getRepository(AuthSession).insert({
      id: sessionId,
      userId,
      refreshTokenHash: sha256(refreshToken),
      familyId,
      userAgent: meta.userAgent?.slice(0, 255) ?? null,
      ipAddress: meta.ip ?? null,
      expiresAt: refreshExpiresAt,
      revokedAt: null,
    });
    const payload: AccessPayload = { sub: userId, sid: sessionId, fam: familyId };
    const accessToken = await this.jwt.signAsync(payload, { expiresIn: this.config.ACCESS_TOKEN_TTL_MINUTES * 60 });
    return { userId, accessToken, refreshToken, accessExpiresAt, refreshExpiresAt, sessionId, familyId };
  }

  /** Verifies the JWT and that its session family is still alive and the user still active. */
  async verifyAccess(token: string): Promise<AccessPayload> {
    let payload: AccessPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessPayload>(token);
    } catch (e) {
      throw (e as Error).name === 'TokenExpiredError'
        ? unauthenticated('TOKEN_EXPIRED', 'Session expired, refresh the token')
        : unauthenticated();
    }
    const rows: unknown[] = await this.ds.query(
      `SELECT 1 FROM auth_sessions s JOIN users u ON u.id = s.user_id
       WHERE s.user_id = ? AND s.family_id = ? AND s.revoked_at IS NULL AND s.expires_at > ?
         AND u.is_active = 1 AND u.deleted_at IS NULL
       LIMIT 1`,
      [payload.sub, payload.fam, new Date()],
    );
    if (rows.length === 0) throw unauthenticated();
    return payload;
  }

  async rotate(refreshToken: string, meta: { userAgent?: string; ip?: string | null }): Promise<IssuedTokens> {
    const repo = this.ds.getRepository(AuthSession);
    const session = await repo.findOneBy({ refreshTokenHash: sha256(refreshToken) });
    if (!session) throw unauthenticated();

    if (session.revokedAt) {
      const recentlyRotated = Date.now() - session.revokedAt.getTime() < REUSE_GRACE_MS;
      const familyAlive = await repo.existsBy({ familyId: session.familyId, revokedAt: IsNull() });
      if (!(recentlyRotated && familyAlive)) await this.revokeFamily(session.familyId);
      throw unauthenticated();
    }
    if (session.expiresAt.getTime() <= Date.now()) throw unauthenticated('UNAUTHENTICATED', 'Session expired, sign in again');

    // Spend the token exactly once, even under concurrent refreshes.
    const spent = await repo.update({ id: session.id, revokedAt: IsNull() }, { revokedAt: new Date() });
    if (!spent.affected) throw unauthenticated();

    const user: { is_active: number; deleted_at: Date | null }[] = await this.ds.query(
      'SELECT is_active, deleted_at FROM users WHERE id = ?',
      [session.userId],
    );
    if (!user[0] || !user[0].is_active || user[0].deleted_at) {
      await this.revokeFamily(session.familyId);
      throw unauthenticated();
    }
    return this.issue(session.userId, { ...meta, familyId: session.familyId });
  }

  async revokeFamily(familyId: string): Promise<void> {
    await this.ds.getRepository(AuthSession).update({ familyId, revokedAt: IsNull() }, { revokedAt: new Date() });
  }

  /** Signs the user out everywhere, optionally keeping one session family (the caller's). */
  async revokeAllForUser(userId: string, exceptFamilyId?: string): Promise<void> {
    await this.ds.query(
      `UPDATE auth_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL ${exceptFamilyId ? 'AND family_id <> ?' : ''}`,
      exceptFamilyId ? [new Date(), userId, exceptFamilyId] : [new Date(), userId],
    );
  }

  async familyOf(sessionId: string): Promise<string | null> {
    return (await this.ds.getRepository(AuthSession).findOneBy({ id: sessionId }))?.familyId ?? null;
  }
}
