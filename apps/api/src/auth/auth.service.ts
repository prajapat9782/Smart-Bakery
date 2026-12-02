import { HttpStatus, Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';
import { DataSource } from 'typeorm';
import { APP_CONFIG, type AppConfig } from '../config/config.js';
import { AuditService } from '../common/audit.service.js';
import { AppError, forbidden, unauthenticated } from '../common/errors.js';
import { Branch, User } from '../database/entities/index.js';
import { AccessService } from './access.service.js';
import { branchDenied } from './access.guard.js';
import { TokensService, type IssuedTokens } from './tokens.service.js';

export interface CurrentUserDto {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  activeBranchId: string;
  branches: { id: string; name: string }[];
  roles: { branchId: string | null; roleId: string; roleCode: string }[];
  permissions: string[];
  mustChangePassword: boolean;
}

interface Meta {
  userAgent?: string;
  ip?: string | null;
}

const invalidCredentials = () => unauthenticated('INVALID_CREDENTIALS', 'Wrong login or password');

@Injectable()
export class AuthService implements OnModuleInit {
  /** Hash checked when the login matches no user, so unknown logins take as long as wrong passwords. */
  private dummyHash!: string;

  constructor(
    private readonly ds: DataSource,
    private readonly tokens: TokensService,
    private readonly access: AccessService,
    private readonly audit: AuditService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async onModuleInit(): Promise<void> {
    this.dummyHash = await hash('not-a-real-password-just-for-timing');
  }

  async login(login: string, password: string, requestedBranchId: string | undefined, meta: Meta) {
    const users = this.ds.getRepository(User);
    const key = login.trim().toLowerCase();
    const user = await users
      .createQueryBuilder('u')
      .addSelect('u.passwordHash')
      .where('(u.email = :key OR u.phone = :key) AND u.deleted_at IS NULL', { key })
      .getOne();

    // Always verify a hash, found or not (no early return for unknown logins).
    const passwordOk = await verify(user?.passwordHash ?? this.dummyHash, password).catch(() => false);
    if (!user) throw invalidCredentials();

    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      throw new AppError(HttpStatus.UNAUTHORIZED, 'ACCOUNT_LOCKED', 'Too many failed attempts. Try again later.');
    }
    if (!passwordOk || !user.isActive) {
      if (passwordOk) throw invalidCredentials(); // inactive: don't count, don't reveal
      const failures = user.failedLoginCount + 1;
      const lock = failures >= this.config.LOGIN_MAX_ATTEMPTS;
      await users.update(
        { id: user.id },
        lock
          ? { failedLoginCount: 0, lockedUntil: new Date(Date.now() + this.config.LOGIN_LOCK_MINUTES * 60_000) }
          : { failedLoginCount: failures },
      );
      throw invalidCredentials();
    }

    const branchId = await this.pickBranch(user, requestedBranchId);
    await users.update({ id: user.id }, { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() });
    const tokens = await this.tokens.issue(user.id, meta);
    await this.audit.record({ action: 'auth.login', entityType: 'user', entityId: user.id, branchId });
    return { user: await this.currentUser(user.id, branchId), tokens };
  }

  /** Cashier switch on a shared counter (requires the caller to hold pos.access; checked by the guard). */
  async pinLogin(userId: string, pin: string, branchId: string, meta: Meta) {
    const user = await this.ds
      .getRepository(User)
      .createQueryBuilder('u')
      .addSelect('u.posPinHash')
      .where('u.id = :userId AND u.deleted_at IS NULL AND u.is_active = 1', { userId })
      .getOne();
    const ok = await verify(user?.posPinHash ?? this.dummyHash, pin).catch(() => false);
    if (!user || !user.posPinHash || !ok) throw invalidCredentials();
    const perms = await this.access.permissions(user.id, branchId);
    if (!(await this.access.canAccessBranch(user.id, branchId)) || !perms.has('pos.access')) throw forbidden();
    const tokens = await this.tokens.issue(user.id, meta);
    await this.audit.record({ action: 'auth.pin_login', entityType: 'user', entityId: user.id, branchId });
    return { user: await this.currentUser(user.id, branchId), tokens };
  }

  async refresh(refreshToken: string, meta: Meta): Promise<{ user: CurrentUserDto; tokens: IssuedTokens }> {
    const tokens = await this.tokens.rotate(refreshToken, meta);
    const user = await this.ds.getRepository(User).findOneByOrFail({ id: tokens.userId });
    return { user: await this.currentUser(user.id, await this.pickBranch(user, undefined)), tokens };
  }

  async logout(sessionId: string): Promise<void> {
    const family = await this.tokens.familyOf(sessionId);
    if (family) await this.tokens.revokeFamily(family);
  }

  async changePassword(userId: string, sessionId: string, current: string, next: string): Promise<void> {
    const users = this.ds.getRepository(User);
    const user = await users.createQueryBuilder('u').addSelect('u.passwordHash').where('u.id = :userId', { userId }).getOneOrFail();
    if (!(await verify(user.passwordHash, current).catch(() => false))) throw invalidCredentials();
    await users.update({ id: userId }, { passwordHash: await hash(next), mustChangePassword: false });
    const family = await this.tokens.familyOf(sessionId);
    await this.tokens.revokeAllForUser(userId, family ?? undefined);
    await this.audit.record({ action: 'auth.password_changed', entityType: 'user', entityId: userId, branchId: null });
  }

  async currentUserBasics(userId: string): Promise<Pick<User, 'id' | 'defaultBranchId'>> {
    const user = await this.ds.getRepository(User).findOneBy({ id: userId });
    if (!user) throw unauthenticated();
    return { id: user.id, defaultBranchId: user.defaultBranchId };
  }

  /** Requested branch if allowed, else the user's default branch, else the first one they can access. */
  async pickBranch(user: Pick<User, 'id' | 'defaultBranchId'>, requested: string | undefined | null): Promise<string> {
    const branches = await this.accessibleBranches(user.id);
    if (branches.length === 0) throw forbidden('No role is assigned to this account yet');
    if (requested) {
      if (!branches.some((b) => b.id === requested)) throw branchDenied();
      return requested;
    }
    return branches.find((b) => b.id === user.defaultBranchId)?.id ?? branches[0].id;
  }

  async accessibleBranches(userId: string): Promise<{ id: string; name: string }[]> {
    const access = await this.access.branchAccess(userId);
    const qb = this.ds
      .getRepository(Branch)
      .createQueryBuilder('b')
      .select(['b.id', 'b.name'])
      .where('b.is_active = 1 AND b.deleted_at IS NULL')
      .orderBy('b.name');
    if (!access.all) {
      if (access.branchIds.size === 0) return [];
      qb.andWhere('b.id IN (:...ids)', { ids: [...access.branchIds] });
    }
    return (await qb.getMany()).map((b) => ({ id: b.id, name: b.name }));
  }

  async currentUser(userId: string, activeBranchId: string): Promise<CurrentUserDto> {
    const user = await this.ds.getRepository(User).findOneByOrFail({ id: userId });
    const roles = await this.access.roles(userId);
    const permissions = await this.access.permissions(userId, activeBranchId);
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      activeBranchId,
      branches: await this.accessibleBranches(userId),
      roles: roles.map((r) => ({ branchId: r.branchId, roleId: r.roleId, roleCode: r.roleCode })),
      permissions: [...permissions].sort(),
      mustChangePassword: user.mustChangePassword,
    };
  }
}
