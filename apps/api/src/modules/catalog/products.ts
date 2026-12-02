import { Body, Controller, Delete, Get, HttpCode, Injectable, Param, Patch, Post, Query } from '@nestjs/common';
import { DataSource, type EntityManager, In, IsNull } from 'typeorm';
import { z } from 'zod';
import { Auth, type AuthUser, Branch, BranchId, RequirePermission } from '../../auth/decorators.js';
import { AuditService } from '../../common/audit.service.js';
import { conflict, notFound, unprocessable } from '../../common/errors.js';
import { like, paginate } from '../../common/query.js';
import { idParam, money, nonNegative, pageQuery, quantity, uuid } from '../../common/schemas.js';
import {
  Category,
  Product,
  ProductVariant,
  StockBalance,
  TaxCategory,
  Unit,
  VariantPriceHistory,
} from '../../database/entities/index.js';
import { uuidv7 } from '../../database/ids.js';
import { toTax, toUnit } from '../reference/reference.module.js';
import { ItemsService } from './items.js';

// ---------------------------------------------------------------- schemas
const price = nonNegative(money);
const PRODUCT_TYPES = ['PURCHASED', 'MANUFACTURED', 'PREPARED_ON_DEMAND', 'SERVICE'] as const;
const POLICIES = ['BATCH_TRACKED', 'NON_BATCH', 'NO_INVENTORY'] as const;

const CategoryInput = z.object({
  parentId: uuid.nullish(),
  scope: z.enum(['PRODUCT', 'ITEM', 'EXPENSE']),
  name: z.string().trim().min(1).max(100),
  sortOrder: z.number().int().optional(),
  imageAttachmentId: uuid.nullish(),
  isActive: z.boolean().optional(),
});
const CategoryPatch = CategoryInput.omit({ scope: true }).partial().refine((o) => Object.keys(o).length > 0, 'send at least one field');
const CategoryQuery = z.object({ scope: z.enum(['PRODUCT', 'ITEM', 'EXPENSE']).optional(), isActive: z.enum(['true', 'false']).transform((v) => v === 'true').optional() });

const VariantFields = {
  itemId: uuid.nullable(),
  name: z.string().trim().min(1).max(100),
  sku: z.string().trim().min(1).max(50),
  barcode: z.string().trim().min(1).max(50).nullable(),
  sellingPrice: price,
  mrp: price.nullable(),
  baseQuantity: nonNegative(quantity),
  baseUnitId: uuid,
  isWeightBased: z.boolean(),
  minDisplayStock: nonNegative(quantity),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
};
const VariantInput = z.object(VariantFields).partial().required({ name: true, sku: true, sellingPrice: true, baseUnitId: true });
const VariantPatch = z
  .object(VariantFields)
  .omit({ sellingPrice: true })
  .partial()
  .extend({ version: z.number().int().min(1) });

const ProductFields = {
  categoryId: uuid,
  name: z.string().trim().min(2).max(150),
  description: z.string().max(5000).nullable(),
  imageAttachmentId: uuid.nullable(),
  productType: z.enum(PRODUCT_TYPES),
  inventoryPolicy: z.enum(POLICIES),
  taxCategoryId: uuid,
  priceIncludesTax: z.boolean(),
  isSellable: z.boolean(),
  allowCustomOrder: z.boolean(),
  isActive: z.boolean(),
};
const ProductInput = z
  .object(ProductFields)
  .partial()
  .required({ categoryId: true, name: true, productType: true, inventoryPolicy: true, taxCategoryId: true })
  .extend({ variants: z.array(VariantInput).optional() });
const ProductPatch = z.object(ProductFields).partial().refine((o) => Object.keys(o).length > 0, 'send at least one field');
const ProductQuery = pageQuery.extend({
  categoryId: uuid.optional(),
  productType: z.enum(PRODUCT_TYPES).optional(),
  isSellable: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
});
const PriceChangeRequest = z.object({
  newPrice: price,
  reason: z.string().trim().min(3).max(255),
  effectiveFrom: z.iso.datetime({ offset: true }).optional(),
  branchId: uuid.optional(),
  aiRecommendationId: uuid.optional(),
  version: z.number().int().min(1),
});

type VariantInputT = z.infer<typeof VariantInput>;

const slug = (s: string) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'category';

const toCategory = (c: Category) => ({
  id: c.id, parentId: c.parentId, scope: c.scope, name: c.name, slug: c.slug, sortOrder: c.sortOrder, isActive: c.isActive, imageUrl: null,
});

// ---------------------------------------------------------------- service
@Injectable()
export class CatalogService {
  constructor(
    private readonly ds: DataSource,
    private readonly items: ItemsService,
    private readonly audit: AuditService,
  ) {}

  // ---------- categories
  async categories(query: z.infer<typeof CategoryQuery>) {
    const rows = await this.ds.getRepository(Category).find({
      where: { deletedAt: IsNull(), ...(query.scope ? { scope: query.scope } : {}), ...(query.isActive !== undefined ? { isActive: query.isActive } : {}) },
      order: { scope: 'ASC', sortOrder: 'ASC', name: 'ASC' },
    });
    return rows.map(toCategory);
  }

  async createCategory(input: z.infer<typeof CategoryInput>) {
    if (input.parentId) await this.assertParent(input.parentId, input.scope);
    const row: Category = {
      id: uuidv7(), parentId: input.parentId ?? null, scope: input.scope, name: input.name, slug: slug(input.name),
      sortOrder: input.sortOrder ?? 0, imageAttachmentId: input.imageAttachmentId ?? null, isActive: input.isActive ?? true, deletedAt: null,
    };
    await this.ds.getRepository(Category).insert(row); // same name in scope → 409 DUPLICATE
    return toCategory(row);
  }

  async updateCategory(id: string, input: z.infer<typeof CategoryPatch>) {
    const repo = this.ds.getRepository(Category);
    const before = await repo.findOneBy({ id, deletedAt: IsNull() });
    if (!before) throw notFound('Category');
    if (input.parentId) {
      if (input.parentId === id) throw unprocessable('VALIDATION_ERROR', 'A category cannot be its own parent');
      await this.assertParent(input.parentId, before.scope);
    }
    await repo.update({ id }, { ...input, ...(input.name ? { slug: slug(input.name) } : {}) });
    return toCategory((await repo.findOneBy({ id }))!);
  }

  async deleteCategory(id: string) {
    const repo = this.ds.getRepository(Category);
    const cat = await repo.findOneBy({ id, deletedAt: IsNull() });
    if (!cat) throw notFound('Category');
    const [inUse] = (await this.ds.query(
      `SELECT (SELECT COUNT(*) FROM products WHERE category_id = ? AND deleted_at IS NULL)
            + (SELECT COUNT(*) FROM items WHERE category_id = ? AND deleted_at IS NULL)
            + (SELECT COUNT(*) FROM categories WHERE parent_id = ? AND deleted_at IS NULL) AS n`,
      [id, id, id],
    )) as { n: string }[];
    if (Number(inUse.n) > 0) throw conflict('CONFLICT', 'Move or deactivate the products, items and sub-categories in this category first');
    // Soft delete frees the slug for a future category with the same name.
    await repo.update({ id }, { isActive: false, deletedAt: new Date(), slug: `${cat.slug}~${id.slice(0, 8)}`.slice(0, 120) });
  }

  private async assertParent(parentId: string, scope: string) {
    const parent = await this.ds.getRepository(Category).findOneBy({ id: parentId, deletedAt: IsNull() });
    if (!parent || parent.scope !== scope) throw unprocessable('VALIDATION_ERROR', 'Parent must be an active category of the same scope', [{ field: 'parentId', message: 'invalid' }]);
  }

  // ---------- products
  async products(branchId: string, query: z.infer<typeof ProductQuery>) {
    const qb = this.ds.getRepository(Product).createQueryBuilder('p').where('p.deleted_at IS NULL');
    if (query.q) qb.andWhere('(p.name LIKE :q OR EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = p.id AND (v.sku LIKE :q OR v.barcode LIKE :q)))', { q: like(query.q) });
    if (query.categoryId) qb.andWhere('p.category_id = :c', { c: query.categoryId });
    if (query.productType) qb.andWhere('p.product_type = :t', { t: query.productType });
    if (query.isActive !== undefined) qb.andWhere('p.is_active = :a', { a: query.isActive ? 1 : 0 });
    if (query.isSellable !== undefined) qb.andWhere('p.is_sellable = :s', { s: query.isSellable ? 1 : 0 });
    const page = await paginate(qb, query, { name: 'p.name', createdAt: 'p.created_at' }, 'name', (p) => p);
    return Object.assign(page, { items: await this.views(page.items, branchId) });
  }

  async product(branchId: string, id: string) {
    const p = await this.ds.getRepository(Product).findOneBy({ id, deletedAt: IsNull() });
    if (!p) throw notFound('Product');
    return (await this.views([p], branchId))[0];
  }

  async createProduct(branchId: string, input: z.infer<typeof ProductInput>) {
    const id = uuidv7();
    await this.ds.transaction(async (m) => {
      await this.checkProductRefs(m, input);
      const row: Product = {
        id, categoryId: input.categoryId, name: input.name, description: input.description ?? null, imageAttachmentId: input.imageAttachmentId ?? null,
        productType: input.productType, inventoryPolicy: input.inventoryPolicy, taxCategoryId: input.taxCategoryId,
        priceIncludesTax: input.priceIncludesTax ?? true, isSellable: input.isSellable ?? true, allowCustomOrder: input.allowCustomOrder ?? false,
        isActive: input.isActive ?? true, createdAt: new Date(), deletedAt: null,
      };
      const { createdAt: _createdAt, ...insertable } = row;
      await m.insert(Product, insertable);
      for (const v of input.variants ?? []) await this.insertVariant(m, branchId, row, v);
      await this.audit.record({ action: 'product.created', entityType: 'product', entityId: id, after: { name: row.name, variants: (input.variants ?? []).map((v) => ({ sku: v.sku, sellingPrice: v.sellingPrice })) } }, m);
    });
    return this.product(branchId, id);
  }

  async updateProduct(branchId: string, id: string, input: z.infer<typeof ProductPatch>) {
    const before = await this.product(branchId, id);
    await this.checkProductRefs(this.ds.manager, input);
    await this.ds.getRepository(Product).update({ id }, input);
    const after = await this.product(branchId, id);
    await this.audit.record({ action: 'product.updated', entityType: 'product', entityId: id, before: productSummary(before), after: productSummary(after) });
    return after;
  }

  async deleteProduct(id: string) {
    const result = await this.ds.getRepository(Product).update({ id, deletedAt: IsNull() }, { isActive: false, deletedAt: new Date() });
    if (!result.affected) throw notFound('Product');
    await this.audit.record({ action: 'product.deactivated', entityType: 'product', entityId: id });
  }

  // ---------- variants
  async variants(branchId: string, productId: string) {
    return (await this.product(branchId, productId)).variants;
  }

  async createVariant(branchId: string, productId: string, input: VariantInputT) {
    let id = '';
    await this.ds.transaction(async (m) => {
      const product = await m.findOneBy(Product, { id: productId, deletedAt: IsNull() });
      if (!product) throw notFound('Product');
      id = await this.insertVariant(m, branchId, product, input);
      await this.audit.record({ action: 'variant.created', entityType: 'product_variant', entityId: id, after: { sku: input.sku, sellingPrice: input.sellingPrice } }, m);
    });
    return this.variant(branchId, id);
  }

  async updateVariant(branchId: string, id: string, input: z.infer<typeof VariantPatch>) {
    const { version, ...changes } = input;
    const before = await this.variant(branchId, id);
    if (changes.itemId) await this.assertItem(this.ds.manager, changes.itemId);
    if (changes.baseUnitId && !(await this.ds.getRepository(Unit).existsBy({ id: changes.baseUnitId }))) {
      throw unprocessable('VALIDATION_ERROR', 'Unknown unit', [{ field: 'baseUnitId', message: 'not found' }]);
    }
    // Optimistic lock: only update the row the client saw.
    const result = await this.ds.getRepository(ProductVariant).update({ id, version, deletedAt: IsNull() }, { ...changes, version: version + 1 });
    if (!result.affected) throw conflict('VERSION_CONFLICT', 'Someone else changed this variant. Reload and try again.');
    const after = await this.variant(branchId, id);
    await this.audit.record({ action: 'variant.updated', entityType: 'product_variant', entityId: id, before: variantSummary(before), after: variantSummary(after) });
    return after;
  }

  async changePrice(auth: AuthUser, id: string, input: z.infer<typeof PriceChangeRequest>) {
    if (input.branchId) {
      throw unprocessable('VALIDATION_ERROR', 'Branch-specific prices arrive with multi-branch support (phase 7)', [{ field: 'branchId', message: 'not supported yet' }]);
    }
    await this.ds.transaction(async (m) => {
      const v = await m.findOneBy(ProductVariant, { id, deletedAt: IsNull() });
      if (!v) throw notFound('Variant');
      const result = await m.update(ProductVariant, { id, version: input.version }, { sellingPrice: input.newPrice, version: input.version + 1 });
      if (!result.affected) throw conflict('VERSION_CONFLICT', 'Someone else changed this variant. Reload and try again.');
      await m.insert(VariantPriceHistory, {
        id: uuidv7(), productVariantId: id, branchId: null, oldPrice: v.sellingPrice, newPrice: input.newPrice, reason: input.reason,
        aiRecommendationId: input.aiRecommendationId ?? null, changedBy: auth.id,
        effectiveFrom: input.effectiveFrom ? new Date(input.effectiveFrom) : new Date(),
      });
      await this.audit.record({ action: 'product.price_changed', entityType: 'product_variant', entityId: id, before: { sellingPrice: v.sellingPrice }, after: { sellingPrice: input.newPrice }, reason: input.reason }, m);
    });
    return this.variant(auth.branchId!, id);
  }

  async priceHistory(id: string) {
    const rows = await this.ds
      .getRepository(VariantPriceHistory)
      .createQueryBuilder('h')
      .leftJoin('users', 'u', 'u.id = h.changed_by')
      .addSelect('u.name', 'changed_by_name')
      .where('h.product_variant_id = :id', { id })
      .orderBy('h.effective_from', 'DESC')
      .getRawAndEntities();
    return rows.entities.map((h, i) => ({
      id: h.id, oldPrice: h.oldPrice, newPrice: h.newPrice, reason: h.reason,
      changedBy: { id: h.changedBy, name: (rows.raw[i] as { changed_by_name: string | null }).changed_by_name ?? '' },
      effectiveFrom: h.effectiveFrom, aiRecommendationId: h.aiRecommendationId,
    }));
  }

  /** POS lookup by barcode or SKU (PosCatalogEntry). */
  async lookup(branchId: string, code: string) {
    const v = await this.ds.getRepository(ProductVariant).findOne({
      where: [{ barcode: code, isActive: true, deletedAt: IsNull() }, { sku: code, isActive: true, deletedAt: IsNull() }],
    });
    const p = v && (await this.ds.getRepository(Product).findOneBy({ id: v.productId, isActive: true, isSellable: true, deletedAt: IsNull() }));
    if (!v || !p) throw notFound('Product');
    const [tax, unit, balance] = await Promise.all([
      this.ds.getRepository(TaxCategory).findOneByOrFail({ id: p.taxCategoryId }),
      this.ds.getRepository(Unit).findOneByOrFail({ id: v.baseUnitId }),
      v.itemId ? this.ds.getRepository(StockBalance).findOneBy({ branchId, itemId: v.itemId }) : Promise.resolve(null),
    ]);
    const stockControlled = p.inventoryPolicy !== 'NO_INVENTORY' && !!v.itemId;
    return {
      variantId: v.id, productId: p.id, productName: p.name, variantName: v.name, categoryId: p.categoryId, sku: v.sku, barcode: v.barcode,
      price: v.sellingPrice, priceIncludesTax: p.priceIncludesTax, taxRate: tax.ratePercent, isWeightBased: v.isWeightBased,
      unitSymbol: unit.symbol, stockControlled, availableQty: stockControlled ? (balance?.availableQty ?? '0.0000') : null, imageUrl: null,
    };
  }

  // ---------- helpers
  private async variant(branchId: string, id: string) {
    const v = await this.ds.getRepository(ProductVariant).findOneBy({ id, deletedAt: IsNull() });
    if (!v) throw notFound('Variant');
    const unit = await this.ds.getRepository(Unit).findOneByOrFail({ id: v.baseUnitId });
    const balance = v.itemId ? await this.ds.getRepository(StockBalance).findOneBy({ branchId, itemId: v.itemId }) : null;
    return toVariant(v, unit, balance);
  }

  /** Inserts a variant; for stock-tracked products without itemId, creates its FINISHED_GOOD item. */
  private async insertVariant(m: EntityManager, branchId: string, product: Product, input: VariantInputT): Promise<string> {
    if (!(await m.existsBy(Unit, { id: input.baseUnitId }))) {
      throw unprocessable('VALIDATION_ERROR', 'Unknown unit', [{ field: 'baseUnitId', message: 'not found' }]);
    }
    let itemId = input.itemId ?? null;
    if (itemId) await this.assertItem(m, itemId);
    const needsStockItem = product.inventoryPolicy !== 'NO_INVENTORY' && (product.productType === 'PURCHASED' || product.productType === 'MANUFACTURED');
    if (!itemId && needsStockItem) {
      const item = await this.items.create(branchId, {
        itemType: 'FINISHED_GOOD', name: `${product.name} ${input.name}`.slice(0, 150), sku: input.sku, barcode: null, categoryId: null,
        baseUnitId: input.baseUnitId, isBatchTracked: product.inventoryPolicy === 'BATCH_TRACKED', isPerishable: true,
      }, m);
      itemId = item.id;
    }
    const id = uuidv7();
    await m.insert(ProductVariant, {
      id, productId: product.id, itemId, name: input.name, sku: input.sku, barcode: input.barcode ?? null, sellingPrice: input.sellingPrice,
      mrp: input.mrp ?? null, baseQuantity: input.baseQuantity ?? '1', baseUnitId: input.baseUnitId, isWeightBased: input.isWeightBased ?? false,
      minDisplayStock: input.minDisplayStock ?? '0', sortOrder: input.sortOrder ?? 0, isActive: input.isActive ?? true, version: 1, deletedAt: null,
    }); // duplicate SKU/barcode → 409 DUPLICATE (and rolls back the auto-created item)
    return id;
  }

  private async assertItem(m: EntityManager, itemId: string) {
    const row: { item_type: string }[] = await m.query('SELECT item_type FROM items WHERE id = ? AND deleted_at IS NULL', [itemId]);
    if (!row.length) throw unprocessable('VALIDATION_ERROR', 'Unknown stock item', [{ field: 'itemId', message: 'not found' }]);
    if (!['FINISHED_GOOD', 'SEMI_FINISHED'].includes(row[0].item_type)) {
      throw unprocessable('VALIDATION_ERROR', 'A product variant can only sell finished or semi-finished items', [{ field: 'itemId', message: row[0].item_type }]);
    }
  }

  private async checkProductRefs(m: EntityManager, input: { categoryId?: string; taxCategoryId?: string }) {
    if (input.categoryId) {
      const c = await m.findOneBy(Category, { id: input.categoryId, deletedAt: IsNull() });
      if (!c || c.scope !== 'PRODUCT') throw unprocessable('VALIDATION_ERROR', 'categoryId must be an active PRODUCT category', [{ field: 'categoryId', message: 'invalid' }]);
    }
    if (input.taxCategoryId && !(await m.existsBy(TaxCategory, { id: input.taxCategoryId, isActive: true }))) {
      throw unprocessable('VALIDATION_ERROR', 'Unknown or inactive tax category', [{ field: 'taxCategoryId', message: 'invalid' }]);
    }
  }

  private async views(products: Product[], branchId: string) {
    if (!products.length) return [];
    const ids = products.map((p) => p.id);
    const [cats, taxes, variants] = await Promise.all([
      this.ds.getRepository(Category).findBy({ id: In([...new Set(products.map((p) => p.categoryId))]) }),
      this.ds.getRepository(TaxCategory).findBy({ id: In([...new Set(products.map((p) => p.taxCategoryId))]) }),
      this.ds.getRepository(ProductVariant).find({ where: { productId: In(ids), deletedAt: IsNull() }, order: { sortOrder: 'ASC', name: 'ASC' } }),
    ]);
    const unitIds = [...new Set(variants.map((v) => v.baseUnitId))];
    const itemIds = variants.map((v) => v.itemId).filter((i): i is string => !!i);
    const [units, balances] = await Promise.all([
      unitIds.length ? this.ds.getRepository(Unit).findBy({ id: In(unitIds) }) : Promise.resolve([]),
      itemIds.length ? this.ds.getRepository(StockBalance).findBy({ branchId, itemId: In(itemIds) }) : Promise.resolve([]),
    ]);
    const recipes: { product_variant_id: string; id: string }[] = await this.ds.query(
      `SELECT r.product_variant_id, r.id FROM recipes r WHERE r.deleted_at IS NULL AND r.product_variant_id IN (${variants.map(() => '?').join(',') || 'NULL'})`,
      variants.map((v) => v.id),
    );
    return products.map((p) => {
      const cat = cats.find((c) => c.id === p.categoryId)!;
      const vs = variants.filter((v) => v.productId === p.id);
      return {
        id: p.id, category: { id: cat.id, name: cat.name }, name: p.name, description: p.description, imageUrl: null,
        productType: p.productType, inventoryPolicy: p.inventoryPolicy, taxCategory: toTax(taxes.find((t) => t.id === p.taxCategoryId)!),
        priceIncludesTax: p.priceIncludesTax, isSellable: p.isSellable, allowCustomOrder: p.allowCustomOrder, isActive: p.isActive,
        variants: vs.map((v) => toVariant(v, units.find((u) => u.id === v.baseUnitId)!, balances.find((b) => b.itemId === v.itemId) ?? null)),
        recipeId: recipes.find((r) => vs.some((v) => v.id === r.product_variant_id))?.id ?? null,
      };
    });
  }
}

const toVariant = (v: ProductVariant, unit: Unit, balance: StockBalance | null) => ({
  id: v.id, productId: v.productId, itemId: v.itemId, name: v.name, sku: v.sku, barcode: v.barcode, sellingPrice: v.sellingPrice,
  mrp: v.mrp, baseQuantity: v.baseQuantity, baseUnit: toUnit(unit), isWeightBased: v.isWeightBased, minDisplayStock: v.minDisplayStock,
  sortOrder: v.sortOrder, isActive: v.isActive, version: v.version, availableQty: v.itemId ? (balance?.availableQty ?? '0.0000') : null,
});
const variantSummary = (v: ReturnType<typeof toVariant>) => ({ name: v.name, sku: v.sku, barcode: v.barcode, mrp: v.mrp, isActive: v.isActive, version: v.version });
const productSummary = (p: Awaited<ReturnType<CatalogService['product']>>) => ({
  name: p.name, categoryId: p.category.id, taxCategoryId: p.taxCategory.id, productType: p.productType, inventoryPolicy: p.inventoryPolicy, isSellable: p.isSellable, isActive: p.isActive,
});

// ---------------------------------------------------------------- controllers
@Controller('categories')
@Branch('none')
export class CategoriesController {
  constructor(private readonly catalog: CatalogService) {}

  @Get()
  list(@Query({ schema: CategoryQuery }) query: z.infer<typeof CategoryQuery>) {
    return this.catalog.categories(query);
  }

  @Post()
  @RequirePermission('catalog.manage')
  create(@Body({ schema: CategoryInput }) body: z.infer<typeof CategoryInput>) {
    return this.catalog.createCategory(body);
  }

  @Patch(':id')
  @RequirePermission('catalog.manage')
  update(@Param('id', { schema: idParam }) id: string, @Body({ schema: CategoryPatch }) body: z.infer<typeof CategoryPatch>) {
    return this.catalog.updateCategory(id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermission('catalog.manage')
  async remove(@Param('id', { schema: idParam }) id: string): Promise<void> {
    await this.catalog.deleteCategory(id);
  }
}

@Controller('products')
export class ProductsController {
  constructor(private readonly catalog: CatalogService) {}

  @Get()
  @RequirePermission('catalog.view')
  list(@BranchId() branchId: string, @Query({ schema: ProductQuery }) query: z.infer<typeof ProductQuery>) {
    return this.catalog.products(branchId, query);
  }

  @Post()
  @RequirePermission('catalog.manage')
  create(@BranchId() branchId: string, @Body({ schema: ProductInput }) body: z.infer<typeof ProductInput>) {
    return this.catalog.createProduct(branchId, body);
  }

  @Get(':id')
  @RequirePermission('catalog.view')
  get(@BranchId() branchId: string, @Param('id', { schema: idParam }) id: string) {
    return this.catalog.product(branchId, id);
  }

  @Patch(':id')
  @RequirePermission('catalog.manage')
  update(@BranchId() branchId: string, @Param('id', { schema: idParam }) id: string, @Body({ schema: ProductPatch }) body: z.infer<typeof ProductPatch>) {
    return this.catalog.updateProduct(branchId, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermission('catalog.manage')
  async remove(@Param('id', { schema: idParam }) id: string): Promise<void> {
    await this.catalog.deleteProduct(id);
  }

  @Get(':id/variants')
  @RequirePermission('catalog.view')
  variants(@BranchId() branchId: string, @Param('id', { schema: idParam }) id: string) {
    return this.catalog.variants(branchId, id);
  }

  @Post(':id/variants')
  @RequirePermission('catalog.manage')
  createVariant(@BranchId() branchId: string, @Param('id', { schema: idParam }) id: string, @Body({ schema: VariantInput }) body: VariantInputT) {
    return this.catalog.createVariant(branchId, id, body);
  }
}

@Controller('variants')
export class VariantsController {
  constructor(private readonly catalog: CatalogService) {}

  // Declared before ':id' routes so "lookup" is not taken for an id.
  @Get('lookup')
  @RequirePermission('pos.access')
  lookup(@BranchId() branchId: string, @Query('code', { schema: z.string().trim().min(1).max(50) }) code: string) {
    return this.catalog.lookup(branchId, code);
  }

  @Patch(':id')
  @RequirePermission('catalog.manage')
  update(@BranchId() branchId: string, @Param('id', { schema: idParam }) id: string, @Body({ schema: VariantPatch }) body: z.infer<typeof VariantPatch>) {
    return this.catalog.updateVariant(branchId, id, body);
  }

  @Post(':id/price')
  @HttpCode(200)
  @RequirePermission('catalog.price_change')
  changePrice(@Auth() auth: AuthUser, @Param('id', { schema: idParam }) id: string, @Body({ schema: PriceChangeRequest }) body: z.infer<typeof PriceChangeRequest>) {
    return this.catalog.changePrice(auth, id, body);
  }

  @Get(':id/price-history')
  @RequirePermission('catalog.view')
  history(@Param('id', { schema: idParam }) id: string) {
    return this.catalog.priceHistory(id);
  }
}
