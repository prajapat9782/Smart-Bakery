import { z } from 'zod';
import { badRequest } from './errors.js';

// Wire formats from docs/api/openapi.yaml (Money, Quantity, UnitCost, Percent).
export const money = z.string().regex(/^-?\d{1,12}(\.\d{1,2})?$/, 'amount like "1250.00"');
export const quantity = z.string().regex(/^-?\d{1,14}(\.\d{1,4})?$/, 'quantity like "2.5000"');
export const unitCost = z.string().regex(/^-?\d{1,10}(\.\d{1,6})?$/, 'unit cost like "0.452300"');
export const percent = z.string().regex(/^\d{1,3}(\.\d{1,2})?$/, 'percent like "18.00"');
export const factor = z.string().regex(/^\d{1,10}(\.\d{1,10})?$/, 'positive decimal');
export const uuid = z.string().uuid();
export const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date like 2026-12-02');
export const nonNegative = (s: z.ZodString) => s.refine((v) => !v.startsWith('-'), 'must not be negative');

const intFromQuery = (min: number, max: number, def: number) => z.coerce.number().int().min(min).max(max).default(def);
const boolFromQuery = z.enum(['true', 'false']).transform((v) => v === 'true');

export const pageQuery = z.object({
  page: intFromQuery(1, 1_000_000, 1),
  pageSize: intFromQuery(1, 200, 25),
  sort: z.string().max(100).optional(),
  q: z.string().trim().max(100).optional(),
  isActive: boolFromQuery.optional(),
});
export type PageQuery = z.infer<typeof pageQuery>;

export const idParam = uuid;

/**
 * Parses `sort=-createdAt,name` against an allow-list of API field → SQL column.
 * Unknown fields are a 400 rather than silently ignored.
 */
export function parseSort(sort: string | undefined, allowed: Record<string, string>, fallback: string): { column: string; dir: 'ASC' | 'DESC' }[] {
  const raw = (sort ?? fallback).split(',').map((s) => s.trim()).filter(Boolean);
  return raw.map((s) => {
    const dir = s.startsWith('-') ? 'DESC' : 'ASC';
    const field = s.replace(/^[-+]/, '');
    const column = allowed[field];
    if (!column) throw badRequest(`Cannot sort by "${field}"`, [{ field: 'sort', message: `allowed: ${Object.keys(allowed).join(', ')}` }]);
    return { column, dir };
  });
}

/** For PATCH bodies: at least one field must be present. */
export const nonEmpty = <T extends z.ZodRawShape>(shape: T) =>
  z.object(shape).partial().refine((o) => Object.keys(o).length > 0, 'send at least one field');
