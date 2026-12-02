import { Body, Controller, Delete, Get, HttpCode, Injectable, Module, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { hash } from '@node-rs/argon2';
import { DataSource, type EntityManager, In } from 'typeorm';
import { z } from 'zod';
import { AccessService } from '../../auth/access.service.js';
import { Auth, type AuthUser, Branch, RequirePermission } from '../../auth/decorators.js';
import { TokensService } from '../../auth/tokens.service.js';
import { AuditService } from '../../common/audit.service.js';
import { conflict, forbidden, notFound, unprocessable } from '../../common/errors.js';
import { like, paginate } from '../../common/query.js';
import { idParam, pageQuery, type PageQuery, uuid } from '../../common/schemas.js';
import { Permission, Role, RolePermission, User, UserRole } from '../../database/entities/index.js';
import { uuidv7 } from '../../database/ids.js';

// ---------------------------------------------------------------- schemas
const Assignment = z.object({ branchId: uuid.nullable(), roleId: uuid, roleCode: z.string().optional() });
const email = z.string().trim().toLowerCase().email().max(150);
const phone = z.string().trim().regex(/^\+?[0-9]{10,15}$/, '10–15 digits');
const pin = z.string().regex(/^[0-9]{4,6}$/);
const password = z.string().min(10, 'at least 10 characters').max(200);

const CreateUserRequest = z
  .object({
    name: z.string().trim().min(2).max(150),
    email: email.optional(),
    phone: phone.optional(),
    password,
    pin: pin.optional(),
    defaultBranchId: uuid.optional(),
    roles: z.array(Assignment).min(1),
  })
  .refine((u) => u.email || u.phone, { message: 'email or phone is required', path: ['email'] });
const UpdateUserRequest = z
  .object({ name: z.string().trim().min(2).max(150), email: email.nullable(), phone: phone.nullable(), isActive: z.boolean(), defaultBranchId: uuid.nullable(), pin: pin.nullable() })
  .partial()
  .refine((o) => Object.keys(o).length > 0, 'send at least one field');
const SetUserRolesRequest = z.object({ roles: z.array(Assignment) });
const ResetPasswordRequest = z.object({ newPassword: password, mustChange: z.boolean().optional() });
const UserListQuery = pageQuery.extend({ roleId: uuid.optional() });

const CreateRoleRequest = z.object({
  code: z.string().regex(/^[A-Z_]{3,50}$/, 'UPPER_CASE letters and _'),
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(255).optional(),
  permissions: z.array(z.string()),
});
const UpdateRoleRequest = z
  .object({ name: z.string().trim().min(2).max(100), description: z.string().trim().max(255).nullable() })
  .partial()
  .refine((o) => Object.keys(o).length > 0, 'send at least one field');
const SetRolePermissionsRequest = z.object({ permissions: z.array(z.string()) });

type AssignmentInput = z.infer<typeof Assignment>;

// ---------------------------------------------------------------- service
@Injectable()
export class UsersService {
  constructor(
    private readonly ds: DataSource,
    private readonly access: AccessService,
    private readonly tokens: TokensService,
    private readonly audit: AuditService,
  ) {}

  // ---------- users
  async list(caller: AuthUser, query: z.infer<typeof UserListQuery>) {
    const qb = this.ds.getRepository(User).createQueryBuilder('u').where('u.deleted_at IS NULL');
    // Users who work in the active branch, plus all-branch users (owners).
    qb.andWhere('EXISTS (SELECT 1 FROM user_roles x WHERE x.user_id = u.id AND (x.branch_id = :branch OR x.branch_id IS NULL))', { branch: caller.branchId });
    if (query.q) qb.andWhere('(u.name LIKE :q OR u.email LIKE :q OR u.phone LIKE :q)', { q: like(query.q) });
    if (query.isActive !== undefined) qb.andWhere('u.is_active = :active', { active: query.isActive ? 1 : 0 });
    if (query.roleId) qb.andWhere('EXISTS (SELECT 1 FROM user_roles y WHERE y.user_id = u.id AND y.role_id = :roleId)', { roleId: query.roleId });
    return paginate(qb, query as PageQuery, { name: 'u.name', createdAt: 'u.created_at', lastLoginAt: 'u.last_login_at' }, 'name', (u) => this.toUser(u));
  }

  async get(id: string) {
    const user = await this.ds.getRepository(User).findOneBy({ id });
    if (!user || user.deletedAt) throw notFound('User');
    return this.toUser(user);
  }

  async create(caller: AuthUser, input: z.infer<typeof CreateUserRequest>) {
    await this.checkAssignments(caller, input.roles);
    const id = uuidv7();
    await this.ds.transaction(async (m) => {
      await m.insert(User, {
        id, name: input.name, email: input.email ?? null, phone: input.phone ?? null, passwordHash: await hash(input.password),
        posPinHash: input.pin ? await hash(input.pin) : null, isActive: true, mustChangePassword: true, failedLoginCount: 0,
        lockedUntil: null, lastLoginAt: null, defaultBranchId: input.defaultBranchId ?? caller.branchId, deletedAt: null,
      }); // duplicate email/phone → 409 DUPLICATE
      await this.writeAssignments(m, id, input.roles, caller.id);
      await this.audit.record({ action: 'user.created', entityType: 'user', entityId: id, after: { name: input.name, email: input.email ?? null, roles: input.roles } }, m);
    });
    this.access.invalidate(id);
    return this.get(id);
  }

  async update(caller: AuthUser, id: string, input: z.infer<typeof UpdateUserRequest>) {
    const before = await this.get(id);
    if (input.isActive === false) {
      if (id === caller.id) throw conflict('CONFLICT', "You can't deactivate your own account");
      await this.assertNotLastOwner(id);
    }
    const { pin: newPin, ...fields } = input;
    const changes = { ...fields, ...(newPin !== undefined ? { posPinHash: newPin ? await hash(newPin) : null } : {}) };
    await this.ds.getRepository(User).update({ id }, changes);
    if (input.isActive === false) await this.tokens.revokeAllForUser(id);
    const after = await this.get(id);
    await this.audit.record({ action: 'user.updated', entityType: 'user', entityId: id, before: strip(before), after: strip(after) });
    return after;
  }

  async setRoles(caller: AuthUser, id: string, roles: AssignmentInput[]) {
    const before = await this.get(id);
    await this.checkAssignments(caller, roles);
    const ownerRole = await this.role('OWNER');
    const removesOwner = before.roles.some((r) => r.roleId === ownerRole.id) && !roles.some((r) => r.roleId === ownerRole.id);
    if (removesOwner) {
      if (id === caller.id) throw conflict('CONFLICT', "You can't remove your own owner role");
      await this.assertNotLastOwner(id);
    }
    await this.ds.transaction(async (m) => {
      await m.delete(UserRole, { userId: id });
      await this.writeAssignments(m, id, roles, caller.id);
      await this.audit.record({ action: 'user.roles_changed', entityType: 'user', entityId: id, before: before.roles, after: roles }, m);
    });
    this.access.invalidate(id);
    return this.get(id);
  }

  async resetPassword(id: string, input: z.infer<typeof ResetPasswordRequest>) {
    await this.get(id);
    await this.ds.getRepository(User).update({ id }, {
      passwordHash: await hash(input.newPassword), mustChangePassword: input.mustChange ?? true, failedLoginCount: 0, lockedUntil: null,
    });
    await this.tokens.revokeAllForUser(id);
    await this.audit.record({ action: 'user.password_reset', entityType: 'user', entityId: id });
  }

  // ---------- roles
  async roles() {
    const roles = await this.ds.getRepository(Role).find({ order: { isSystem: 'DESC', name: 'ASC' } });
    return Promise.all(roles.map((r) => this.toRole(r)));
  }

  async roleById(id: string) {
    const role = await this.ds.getRepository(Role).findOneBy({ id });
    if (!role) throw notFound('Role');
    return this.toRole(role);
  }

  async createRole(input: z.infer<typeof CreateRoleRequest>) {
    const id = uuidv7();
    await this.ds.transaction(async (m) => {
      await m.insert(Role, { id, code: input.code, name: input.name, description: input.description ?? null, isSystem: false });
      await this.writePermissions(m, id, input.permissions);
      await this.audit.record({ action: 'role.created', entityType: 'role', entityId: id, after: input }, m);
    });
    return this.roleById(id);
  }

  async updateRole(id: string, input: z.infer<typeof UpdateRoleRequest>) {
    const before = await this.roleById(id);
    await this.ds.getRepository(Role).update({ id }, input);
    const after = await this.roleById(id);
    await this.audit.record({ action: 'role.updated', entityType: 'role', entityId: id, before: { name: before.name, description: before.description }, after: input });
    return after;
  }

  async deleteRole(id: string) {
    const role = await this.roleById(id);
    if (role.isSystem) throw conflict('CONFLICT', 'System roles cannot be deleted');
    if (await this.ds.getRepository(UserRole).existsBy({ roleId: id })) throw conflict('CONFLICT', 'The role is still assigned to users');
    await this.ds.transaction(async (m) => {
      await m.delete(RolePermission, { roleId: id });
      await m.delete(Role, { id });
      await this.audit.record({ action: 'role.deleted', entityType: 'role', entityId: id, before: role }, m);
    });
  }

  async setRolePermissions(id: string, codes: string[]) {
    const before = await this.roleById(id);
    if (before.code === 'OWNER') throw conflict('CONFLICT', 'The owner role always has every permission');
    await this.ds.transaction(async (m) => {
      await m.delete(RolePermission, { roleId: id });
      await this.writePermissions(m, id, codes);
      await this.audit.record({ action: 'role.permissions_changed', entityType: 'role', entityId: id, before: before.permissions, after: [...new Set(codes)].sort() }, m);
    });
    this.access.invalidate();
    return this.roleById(id);
  }

  async permissions() {
    return (await this.ds.getRepository(Permission).find({ order: { module: 'ASC', action: 'ASC' } })).map((p) => ({
      id: p.id, code: p.code, module: p.module, action: p.action, description: p.description,
    }));
  }

  // ---------- helpers
  private async role(code: string) {
    return this.ds.getRepository(Role).findOneByOrFail({ code });
  }

  private async writePermissions(m: EntityManager, roleId: string, codes: string[]) {
    const unique = [...new Set(codes)];
    const perms = unique.length ? await m.findBy(Permission, { code: In(unique) }) : [];
    const missing = unique.filter((c) => !perms.some((p) => p.code === c));
    if (missing.length) throw unprocessable('VALIDATION_ERROR', 'Unknown permission codes', missing.map((c) => ({ field: 'permissions', message: c })));
    if (perms.length) await m.insert(RolePermission, perms.map((p) => ({ roleId, permissionId: p.id })));
  }

  private async writeAssignments(m: EntityManager, userId: string, roles: AssignmentInput[], createdBy: string) {
    const unique = new Map(roles.map((r) => [`${r.roleId}:${r.branchId ?? '*'}`, r]));
    for (const r of unique.values()) {
      await m.insert(UserRole, { id: uuidv7(), userId, roleId: r.roleId, branchId: r.branchId, createdBy });
    }
  }

  /**
   * Prevents privilege escalation: only owners hand out OWNER or all-branch roles;
   * everyone else can only grant roles whose permissions they hold, in branches they can access.
   */
  private async checkAssignments(caller: AuthUser, roles: AssignmentInput[]) {
    const callerIsOwner = (await this.access.roles(caller.id)).some((r) => r.roleCode === 'OWNER');
    const roleRows = roles.length ? await this.ds.getRepository(Role).findBy({ id: In([...new Set(roles.map((r) => r.roleId))]) }) : [];
    for (const [i, a] of roles.entries()) {
      const role = roleRows.find((r) => r.id === a.roleId);
      if (!role) throw unprocessable('VALIDATION_ERROR', 'Unknown role', [{ field: `roles[${i}].roleId`, message: 'not found' }]);
      if (callerIsOwner) continue;
      if (role.code === 'OWNER' || a.branchId === null) throw forbidden('Only an owner can grant this role');
      if (!(await this.access.canAccessBranch(caller.id, a.branchId))) throw forbidden('You have no access to that branch');
      const rolePerms: { code: string }[] = await this.ds.query(
        'SELECT p.code FROM role_permissions rp JOIN permissions p ON p.id = rp.permission_id WHERE rp.role_id = ?',
        [role.id],
      );
      const mine = await this.access.permissions(caller.id, a.branchId);
      if (rolePerms.some((p) => !mine.has(p.code))) throw forbidden(`You can't grant ${role.name}: it has permissions you don't hold`);
    }
  }

  private async assertNotLastOwner(userId: string) {
    const ownerRole = await this.role('OWNER');
    const owners: { user_id: string }[] = await this.ds.query(
      `SELECT DISTINCT ur.user_id FROM user_roles ur JOIN users u ON u.id = ur.user_id
       WHERE ur.role_id = ? AND u.is_active = 1 AND u.deleted_at IS NULL`,
      [ownerRole.id],
    );
    if (owners.length === 1 && owners[0].user_id === userId) throw conflict('CONFLICT', 'At least one active owner must remain');
  }

  private async toUser(u: User) {
    const roles = await this.ds
      .getRepository(UserRole)
      .createQueryBuilder('ur')
      .innerJoin(Role, 'r', 'r.id = ur.role_id')
      .select(['ur.branch_id AS branchId', 'ur.role_id AS roleId', 'r.code AS roleCode'])
      .where('ur.user_id = :id', { id: u.id })
      .getRawMany<{ branchId: string | null; roleId: string; roleCode: string }>();
    return {
      id: u.id, name: u.name, email: u.email, phone: u.phone, isActive: u.isActive, lastLoginAt: u.lastLoginAt,
      defaultBranchId: u.defaultBranchId, roles, createdAt: u.createdAt,
    };
  }

  private async toRole(r: Role) {
    const perms: { code: string }[] = await this.ds.query(
      r.code === 'OWNER'
        ? 'SELECT code FROM permissions ORDER BY code'
        : 'SELECT p.code FROM role_permissions rp JOIN permissions p ON p.id = rp.permission_id WHERE rp.role_id = ? ORDER BY p.code',
      r.code === 'OWNER' ? [] : [r.id],
    );
    return { id: r.id, code: r.code, name: r.name, description: r.description, isSystem: r.isSystem, permissions: perms.map((p) => p.code) };
  }
}

/** Audit snapshots without timestamps that change on every read. */
const strip = (u: Awaited<ReturnType<UsersService['get']>>) => ({ name: u.name, email: u.email, phone: u.phone, isActive: u.isActive, defaultBranchId: u.defaultBranchId });

// ---------------------------------------------------------------- controllers
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @RequirePermission('users.view')
  list(@Auth() auth: AuthUser, @Query({ schema: UserListQuery }) query: z.infer<typeof UserListQuery>) {
    return this.users.list(auth, query);
  }

  @Post()
  @RequirePermission('users.manage')
  create(@Auth() auth: AuthUser, @Body({ schema: CreateUserRequest }) body: z.infer<typeof CreateUserRequest>) {
    return this.users.create(auth, body);
  }

  @Get(':id')
  @RequirePermission('users.view')
  get(@Param('id', { schema: idParam }) id: string) {
    return this.users.get(id);
  }

  @Patch(':id')
  @RequirePermission('users.manage')
  update(@Auth() auth: AuthUser, @Param('id', { schema: idParam }) id: string, @Body({ schema: UpdateUserRequest }) body: z.infer<typeof UpdateUserRequest>) {
    return this.users.update(auth, id, body);
  }

  @Put(':id/roles')
  @RequirePermission('users.manage')
  setRoles(@Auth() auth: AuthUser, @Param('id', { schema: idParam }) id: string, @Body({ schema: SetUserRolesRequest }) body: z.infer<typeof SetUserRolesRequest>) {
    return this.users.setRoles(auth, id, body.roles);
  }

  @Post(':id/reset-password')
  @HttpCode(204)
  @RequirePermission('users.manage')
  async resetPassword(@Param('id', { schema: idParam }) id: string, @Body({ schema: ResetPasswordRequest }) body: z.infer<typeof ResetPasswordRequest>): Promise<void> {
    await this.users.resetPassword(id, body);
  }
}

@Controller('roles')
export class RolesController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @RequirePermission('roles.view')
  list() {
    return this.users.roles();
  }

  @Post()
  @RequirePermission('roles.manage')
  create(@Body({ schema: CreateRoleRequest }) body: z.infer<typeof CreateRoleRequest>) {
    return this.users.createRole(body);
  }

  @Get(':id')
  @RequirePermission('roles.view')
  get(@Param('id', { schema: idParam }) id: string) {
    return this.users.roleById(id);
  }

  @Patch(':id')
  @RequirePermission('roles.manage')
  update(@Param('id', { schema: idParam }) id: string, @Body({ schema: UpdateRoleRequest }) body: z.infer<typeof UpdateRoleRequest>) {
    return this.users.updateRole(id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermission('roles.manage')
  async remove(@Param('id', { schema: idParam }) id: string): Promise<void> {
    await this.users.deleteRole(id);
  }

  @Put(':id/permissions')
  @RequirePermission('roles.manage')
  setPermissions(@Param('id', { schema: idParam }) id: string, @Body({ schema: SetRolePermissionsRequest }) body: z.infer<typeof SetRolePermissionsRequest>) {
    return this.users.setRolePermissions(id, body.permissions);
  }
}

@Controller('permissions')
@Branch('none')
export class PermissionsController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @RequirePermission('roles.view')
  list() {
    return this.users.permissions();
  }
}

@Module({ controllers: [UsersController, RolesController, PermissionsController], providers: [UsersService] })
export class UsersModule {}
