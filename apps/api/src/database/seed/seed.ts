import { hash } from '@node-rs/argon2';
import type { DataSource, EntityManager } from 'typeorm';
import type { AppConfig } from '../../config/config.js';
import {
  Branch,
  Category,
  DocumentSequence,
  NotificationRule,
  PaymentAccount,
  Permission,
  Role,
  RolePermission,
  Setting,
  TaxCategory,
  Unit,
  UnitConversion,
  User,
  UserRole,
} from '../entities/index.js';
import type { Json } from '../entities/json.js';
import { uuidv7 } from '../ids.js';
import { PERMISSION_SEED } from './permissions.generated.js';

export const DEFAULT_SETTINGS: Record<string, Json> = {
  'expiry.warningDays': 3,
  'expiry.criticalDays': 1,
  'pos.maxDiscountPercent': 10,
  'pos.cancelWindow': 'SAME_BUSINESS_DAY',
  'refund.approvalThreshold': '500.00',
  'wastage.approvalThreshold': '1000.00',
  'inventory.adjustmentApprovalThreshold': '1000.00',
  'purchase.ownerApprovalLimit': '25000.00',
  'purchase.overReceiptTolerancePercent': 2,
  'loyalty.earnPer100': 1,
  'loyalty.pointValue': '0.25',
  'invoice.footer': 'Thank you! Visit again.',
  'ai.dailySummaryTime': '23:00',
};

const UNITS = [
  { code: 'g', name: 'Gram', symbol: 'g', unitType: 'MASS', isBase: true },
  { code: 'kg', name: 'Kilogram', symbol: 'kg', unitType: 'MASS', isBase: false },
  { code: 'ml', name: 'Millilitre', symbol: 'ml', unitType: 'VOLUME', isBase: true },
  { code: 'l', name: 'Litre', symbol: 'L', unitType: 'VOLUME', isBase: false },
  { code: 'pcs', name: 'Piece', symbol: 'pcs', unitType: 'COUNT', isBase: true },
  { code: 'dozen', name: 'Dozen', symbol: 'dz', unitType: 'COUNT', isBase: false },
] as const;

const CONVERSIONS: [string, string, string][] = [
  ['kg', 'g', '1000'],
  ['g', 'kg', '0.001'],
  ['l', 'ml', '1000'],
  ['ml', 'l', '0.001'],
  ['dozen', 'pcs', '12'],
];

// Rates to be confirmed with the bakery's accountant (PROJECT_REQUIREMENTS §7.1).
const TAXES = [
  { name: 'GST 0% (exempt)', ratePercent: '0.00' },
  { name: 'GST 5%', ratePercent: '5.00' },
  { name: 'GST 18%', ratePercent: '18.00' },
];

const PRODUCT_CATEGORIES = ['Cakes', 'Pastries', 'Cookies', 'Bread', 'Patties', 'Pizza', 'Cold drinks', 'Coffee / Tea', 'Burgers / Sandwiches'];
const ITEM_CATEGORIES = ['Dairy', 'Flour & grains', 'Sugar & sweeteners', 'Fats & oils', 'Chocolate & cocoa', 'Fruits & nuts', 'Packaging', 'Beverage supplies', 'Other'];
const EXPENSE_CATEGORIES = ['Rent', 'Electricity', 'Salaries', 'Water', 'Internet', 'Delivery', 'Maintenance', 'Marketing', 'Packaging', 'Gas / fuel', 'Miscellaneous'];

const DOC_TYPES: [string, string][] = [
  ['INVOICE', 'INV'], ['REFUND', 'CN'], ['PURCHASE_ORDER', 'PO'], ['GRN', 'GRN'], ['PURCHASE_RETURN', 'PR'],
  ['PRODUCTION_ORDER', 'PRD'], ['PRODUCTION_BATCH', 'PB'], ['CUSTOM_ORDER', 'CO'], ['STOCK_ADJUSTMENT', 'ADJ'],
  ['STOCK_COUNT', 'CNT'], ['STOCK_TRANSFER', 'TRF'], ['REQUISITION', 'REQ'], ['SUPPLIER_PAYMENT', 'SP'], ['EXPENSE', 'EXP'],
];

const SEVERITY: Record<string, string> = {
  EXPIRED_STOCK: 'CRITICAL', CRITICAL_EXPIRY: 'CRITICAL', STOCKOUT_RISK: 'CRITICAL', CASH_VARIANCE: 'WARNING',
};

/** Indian financial year label for a date: Apr 2026 – Mar 2027 → "2026-27". */
export function fiscalYear(d = new Date()): string {
  const y = d.getUTCMonth() >= 3 ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
  return `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
}

const slug = (s: string) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

export interface SeedReport {
  created: Record<string, number>;
  ownerCreated: boolean;
  notes: string[];
}

/** Idempotent: inserts what is missing and never overwrites what the owner changed. */
export async function seed(ds: DataSource, config: AppConfig): Promise<SeedReport> {
  const report: SeedReport = { created: {}, ownerCreated: false, notes: [] };
  const count = (k: string) => (report.created[k] = (report.created[k] ?? 0) + 1);

  await ds.transaction(async (m: EntityManager) => {
    // --- permissions & roles
    const permByCode = new Map((await m.find(Permission)).map((p) => [p.code, p]));
    for (const p of PERMISSION_SEED.permissions) {
      if (!permByCode.has(p.code)) {
        const row = m.create(Permission, { id: uuidv7(), ...p });
        await m.insert(Permission, row);
        permByCode.set(p.code, row);
        count('permissions');
      }
    }
    const roleByCode = new Map((await m.find(Role)).map((r) => [r.code, r]));
    for (const r of PERMISSION_SEED.roles) {
      let role = roleByCode.get(r.code);
      const isNew = !role;
      if (!role) {
        role = m.create(Role, { id: uuidv7(), code: r.code, name: r.name, description: null, isSystem: true });
        await m.insert(Role, role);
        roleByCode.set(r.code, role);
        count('roles');
      }
      // Default grants go to new roles only, so the owner's later edits survive a re-seed.
      // OWNER always holds every permission.
      if (isNew || r.code === 'OWNER') {
        const have = new Set((await m.findBy(RolePermission, { roleId: role.id })).map((x) => x.permissionId));
        const codes = r.code === 'OWNER' ? [...permByCode.keys()] : PERMISSION_SEED.grants[r.code as keyof typeof PERMISSION_SEED.grants];
        for (const code of codes) {
          const pid = permByCode.get(code)!.id;
          if (!have.has(pid)) {
            await m.insert(RolePermission, { roleId: role.id, permissionId: pid });
            count('grants');
          }
        }
      }
    }

    // --- units & conversions
    const unitByCode = new Map((await m.find(Unit)).map((u) => [u.code, u]));
    for (const u of UNITS) {
      if (!unitByCode.has(u.code)) {
        const row = m.create(Unit, { id: uuidv7(), ...u });
        await m.insert(Unit, row);
        unitByCode.set(u.code, row);
        count('units');
      }
    }
    for (const [from, to, factor] of CONVERSIONS) {
      const fromUnitId = unitByCode.get(from)!.id;
      const toUnitId = unitByCode.get(to)!.id;
      if (!(await m.existsBy(UnitConversion, { fromUnitId, toUnitId }))) {
        await m.insert(UnitConversion, { id: uuidv7(), itemId: null, fromUnitId, toUnitId, factor });
        count('unitConversions');
      }
    }

    // --- taxes
    for (const t of TAXES) {
      if (!(await m.existsBy(TaxCategory, { name: t.name }))) {
        await m.insert(TaxCategory, {
          id: uuidv7(), name: t.name, hsnSacCode: null, ratePercent: t.ratePercent, cessPercent: '0.00',
          isActive: true, effectiveFrom: '2025-09-22', effectiveTo: null,
        });
        count('taxCategories');
      }
    }

    // --- categories
    const cats: [('PRODUCT' | 'ITEM' | 'EXPENSE'), string[]][] = [
      ['PRODUCT', PRODUCT_CATEGORIES], ['ITEM', ITEM_CATEGORIES], ['EXPENSE', EXPENSE_CATEGORIES],
    ];
    for (const [scope, names] of cats) {
      for (const [i, name] of names.entries()) {
        if (!(await m.existsBy(Category, { scope, slug: slug(name) }))) {
          await m.insert(Category, {
            id: uuidv7(), parentId: null, scope, name, slug: slug(name), sortOrder: i, imageAttachmentId: null,
            isActive: true, deletedAt: null,
          });
          count('categories');
        }
      }
    }

    // --- branch
    let branch = await m.findOneBy(Branch, { code: config.SEED_BRANCH_CODE });
    if (!branch) {
      branch = m.create(Branch, {
        id: uuidv7(), code: config.SEED_BRANCH_CODE, name: config.SEED_BRANCH_NAME, legalName: null, gstin: null,
        stateCode: null, address: null, phone: null, email: null, timezone: 'Asia/Kolkata', currency: 'INR',
        businessDayCutoff: '04:00:00', isActive: true, deletedAt: null,
      });
      await m.insert(Branch, branch);
      count('branches');
    }

    // --- document numbering for the current financial year
    const fy = fiscalYear();
    for (const [docType, short] of DOC_TYPES) {
      if (!(await m.existsBy(DocumentSequence, { branchId: branch.id, docType, fiscalYear: fy }))) {
        await m.insert(DocumentSequence, {
          id: uuidv7(), branchId: branch.id, docType, prefix: `${branch.code}/${short}/`, fiscalYear: fy, nextNumber: '1', padding: 5,
        });
        count('documentSequences');
      }
    }

    // --- payment accounts
    for (const [name, accountType] of [['Cash drawer', 'CASH'], ['UPI QR', 'UPI'], ['Bank account', 'BANK']] as const) {
      if (!(await m.existsBy(PaymentAccount, { branchId: branch.id, name }))) {
        await m.insert(PaymentAccount, {
          id: uuidv7(), branchId: branch.id, name, accountType, accountDetails: null, openingBalance: '0.00', isActive: true,
        });
        count('paymentAccounts');
      }
    }

    // --- global settings
    for (const [settingKey, value] of Object.entries(DEFAULT_SETTINGS)) {
      const exists = await m
        .createQueryBuilder(Setting, 's')
        .where('s.branch_id IS NULL AND s.setting_key = :settingKey', { settingKey })
        .getExists();
      if (!exists) {
        await m.insert(Setting, { id: uuidv7(), branchId: null, settingKey, value, updatedBy: null });
        count('settings');
      }
    }

    // --- notification rules (global defaults)
    for (const [eventType, roles] of Object.entries(PERMISSION_SEED.notificationRouting)) {
      const exists = await m
        .createQueryBuilder(NotificationRule, 'n')
        .where('n.branch_id IS NULL AND n.event_type = :eventType', { eventType })
        .getExists();
      if (!exists) {
        await m.insert(NotificationRule, {
          id: uuidv7(), branchId: null, eventType, isEnabled: true, thresholds: null, severity: SEVERITY[eventType] ?? 'WARNING',
          channels: ['IN_APP'], recipientRoleIds: roles.map((code) => roleByCode.get(code)!.id), cooldownMinutes: 240,
        });
        count('notificationRules');
      }
    }

    // --- first owner
    const ownerRole = roleByCode.get('OWNER')!;
    const hasOwner = await m.existsBy(UserRole, { roleId: ownerRole.id });
    if (!hasOwner) {
      if (!config.SEED_OWNER_PASSWORD) {
        report.notes.push('No owner user created: set SEED_OWNER_PASSWORD (min 10 chars) in .env and run the seed again.');
      } else {
        const userId = uuidv7();
        await m.insert(User, {
          id: userId, name: config.SEED_OWNER_NAME, email: config.SEED_OWNER_EMAIL.toLowerCase(), phone: null,
          passwordHash: await hash(config.SEED_OWNER_PASSWORD), posPinHash: null, isActive: true, mustChangePassword: true,
          failedLoginCount: 0, lockedUntil: null, lastLoginAt: null, defaultBranchId: branch.id, deletedAt: null,
        });
        await m.insert(UserRole, { id: uuidv7(), userId, roleId: ownerRole.id, branchId: null, createdBy: null });
        report.ownerCreated = true;
        report.notes.push(`Owner created: ${config.SEED_OWNER_EMAIL} (must change password at first login).`);
      }
    }
  });
  return report;
}
