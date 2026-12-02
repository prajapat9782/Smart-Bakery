import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { AuditLog } from '../database/entities/index.js';
import type { Json } from '../database/entities/json.js';
import { uuidv7 } from '../database/ids.js';
import { requestContext } from './request-context.js';

export interface AuditEntry {
  action: string; // e.g. 'product.price_changed'
  entityType: string;
  entityId?: string | null;
  before?: Json | null;
  after?: Json | null;
  reason?: string | null;
  branchId?: string | null;
}

/** Insert-only audit trail for stock, price, payment, purchase, recipe and permission changes (PRD §15.1). */
@Injectable()
export class AuditService {
  constructor(private readonly ds: DataSource) {}

  /** Pass the transaction's manager so the audit row commits or rolls back with the change. */
  async record(entry: AuditEntry, manager: EntityManager = this.ds.manager): Promise<void> {
    const ctx = requestContext.get();
    await manager.insert(AuditLog, {
      id: uuidv7(),
      branchId: entry.branchId !== undefined ? entry.branchId : (ctx?.branchId ?? null),
      userId: ctx?.userId ?? null,
      actorType: ctx?.userId ? 'USER' : 'SYSTEM',
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      beforeData: entry.before ?? null,
      afterData: entry.after ?? null,
      reason: entry.reason ?? null,
      ipAddress: ctx?.ip?.slice(0, 45) ?? null,
      requestId: ctx?.requestId ?? null,
    });
  }
}
