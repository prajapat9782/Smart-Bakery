import {
  AuditLog,
  AuthSession,
  Branch,
  DocumentSequence,
  NotificationRule,
  Permission,
  Role,
  RolePermission,
  Setting,
  User,
  UserRole,
} from './access.entities.js';
import {
  Category,
  Item,
  ItemBranchSettings,
  PaymentAccount,
  Product,
  ProductVariant,
  StockBalance,
  TaxCategory,
  Unit,
  UnitConversion,
  VariantPriceHistory,
} from './catalog.entities.js';

export * from './access.entities.js';
export * from './catalog.entities.js';

/** Entities mapped so far (phase 1). The remaining tables exist in the schema and get entities in their phase. */
export const ENTITIES = [
  Branch,
  User,
  Role,
  Permission,
  RolePermission,
  UserRole,
  AuthSession,
  Setting,
  DocumentSequence,
  AuditLog,
  NotificationRule,
  Unit,
  UnitConversion,
  TaxCategory,
  Category,
  Item,
  ItemBranchSettings,
  StockBalance,
  Product,
  ProductVariant,
  VariantPriceHistory,
  PaymentAccount,
];
