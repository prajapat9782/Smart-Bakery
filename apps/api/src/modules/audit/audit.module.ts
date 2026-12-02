import { Controller, Get, Injectable, Module, Query } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { z } from 'zod';
import { BranchId, RequirePermission } from '../../auth/decorators.js';
import { badRequest } from '../../common/errors.js';
import { Paged } from '../../common/http.js';
import { istDayStartUtc } from '../../common/query.js';
import { date, pageQuery, uuid } from '../../common/schemas.js';
import { AuditLog } from '../../database/entities/index.js';

const AuditQuery = pageQuery.extend({
  from: date.optional(),
  to: date.optional(),
  entityType: z.string().max(60).optional(),
  entityId: uuid.optional(),
  userId: uuid.optional(),
  action: z.string().max(100).optional(),
});

@Injectable()
export class AuditLogsService {
  constructor(private readonly ds: DataSource) {}

  async search(branchId: string, q: z.infer<typeof AuditQuery>) {
    if (q.from && q.to && q.from > q.to) throw badRequest('from must be on or before to');
    const qb = this.ds
      .getRepository(AuditLog)
      .createQueryBuilder('a')
      .leftJoin('users', 'u', 'u.id = a.user_id')
      .addSelect('u.name', 'user_name')
      // Entries of this branch plus organisation-wide ones (roles, taxes, ...).
      .where('(a.branch_id = :branchId OR a.branch_id IS NULL)', { branchId });
    if (q.from) qb.andWhere('a.created_at >= :from', { from: istDayStartUtc(q.from) });
    if (q.to) qb.andWhere('a.created_at < :to', { to: new Date(istDayStartUtc(q.to).getTime() + 86_400_000) });
    if (q.entityType) qb.andWhere('a.entity_type = :et', { et: q.entityType });
    if (q.entityId) qb.andWhere('a.entity_id = :eid', { eid: q.entityId });
    if (q.userId) qb.andWhere('a.user_id = :uid', { uid: q.userId });
    if (q.action) qb.andWhere('a.action = :action', { action: q.action });

    // Sort + page by hand: getRawAndEntities keeps the joined user name.
    const total = await qb.getCount();
    qb.orderBy('a.created_at', q.sort === 'createdAt' ? 'ASC' : 'DESC').addOrderBy('a.id', 'DESC')
      .offset((q.page - 1) * q.pageSize)
      .limit(q.pageSize);
    const { entities, raw } = await qb.getRawAndEntities();
    const items = entities.map((a, i) => ({
      id: a.id, branchId: a.branchId,
      user: a.userId ? { id: a.userId, name: (raw[i] as { user_name: string | null }).user_name ?? '' } : null,
      actorType: a.actorType, action: a.action, entityType: a.entityType, entityId: a.entityId,
      before: a.beforeData, after: a.afterData, reason: a.reason, ipAddress: a.ipAddress, createdAt: a.createdAt,
    }));
    return { items, total };
  }
}

@Controller('audit-logs')
export class AuditLogsController {
  constructor(private readonly audit: AuditLogsService) {}

  @Get()
  @RequirePermission('audit.view')
  async search(@BranchId() branchId: string, @Query({ schema: AuditQuery }) query: z.infer<typeof AuditQuery>) {
    const { items, total } = await this.audit.search(branchId, query);
    return new Paged(items, { page: query.page, pageSize: query.pageSize, totalItems: total });
  }
}

@Module({ controllers: [AuditLogsController], providers: [AuditLogsService] })
export class AuditModule {}
