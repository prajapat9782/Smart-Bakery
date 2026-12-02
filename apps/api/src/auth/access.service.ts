import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

export interface RoleGrant {
  roleId: string;
  roleCode: string;
  branchId: string | null;
}

interface Cached {
  at: number;
  roles: RoleGrant[];
  /** permission codes per branch id; '*' = union over all assignments (branch-less routes) */
  perms: Map<string, Set<string>>;
}

/**
 * Effective permissions for a user in a branch (docs/rbac/PERMISSION_MATRIX.md).
 * - A role assignment with branch_id NULL applies to every branch.
 * - OWNER holds every permission, whatever role_permissions says.
 * Cached for a few seconds; any role/permission change calls invalidate().
 */
@Injectable()
export class AccessService {
  private readonly cache = new Map<string, Cached>();
  private allPermissions: Promise<Set<string>> | null = null;
  private static readonly TTL_MS = 10_000;

  constructor(private readonly ds: DataSource) {}

  invalidate(userId?: string): void {
    if (userId) this.cache.delete(userId);
    else this.cache.clear();
    this.allPermissions = null;
  }

  async roles(userId: string): Promise<RoleGrant[]> {
    return (await this.load(userId)).roles;
  }

  /** Branches the user can act in. `all` = holds a branch-less (global) assignment. */
  async branchAccess(userId: string): Promise<{ all: boolean; branchIds: Set<string> }> {
    const roles = await this.roles(userId);
    return {
      all: roles.some((r) => r.branchId === null),
      branchIds: new Set(roles.map((r) => r.branchId).filter((b): b is string => b !== null)),
    };
  }

  async canAccessBranch(userId: string, branchId: string): Promise<boolean> {
    const access = await this.branchAccess(userId);
    return access.all || access.branchIds.has(branchId);
  }

  /** Permissions in `branchId`; with null, the union over all the user's assignments. */
  async permissions(userId: string, branchId: string | null): Promise<Set<string>> {
    const entry = await this.load(userId);
    const key = branchId ?? '*';
    let set = entry.perms.get(key);
    if (!set) {
      const relevant = entry.roles.filter((r) => branchId === null || r.branchId === null || r.branchId === branchId);
      if (relevant.some((r) => r.roleCode === 'OWNER')) {
        set = await this.all();
      } else if (relevant.length === 0) {
        set = new Set();
      } else {
        const rows: { code: string }[] = await this.ds.query(
          `SELECT DISTINCT p.code FROM role_permissions rp JOIN permissions p ON p.id = rp.permission_id
           WHERE rp.role_id IN (${relevant.map(() => '?').join(',')})`,
          relevant.map((r) => r.roleId),
        );
        set = new Set(rows.map((r) => r.code));
      }
      entry.perms.set(key, set);
    }
    return set;
  }

  private all(): Promise<Set<string>> {
    this.allPermissions ??= this.ds
      .query('SELECT code FROM permissions')
      .then((rows: { code: string }[]) => new Set(rows.map((r) => r.code)));
    return this.allPermissions;
  }

  private async load(userId: string): Promise<Cached> {
    const hit = this.cache.get(userId);
    if (hit && Date.now() - hit.at < AccessService.TTL_MS) return hit;
    const rows: { role_id: string; role_code: string; branch_id: string | null }[] = await this.ds.query(
      `SELECT ur.role_id, r.code AS role_code, ur.branch_id FROM user_roles ur JOIN roles r ON r.id = ur.role_id
       WHERE ur.user_id = ?`,
      [userId],
    );
    const entry: Cached = {
      at: Date.now(),
      roles: rows.map((r) => ({ roleId: r.role_id, roleCode: r.role_code, branchId: r.branch_id })),
      perms: new Map(),
    };
    this.cache.set(userId, entry);
    return entry;
  }
}
