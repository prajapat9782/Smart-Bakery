import { Body, Controller, Delete, Get, HttpCode, Injectable, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { DataSource, type EntityManager, In } from 'typeorm';
import { z } from 'zod';
import { Auth, type AuthUser, BranchId, RequirePermission } from '../../auth/decorators.js';
import { AuditService } from '../../common/audit.service.js';
import { conflict, notFound, unprocessable } from '../../common/errors.js';
import { like, paginate } from '../../common/query.js';
import { idParam, nonNegative, pageQuery, quantity, uuid } from '../../common/schemas.js';
import { Category, Item, ItemBranchSettings, StockBalance, Unit } from '../../database/entities/index.js';
import type { Json } from '../../database/entities/json.js';
import { uuidv7 } from '../../database/ids.js';
import { toUnit } from '../reference/reference.module.js';

export const ITEM_TYPES = ['RAW_MATERIAL', 'PACKAGING', 'CONSUMABLE', 'SEMI_FINISHED', 'FINISHED_GOOD'] as const;
const qty = nonNegative(quantity);

const StorageConditions = z.object({
  type: z.enum(['AMBIENT', 'CHILLED', 'FROZEN', 'DRY']).optional(),
  minC: z.number().optional(),
  maxC: z.number().optional(),
  notes: z.string().max(255).optional(),
});
const ItemFields = {
  itemType: z.enum(ITEM_TYPES),
  categoryId: uuid.nullable(),
  name: z.string().trim().min(2).max(150),
  sku: z.string().trim().min(1).max(50),
  barcode: z.string().trim().min(1).max(50).nullable(),
  baseUnitId: uuid,
  isBatchTracked: z.boolean(),
  isPerishable: z.boolean(),
  defaultShelfLife: z.object({ value: z.number().int().min(1), unit: z.enum(['HOURS', 'DAYS', 'MONTHS']) }).nullable(),
  expiryWarningDays: z.number().int().min(0).nullable(),
  expiryCriticalDays: z.number().int().min(0).nullable(),
  storageConditions: StorageConditions.nullable(),
  isActive: z.boolean(),
};
export const ItemInput = z.object(ItemFields).partial().required({ itemType: true, name: true, sku: true, baseUnitId: true });
const ItemPatch = z.object(ItemFields).partial().refine((o) => Object.keys(o).length > 0, 'send at least one field');
const ItemBranchSettingsInput = z.object({
  minStock: qty.optional(),
  maxStock: qty.nullish(),
  reorderPoint: qty.nullish(),
  safetyStock: qty.optional(),
  leadTimeDays: z.number().int().min(0).nullish(),
  preferredSupplierId: uuid.nullish(),
  isStocked: z.boolean().optional(),
});
const ItemListQuery = pageQuery.extend({
  itemType: z.enum(ITEM_TYPES).optional(),
  categoryId: uuid.optional(),
  include: z.enum(['stock', 'settings', 'stock,settings', 'settings,stock']).optional(),
});

type ItemInputT = z.infer<typeof ItemInput>;

const toSettings = (s: ItemBranchSettings | undefined | null) =>
  s
    ? { minStock: s.minStock, maxStock: s.maxStock, reorderPoint: s.reorderPoint, safetyStock: s.safetyStock, leadTimeDays: s.leadTimeDays, preferredSupplierId: s.preferredSupplierId, isStocked: s.isStocked }
    : null;

const stockStatus = (b: StockBalance, settings?: ItemBranchSettings | null) => {
  const available = Number(b.availableQty);
  if (available <= 0) return 'OUT_OF_STOCK';
  if (settings?.maxStock && available > Number(settings.maxStock)) return 'OVERSTOCK';
  const reorder = settings?.reorderPoint ?? settings?.minStock;
  return reorder && available <= Number(reorder) ? 'LOW' : 'OK';
};

@Injectable()
export class ItemsService {
  constructor(
    private readonly ds: DataSource,
    private readonly audit: AuditService,
  ) {}

  async list(branchId: string, query: z.infer<typeof ItemListQuery>) {
    const qb = this.ds.getRepository(Item).createQueryBuilder('i').where('i.deleted_at IS NULL');
    if (query.q) qb.andWhere('(i.name LIKE :q OR i.sku LIKE :q OR i.barcode LIKE :q)', { q: like(query.q) });
    if (query.itemType) qb.andWhere('i.item_type = :t', { t: query.itemType });
    if (query.categoryId) qb.andWhere('i.category_id = :c', { c: query.categoryId });
    if (query.isActive !== undefined) qb.andWhere('i.is_active = :a', { a: query.isActive ? 1 : 0 });
    const include = new Set((query.include ?? '').split(',').filter(Boolean));
    const page = await paginate(qb, query, { name: 'i.name', sku: 'i.sku', createdAt: 'i.id' }, 'name', (i) => i);
    const views = await this.views(page.items, branchId, include);
    return Object.assign(page, { items: views });
  }

  async get(branchId: string, id: string) {
    const item = await this.ds.getRepository(Item).findOneBy({ id });
    if (!item || item.deletedAt) throw notFound('Item');
    return (await this.views([item], branchId, new Set(['stock', 'settings'])))[0];
  }

  async create(branchId: string, input: ItemInputT, m: EntityManager = this.ds.manager) {
    await this.checkRefs(m, input);
    const row = this.row(input);
    await m.insert(Item, row); // duplicate sku/barcode → 409 DUPLICATE
    await this.audit.record({ action: 'item.created', entityType: 'item', entityId: row.id, after: { name: row.name, sku: row.sku, itemType: row.itemType } }, m);
    return row;
  }

  async update(branchId: string, id: string, input: z.infer<typeof ItemPatch>) {
    const before = await this.get(branchId, id);
    await this.checkRefs(this.ds.manager, input);
    if (input.baseUnitId && input.baseUnitId !== before.baseUnit.id) {
      const moved: unknown[] = await this.ds.query('SELECT 1 FROM inventory_transactions WHERE item_id = ? LIMIT 1', [id]);
      if (moved.length) throw conflict('CONFLICT', 'The base unit cannot change once the item has stock movements');
    }
    const { defaultShelfLife, storageConditions, ...rest } = input;
    await this.ds.getRepository(Item).update({ id }, {
      ...rest,
      ...(defaultShelfLife !== undefined ? { defaultShelfLifeValue: defaultShelfLife?.value ?? null, defaultShelfLifeUnit: defaultShelfLife?.unit ?? null } : {}),
      ...(storageConditions !== undefined ? { storageConditions: storageConditions as Record<string, Json> | null } : {}),
    });
    const after = await this.get(branchId, id);
    await this.audit.record({ action: 'item.updated', entityType: 'item', entityId: id, before: summary(before), after: summary(after) });
    return after;
  }

  async remove(id: string) {
    const item = await this.ds.getRepository(Item).findOneBy({ id });
    if (!item || item.deletedAt) throw notFound('Item');
    const onHand: { n: string }[] = await this.ds.query('SELECT COALESCE(SUM(on_hand_qty), 0) AS n FROM stock_balances WHERE item_id = ?', [id]);
    if (Number(onHand[0].n) > 0) throw conflict('CONFLICT', 'The item still has stock on hand');
    const inRecipe: unknown[] = await this.ds.query(
      `SELECT 1 FROM recipe_ingredients ri JOIN recipe_versions rv ON rv.id = ri.recipe_version_id
       WHERE ri.item_id = ? AND rv.status = 'ACTIVE' LIMIT 1`,
      [id],
    );
    if (inRecipe.length) throw conflict('CONFLICT', 'The item is used by an active recipe');
    await this.ds.getRepository(Item).update({ id }, { isActive: false, deletedAt: new Date() });
    await this.audit.record({ action: 'item.deactivated', entityType: 'item', entityId: id, before: { name: item.name, sku: item.sku } });
  }

  async setBranchSettings(branchId: string, itemId: string, input: z.infer<typeof ItemBranchSettingsInput>) {
    await this.get(branchId, itemId);
    const repo = this.ds.getRepository(ItemBranchSettings);
    const existing = await repo.findOneBy({ itemId, branchId });
    const values = {
      minStock: input.minStock ?? existing?.minStock ?? '0',
      maxStock: input.maxStock !== undefined ? input.maxStock : (existing?.maxStock ?? null),
      reorderPoint: input.reorderPoint !== undefined ? input.reorderPoint : (existing?.reorderPoint ?? null),
      safetyStock: input.safetyStock ?? existing?.safetyStock ?? '0',
      leadTimeDays: input.leadTimeDays !== undefined ? input.leadTimeDays : (existing?.leadTimeDays ?? null),
      preferredSupplierId: input.preferredSupplierId !== undefined ? input.preferredSupplierId : (existing?.preferredSupplierId ?? null),
      isStocked: input.isStocked ?? existing?.isStocked ?? true,
    };
    if (values.maxStock !== null && Number(values.maxStock) < Number(values.minStock)) {
      throw unprocessable('VALIDATION_ERROR', 'maxStock must be at least minStock', [{ field: 'maxStock', message: '< minStock' }]);
    }
    if (existing) await repo.update({ id: existing.id }, values);
    else await repo.insert({ id: uuidv7(), itemId, branchId, ...values });
    await this.audit.record({ action: 'item.branch_settings_changed', entityType: 'item', entityId: itemId, before: toSettings(existing), after: values });
    return toSettings((await repo.findOneBy({ itemId, branchId }))!);
  }

  async suppliers(itemId: string) {
    const rows: Record<string, string | number | null>[] = await this.ds.query(
      `SELECT s.id AS supplier_id, s.name AS supplier_name, si.*, u.code AS unit_code, u.name AS unit_name, u.symbol AS unit_symbol,
              u.unit_type AS unit_type, u.is_base AS unit_is_base, i.name AS item_name
       FROM supplier_items si JOIN suppliers s ON s.id = si.supplier_id JOIN units u ON u.id = si.purchase_unit_id
       JOIN items i ON i.id = si.item_id
       WHERE si.item_id = ? AND s.deleted_at IS NULL ORDER BY si.is_preferred DESC, s.name`,
      [itemId],
    );
    return rows.map((r) => ({
      supplier: { id: r.supplier_id, name: r.supplier_name },
      supplierItem: {
        id: r.id, item: { id: r.item_id, name: r.item_name }, supplierSku: r.supplier_sku,
        purchaseUnit: { id: r.purchase_unit_id, code: r.unit_code, name: r.unit_name, symbol: r.unit_symbol, unitType: r.unit_type, isBase: Boolean(r.unit_is_base) },
        packSize: r.pack_size, moq: r.moq, currentPrice: r.current_price, leadTimeDays: r.lead_time_days,
        isPreferred: Boolean(r.is_preferred), isActive: Boolean(r.is_active),
      },
    }));
  }

  /** Validates category scope and unit. */
  private async checkRefs(m: EntityManager, input: Partial<ItemInputT>) {
    if (input.categoryId) {
      const c = await m.findOneBy(Category, { id: input.categoryId });
      if (!c || c.scope !== 'ITEM' || c.deletedAt) throw unprocessable('VALIDATION_ERROR', 'categoryId must be an active ITEM category', [{ field: 'categoryId', message: 'invalid' }]);
    }
    if (input.baseUnitId && !(await m.existsBy(Unit, { id: input.baseUnitId }))) {
      throw unprocessable('VALIDATION_ERROR', 'Unknown unit', [{ field: 'baseUnitId', message: 'not found' }]);
    }
  }

  private row(input: ItemInputT): Item {
    return {
      id: uuidv7(), itemType: input.itemType, categoryId: input.categoryId ?? null, name: input.name, sku: input.sku,
      barcode: input.barcode ?? null, baseUnitId: input.baseUnitId, isBatchTracked: input.isBatchTracked ?? true,
      isPerishable: input.isPerishable ?? true, defaultShelfLifeValue: input.defaultShelfLife?.value ?? null,
      defaultShelfLifeUnit: input.defaultShelfLife?.unit ?? null, expiryWarningDays: input.expiryWarningDays ?? null,
      expiryCriticalDays: input.expiryCriticalDays ?? null, storageConditions: (input.storageConditions ?? null) as Record<string, Json> | null,
      isActive: input.isActive ?? true, deletedAt: null,
    };
  }

  private async views(items: Item[], branchId: string, include: Set<string>) {
    if (!items.length) return [];
    const ids = items.map((i) => i.id);
    const [units, cats, settings, balances] = await Promise.all([
      this.ds.getRepository(Unit).findBy({ id: In([...new Set(items.map((i) => i.baseUnitId))]) }),
      this.ds.getRepository(Category).findBy({ id: In([...new Set(items.map((i) => i.categoryId).filter((c): c is string => !!c))].concat(['-'])) }),
      include.size ? this.ds.getRepository(ItemBranchSettings).findBy({ branchId, itemId: In(ids) }) : Promise.resolve([]),
      include.has('stock') ? this.ds.getRepository(StockBalance).findBy({ branchId, itemId: In(ids) }) : Promise.resolve([]),
    ]);
    return items.map((i) => {
      const unit = units.find((u) => u.id === i.baseUnitId)!;
      const cat = cats.find((c) => c.id === i.categoryId);
      const s = settings.find((x) => x.itemId === i.id);
      const b = balances.find((x) => x.itemId === i.id);
      return {
        id: i.id, itemType: i.itemType, category: cat ? { id: cat.id, name: cat.name } : null, name: i.name, sku: i.sku, barcode: i.barcode,
        baseUnit: toUnit(unit), isBatchTracked: i.isBatchTracked, isPerishable: i.isPerishable,
        defaultShelfLife: i.defaultShelfLifeValue ? { value: i.defaultShelfLifeValue, unit: i.defaultShelfLifeUnit } : null,
        expiryWarningDays: i.expiryWarningDays, expiryCriticalDays: i.expiryCriticalDays, storageConditions: i.storageConditions,
        isActive: i.isActive,
        branchSettings: include.has('settings') ? toSettings(s) : null,
        stock: include.has('stock')
          ? {
              itemId: i.id, branchId, onHandQty: b?.onHandQty ?? '0.0000', availableQty: b?.availableQty ?? '0.0000',
              reservedQty: b?.reservedQty ?? '0.0000', quarantinedQty: b?.quarantinedQty ?? '0.0000', expiredQty: b?.expiredQty ?? '0.0000',
              avgUnitCost: b?.avgUnitCost ?? '0.000000', stockValue: b?.stockValue ?? '0.00', unitSymbol: unit.symbol,
              lastMovementAt: b?.lastMovementAt ?? null, stockStatus: b ? stockStatus(b, s) : 'OUT_OF_STOCK',
            }
          : null,
      };
    });
  }
}

const summary = (i: Awaited<ReturnType<ItemsService['get']>>) => ({ name: i.name, sku: i.sku, itemType: i.itemType, baseUnitId: i.baseUnit.id, isActive: i.isActive });

@Controller('items')
export class ItemsController {
  constructor(private readonly items: ItemsService) {}

  @Get()
  @RequirePermission('inventory.view')
  list(@BranchId() branchId: string, @Query({ schema: ItemListQuery }) query: z.infer<typeof ItemListQuery>) {
    return this.items.list(branchId, query);
  }

  @Post()
  @RequirePermission('inventory.manage_items')
  async create(@BranchId() branchId: string, @Body({ schema: ItemInput }) body: ItemInputT) {
    const row = await this.items.create(branchId, body);
    return this.items.get(branchId, row.id);
  }

  @Get(':id')
  @RequirePermission('inventory.view')
  get(@BranchId() branchId: string, @Param('id', { schema: idParam }) id: string) {
    return this.items.get(branchId, id);
  }

  @Patch(':id')
  @RequirePermission('inventory.manage_items')
  update(@BranchId() branchId: string, @Param('id', { schema: idParam }) id: string, @Body({ schema: ItemPatch }) body: z.infer<typeof ItemPatch>) {
    return this.items.update(branchId, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermission('inventory.manage_items')
  async remove(@Param('id', { schema: idParam }) id: string): Promise<void> {
    await this.items.remove(id);
  }

  @Put(':id/branch-settings')
  @RequirePermission('inventory.manage_items')
  settings(@BranchId() branchId: string, @Param('id', { schema: idParam }) id: string, @Body({ schema: ItemBranchSettingsInput }) body: z.infer<typeof ItemBranchSettingsInput>) {
    return this.items.setBranchSettings(branchId, id, body);
  }

  @Get(':id/suppliers')
  @RequirePermission('purchase.view')
  async suppliers(@Auth() _auth: AuthUser, @Param('id', { schema: idParam }) id: string) {
    return this.items.suppliers(id);
  }
}
