import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';
import type { Json } from './json.js';

// Columns mirror docs/erd/schema.sql (snake_case via SnakeNamingStrategy).
// DB defaults (created_at, updated_at, flags) are left to the database.

@Entity('branches')
export class Branch {
  @PrimaryColumn('char', { length: 36 }) id: string;
  @Column('varchar', { length: 30 }) code: string;
  @Column('varchar', { length: 150 }) name: string;
  @Column('varchar', { length: 200, nullable: true }) legalName: string | null;
  @Column('varchar', { length: 15, nullable: true }) gstin: string | null;
  @Column('char', { length: 2, nullable: true }) stateCode: string | null;
  @Column('text', { nullable: true }) address: string | null;
  @Column('varchar', { length: 20, nullable: true }) phone: string | null;
  @Column('varchar', { length: 150, nullable: true }) email: string | null;
  @Column('varchar', { length: 50 }) timezone: string;
  @Column('char', { length: 3 }) currency: string;
  @Column('time') businessDayCutoff: string;
  @Column('boolean') isActive: boolean;
  @CreateDateColumn({ type: 'datetime', precision: 3 }) createdAt: Date;
  @Column('datetime', { precision: 3, nullable: true }) deletedAt: Date | null;
}

@Entity('users')
export class User {
  @PrimaryColumn('char', { length: 36 }) id: string;
  @Column('varchar', { length: 150 }) name: string;
  @Column('varchar', { length: 150, nullable: true }) email: string | null;
  @Column('varchar', { length: 20, nullable: true }) phone: string | null;
  @Column('varchar', { length: 255, select: false }) passwordHash: string;
  @Column('varchar', { length: 255, nullable: true, select: false }) posPinHash: string | null;
  @Column('boolean') isActive: boolean;
  @Column('boolean') mustChangePassword: boolean;
  @Column('int') failedLoginCount: number;
  @Column('datetime', { precision: 3, nullable: true }) lockedUntil: Date | null;
  @Column('datetime', { precision: 3, nullable: true }) lastLoginAt: Date | null;
  @Column('char', { length: 36, nullable: true }) defaultBranchId: string | null;
  @CreateDateColumn({ type: 'datetime', precision: 3 }) createdAt: Date;
  @Column('datetime', { precision: 3, nullable: true }) deletedAt: Date | null;
}

@Entity('roles')
export class Role {
  @PrimaryColumn('char', { length: 36 }) id: string;
  @Column('varchar', { length: 50 }) code: string;
  @Column('varchar', { length: 100 }) name: string;
  @Column('varchar', { length: 255, nullable: true }) description: string | null;
  @Column('boolean') isSystem: boolean;
}

@Entity('permissions')
export class Permission {
  @PrimaryColumn('char', { length: 36 }) id: string;
  @Column('varchar', { length: 100 }) code: string;
  @Column('varchar', { length: 50 }) module: string;
  @Column('varchar', { length: 50 }) action: string;
  @Column('varchar', { length: 255, nullable: true }) description: string | null;
}

@Entity('role_permissions')
export class RolePermission {
  @PrimaryColumn('char', { length: 36 }) roleId: string;
  @PrimaryColumn('char', { length: 36 }) permissionId: string;
}

@Entity('user_roles')
export class UserRole {
  @PrimaryColumn('char', { length: 36 }) id: string;
  @Column('char', { length: 36 }) userId: string;
  @Column('char', { length: 36 }) roleId: string;
  /** null = all branches */
  @Column('char', { length: 36, nullable: true }) branchId: string | null;
  @Column('char', { length: 36, nullable: true }) createdBy: string | null;
}

@Entity('auth_sessions')
export class AuthSession {
  @PrimaryColumn('char', { length: 36 }) id: string;
  @Column('char', { length: 36 }) userId: string;
  @Column('char', { length: 64 }) refreshTokenHash: string;
  @Column('char', { length: 36 }) familyId: string;
  @Column('varchar', { length: 255, nullable: true }) userAgent: string | null;
  @Column('varchar', { length: 45, nullable: true }) ipAddress: string | null;
  @Column('datetime', { precision: 3 }) expiresAt: Date;
  @Column('datetime', { precision: 3, nullable: true }) revokedAt: Date | null;
}

@Entity('settings')
export class Setting {
  @PrimaryColumn('char', { length: 36 }) id: string;
  @Column('char', { length: 36, nullable: true }) branchId: string | null;
  @Column('varchar', { length: 100 }) settingKey: string;
  @Column('json') value: Json;
  @Column('char', { length: 36, nullable: true }) updatedBy: string | null;
}

@Entity('document_sequences')
export class DocumentSequence {
  @PrimaryColumn('char', { length: 36 }) id: string;
  @Column('char', { length: 36 }) branchId: string;
  @Column('varchar', { length: 30 }) docType: string;
  @Column('varchar', { length: 20 }) prefix: string;
  @Column('varchar', { length: 9 }) fiscalYear: string;
  @Column('bigint') nextNumber: string;
  @Column('tinyint') padding: number;
}

@Entity('audit_logs')
export class AuditLog {
  @PrimaryColumn('char', { length: 36 }) id: string;
  @Column('char', { length: 36, nullable: true }) branchId: string | null;
  @Column('char', { length: 36, nullable: true }) userId: string | null;
  @Column('varchar', { length: 10 }) actorType: 'USER' | 'SYSTEM' | 'AI';
  @Column('varchar', { length: 100 }) action: string;
  @Column('varchar', { length: 60 }) entityType: string;
  @Column('char', { length: 36, nullable: true }) entityId: string | null;
  @Column('json', { nullable: true }) beforeData: Json | null;
  @Column('json', { nullable: true }) afterData: Json | null;
  @Column('varchar', { length: 500, nullable: true }) reason: string | null;
  @Column('varchar', { length: 45, nullable: true }) ipAddress: string | null;
  @Column('varchar', { length: 64, nullable: true }) requestId: string | null;
  @CreateDateColumn({ type: 'datetime', precision: 3 }) createdAt: Date;
}

@Entity('notification_rules')
export class NotificationRule {
  @PrimaryColumn('char', { length: 36 }) id: string;
  @Column('char', { length: 36, nullable: true }) branchId: string | null;
  @Column('varchar', { length: 40 }) eventType: string;
  @Column('boolean') isEnabled: boolean;
  @Column('json', { nullable: true }) thresholds: Json | null;
  @Column('varchar', { length: 10 }) severity: string;
  @Column('json') channels: string[];
  @Column('json', { nullable: true }) recipientRoleIds: string[] | null;
  @Column('int') cooldownMinutes: number;
}
