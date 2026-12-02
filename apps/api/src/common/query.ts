import type { ObjectLiteral, SelectQueryBuilder } from 'typeorm';
import { Paged } from './http.js';
import type { PageQuery } from './schemas.js';
import { parseSort } from './schemas.js';

/** Applies sort + page to a query builder and wraps the result for the envelope. */
export async function paginate<E extends ObjectLiteral, T>(
  qb: SelectQueryBuilder<E>,
  query: PageQuery,
  sortable: Record<string, string>,
  defaultSort: string,
  map: (row: E) => T | Promise<T>,
): Promise<Paged<T>> {
  for (const [i, { column, dir }] of parseSort(query.sort, sortable, defaultSort).entries()) {
    if (i === 0) qb.orderBy(column, dir);
    else qb.addOrderBy(column, dir);
  }
  const [rows, total] = await qb
    .skip((query.page - 1) * query.pageSize)
    .take(query.pageSize)
    .getManyAndCount();
  return new Paged(await Promise.all(rows.map(map)), { page: query.page, pageSize: query.pageSize, totalItems: total });
}

/** Escapes % and _ for LIKE. */
export const like = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/**
 * Start of a business date in UTC. Branches run on Asia/Kolkata (UTC+05:30, no DST),
 * so 2026-12-02 starts at 2026-12-01T18:30:00Z.
 */
export function istDayStartUtc(date: string): Date {
  return new Date(Date.parse(`${date}T00:00:00+05:30`));
}
