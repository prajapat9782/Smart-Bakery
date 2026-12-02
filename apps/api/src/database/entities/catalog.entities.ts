import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';
import type { Json } from './json.js';

// DECIMAL columns are strings end to end (see data-source.ts).

@Entity('units')
export class Unit {
  @PrimaryColumn('char', { length: 36 }) id: string;
  @Column('varchar', { length: 20 }) code: string;
  @Column('varchar', { length: 50 }) name: string;
  @Column('varchar', { length: 10 }) symbol: string;
  @Column('varchar', { length: 10 }) unitType: 'MASS' | 'VOLUME' | 'COUNT' | 'LENGTH';
  @Column('boolean') isBase: boolean;
}

@Entity('unit_conversions')
export class UnitConversion {
  @PrimaryColumn('char', { length: 36 }) id: string;
  @Column('char', { length: 36, nullable: true }) itemId: string | null;
  @Column('char', { length: 36 }) fromUnitId: string;
  @Column('char', { length: 36 }) toUnitId: string;
  @Column('decimal', { precision: 20, scale: 10 }) factor: string;
}

@Entity('tax_categories')
export class TaxCategory {
  @PrimaryColumn('char', { length: 36 }) id: string;
  @Column('varchar', { length: 100 }) name: string;
  @Column('varchar', { length: 10, nullable: true }) hsnSacCode: string | null;
  @Column('decimal', { precision: 5, scale: 2 }) ratePercent: string;
  @Column('decimal', { precision: 5, scale: 2 }) cessPercent: string;
  @Column('boolean') isActive: boolean;
  @Column('date') effectiveFrom: string;
  @Column('date', { nullable: true }) effectiveTo: string | null;
}

@Entity('categories')
export class Category {
  @PrimaryColumn('char', { length: 36 }) id: string;
  @Column('char', { length: 36, nullable: true }) parentId: string | null;
  @Column('varchar', { length: 10 }) scope: 'PRODUCT' | 'ITEM' | 'EXPENSE';
  @Column('varchar', { length: 100 }) name: string;
  @Column('varchar', { length: 120 }) slug: string;
  @Column('int') sortOrder: number;
  @Column('char', { length: 36, nullable: true }) imageAttachmentId: string | null;
  @Column('boolean') isActive: boolean;
  @Column('datetime', { precision: 3, nullable: true }) deletedAt: Date | null;
}

export type ItemType = 'RAW_MATERIAL' | 'PACKAGING' | 'CONSUMABLE' | 'SEMI_FINISHED' | 'FINISHED_GOOD';

@Entity('items')
export class Item {
  @PrimaryColumn('char', { length: 36 }) id: string;
  @Column('varchar', { length: 20 }) itemType: ItemType;
  @Column('char', { length: 36, nullable: true }) categoryId: string | null;
  @Column('varchar', { length: 150 }) name: string;
  @Column('varchar', { length: 50 }) sku: string;
  @Column('varchar', { length: 50, nullable: true }) barcode: string | null;
  @Column('char', { length: 36 }) baseUnitId: string;
  @Column('boolean') isBatchTracked: boolean;
  @Column('boolean') isPerishable: boolean;
  @Column('int', { nullable: true }) defaultShelfLifeValue: number | null;
  @Column('varchar', { length: 10, nullable: true }) defaultShelfLifeUnit: 'HOURS' | 'DAYS' | 'MONTHS' | null;
  @Column('int', { nullable: true }) expiryWarningDays: number | null;
  @Column('int', { nullable: true }) expiryCriticalDays: number | null;
  @Column('json', { nullable: true }) storageConditions: Record<string, Json> | null;
  @Column('boolean') isActive: boolean;
  @Column('datetime', { precision: 3, nullable: true }) deletedAt: Date | null;
}

@Entity('item_branch_settings')
export class ItemBranchSettings {
  @PrimaryColumn('char', { length: 36 }) id: string;
  @Column('char', { length: 36 }) itemId: string;
  @Column('char', { length: 36 }) branchId: string;
  @Column('decimal', { precision: 18, scale: 4 }) minStock: string;
  @Column('decimal', { precision: 18, scale: 4, nullable: true }) maxStock: string | null;
  @Column('decimal', { precision: 18, scale: 4, nullable: true }) reorderPoint: string | null;
  @Column('decimal', { precision: 18, scale: 4 }) safetyStock: string;
  @Column('int', { nullable: true }) leadTimeDays: number | null;
  @Column('char', { length: 36, nullable: true }) preferredSupplierId: string | null;
  @Column('boolean') isStocked: boolean;
}

@Entity('stock_balances')
export class StockBalance {
  @PrimaryColumn('char', { length: 36 }) id: string;
  @Column('char', { length: 36 }) branchId: string;
  @Column('char', { length: 36 }) itemId: string;
  @Column('decimal', { precision: 18, scale: 4 }) onHandQty: string;
  @Column('decimal', { precision: 18, scale: 4 }) availableQty: string;
  @Column('decimal', { precision: 18, scale: 4 }) reservedQty: string;
  @Column('decimal', { precision: 18, scale: 4 }) quarantinedQty: string;
  @Column('decimal', { precision: 18, scale: 4 }) expiredQty: string;
  @Column('decimal', { precision: 16, scale: 6 }) avgUnitCost: string;
  @Column('decimal', { precision: 14, scale: 2 }) stockValue: string;
  @Column('datetime', { precision: 3, nullable: true }) lastMovementAt: Date | null;
}

@Entity('products')
export class Product {
  @PrimaryColumn('char', { length: 36 }) id: string;
  @Column('char', { length: 36 }) categoryId: string;
  @Column('varchar', { length: 150 }) name: string;
  @Column('text', { nullable: true }) description: string | null;
  @Column('char', { length: 36, nullable: true }) imageAttachmentId: string | null;
  @Column('varchar', { length: 20 }) productType: 'PURCHASED' | 'MANUFACTURED' | 'PREPARED_ON_DEMAND' | 'SERVICE';
  @Column('varchar', { length: 20 }) inventoryPolicy: 'BATCH_TRACKED' | 'NON_BATCH' | 'NO_INVENTORY';
  @Column('char', { length: 36 }) taxCategoryId: string;
  @Column('boolean') priceIncludesTax: boolean;
  @Column('boolean') isSellable: boolean;
  @Column('boolean') allowCustomOrder: boolean;
  @Column('boolean') isActive: boolean;
  @CreateDateColumn({ type: 'datetime', precision: 3 }) createdAt: Date;
  @Column('datetime', { precision: 3, nullable: true }) deletedAt: Date | null;
}

@Entity('product_variants')
export class ProductVariant {
  @PrimaryColumn('char', { length: 36 }) id: string;
  @Column('char', { length: 36 }) productId: string;
  @Column('char', { length: 36, nullable: true }) itemId: string | null;
  @Column('varchar', { length: 100 }) name: string;
  @Column('varchar', { length: 50 }) sku: string;
  @Column('varchar', { length: 50, nullable: true }) barcode: string | null;
  @Column('decimal', { precision: 14, scale: 2 }) sellingPrice: string;
  @Column('decimal', { precision: 14, scale: 2, nullable: true }) mrp: string | null;
  @Column('decimal', { precision: 18, scale: 4 }) baseQuantity: string;
  @Column('char', { length: 36 }) baseUnitId: string;
  @Column('boolean') isWeightBased: boolean;
  @Column('decimal', { precision: 18, scale: 4 }) minDisplayStock: string;
  @Column('int') sortOrder: number;
  @Column('boolean') isActive: boolean;
  @Column('int') version: number;
  @Column('datetime', { precision: 3, nullable: true }) deletedAt: Date | null;
}

@Entity('variant_price_history')
export class VariantPriceHistory {
  @PrimaryColumn('char', { length: 36 }) id: string;
  @Column('char', { length: 36 }) productVariantId: string;
  @Column('char', { length: 36, nullable: true }) branchId: string | null;
  @Column('decimal', { precision: 14, scale: 2, nullable: true }) oldPrice: string | null;
  @Column('decimal', { precision: 14, scale: 2 }) newPrice: string;
  @Column('varchar', { length: 255, nullable: true }) reason: string | null;
  @Column('char', { length: 36, nullable: true }) aiRecommendationId: string | null;
  @Column('char', { length: 36 }) changedBy: string;
  @Column('datetime', { precision: 3 }) effectiveFrom: Date;
}

@Entity('payment_accounts')
export class PaymentAccount {
  @PrimaryColumn('char', { length: 36 }) id: string;
  @Column('char', { length: 36 }) branchId: string;
  @Column('varchar', { length: 100 }) name: string;
  @Column('varchar', { length: 20 }) accountType: 'CASH' | 'BANK' | 'UPI' | 'CARD_SETTLEMENT' | 'WALLET';
  @Column('json', { nullable: true }) accountDetails: Record<string, Json> | null;
  @Column('decimal', { precision: 14, scale: 2 }) openingBalance: string;
  @Column('boolean') isActive: boolean;
}
