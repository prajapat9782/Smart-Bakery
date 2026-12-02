import { Body, Controller, Get, HttpCode, Injectable, Module, Param, Patch, Post } from '@nestjs/common';
import { DataSource, In, IsNull } from 'typeorm';
import { z } from 'zod';
import { AuthService } from '../../auth/auth.service.js';
import { Auth, type AuthUser, Branch, BranchId, RequirePermission } from '../../auth/decorators.js';
import { AuditService } from '../../common/audit.service.js';
import { badRequest, notFound } from '../../common/errors.js';
import { idParam, money } from '../../common/schemas.js';
import { Branch as BranchEntity, PaymentAccount, Setting } from '../../database/entities/index.js';
import type { Json } from '../../database/entities/json.js';
import { uuidv7 } from '../../database/ids.js';
import { DEFAULT_SETTINGS } from '../../database/seed/seed.js';

// ---------------------------------------------------------------- schemas
const BranchPatch = z
  .object({
    code: z.string().trim().min(1).max(30),
    name: z.string().trim().min(1).max(150),
    legalName: z.string().trim().max(200).nullable(),
    gstin: z.string().regex(/^[0-9]{2}[A-Z0-9]{13}$/, '15-character GSTIN').nullable(),
    stateCode: z.string().regex(/^[0-9]{2}$/).nullable(),
    address: z.string().max(2000).nullable(),
    phone: z.string().max(20).nullable(),
    timezone: z.string().max(50),
    currency: z.string().regex(/^[A-Z]{3}$/),
    businessDayCutoff: z.string().regex(/^[0-2][0-9]:[0-5][0-9]$/),
    isActive: z.boolean(),
  })
  .partial()
  .refine((o) => Object.keys(o).length > 0, 'send at least one field');

const UpdateSettingsRequest = z.object({
  scope: z.enum(['GLOBAL', 'BRANCH']),
  values: z.record(z.string(), z.json()),
});

const AccountType = z.enum(['CASH', 'BANK', 'UPI', 'CARD_SETTLEMENT', 'WALLET']);
const PaymentAccountInput = z.object({
  name: z.string().trim().min(1).max(100),
  accountType: AccountType,
  accountDetails: z.record(z.string(), z.json()).nullish(),
  openingBalance: money.optional(),
  isActive: z.boolean().optional(),
});
const PaymentAccountPatch = PaymentAccountInput.partial().refine((o) => Object.keys(o).length > 0, 'send at least one field');

export const toBranch = (b: BranchEntity) => ({
  id: b.id, code: b.code, name: b.name, legalName: b.legalName, gstin: b.gstin, stateCode: b.stateCode, address: b.address,
  phone: b.phone, timezone: b.timezone, currency: b.currency, businessDayCutoff: b.businessDayCutoff.slice(0, 5), isActive: b.isActive,
});
const toAccount = (a: PaymentAccount) => ({
  id: a.id, name: a.name, accountType: a.accountType, isActive: a.isActive,
  // No money movements exist yet (phase 2+); the balance is the opening balance until then.
  currentBalance: a.openingBalance,
});

// ---------------------------------------------------------------- service
@Injectable()
export class OrgService {
  constructor(
    private readonly ds: DataSource,
    private readonly auth: AuthService,
    private readonly audit: AuditService,
  ) {}

  async branch(userId: string, id: string) {
    const accessible = await this.auth.accessibleBranches(userId);
    if (!accessible.some((b) => b.id === id)) throw notFound('Branch');
    return (await this.ds.getRepository(BranchEntity).findOneBy({ id }))!;
  }

  async branches(userId: string) {
    const ids = (await this.auth.accessibleBranches(userId)).map((b) => b.id);
    return ids.length ? this.ds.getRepository(BranchEntity).find({ where: { id: In(ids) }, order: { name: 'ASC' } }) : [];
  }

  async updateBranch(userId: string, id: string, input: z.infer<typeof BranchPatch>) {
    const before = await this.branch(userId, id);
    const changes = { ...input, ...(input.businessDayCutoff ? { businessDayCutoff: `${input.businessDayCutoff}:00` } : {}) };
    await this.ds.getRepository(BranchEntity).update({ id }, changes);
    const after = (await this.ds.getRepository(BranchEntity).findOneBy({ id }))!;
    await this.audit.record({ action: 'branch.updated', entityType: 'branch', entityId: id, before: toBranch(before), after: toBranch(after), branchId: id });
    return after;
  }

  /** Global defaults overlaid with the branch's own values. */
  async settings(branchId: string) {
    const rows = await this.ds.getRepository(Setting).find({ where: [{ branchId: IsNull() }, { branchId }] });
    const effective = new Map<string, { key: string; value: Json; scope: 'GLOBAL' | 'BRANCH' }>();
    for (const r of rows.filter((r) => r.branchId === null)) effective.set(r.settingKey, { key: r.settingKey, value: r.value, scope: 'GLOBAL' });
    for (const r of rows.filter((r) => r.branchId !== null)) effective.set(r.settingKey, { key: r.settingKey, value: r.value, scope: 'BRANCH' });
    return [...effective.values()].sort((a, b) => a.key.localeCompare(b.key));
  }

  async updateSettings(branchId: string, input: z.infer<typeof UpdateSettingsRequest>) {
    const unknown = Object.keys(input.values).filter((k) => !(k in DEFAULT_SETTINGS));
    if (unknown.length) {
      throw badRequest('Unknown setting keys', unknown.map((k) => ({ field: `values.${k}`, message: 'unknown setting' })));
    }
    const scopeBranch = input.scope === 'BRANCH' ? branchId : null;
    await this.ds.transaction(async (m) => {
      for (const [settingKey, value] of Object.entries(input.values)) {
        const existing = await m.findOneBy(Setting, { settingKey, branchId: scopeBranch ?? IsNull() });
        if (existing) await m.update(Setting, { id: existing.id }, { value: value as Json });
        else await m.insert(Setting, { id: uuidv7(), branchId: scopeBranch, settingKey, value: value as Json, updatedBy: null });
        await this.audit.record(
          { action: 'setting.changed', entityType: 'setting', entityId: existing?.id ?? null, before: existing ? { [settingKey]: existing.value } : null, after: { [settingKey]: value as Json }, branchId: scopeBranch },
          m,
        );
      }
    });
    return this.settings(branchId);
  }

  accounts(branchId: string) {
    return this.ds.getRepository(PaymentAccount).find({ where: { branchId }, order: { name: 'ASC' } });
  }

  async createAccount(branchId: string, input: z.infer<typeof PaymentAccountInput>) {
    const row = {
      id: uuidv7(), branchId, name: input.name, accountType: input.accountType, accountDetails: (input.accountDetails ?? null) as Record<string, Json> | null,
      openingBalance: input.openingBalance ?? '0.00', isActive: input.isActive ?? true,
    };
    await this.ds.getRepository(PaymentAccount).insert(row);
    await this.audit.record({ action: 'payment_account.created', entityType: 'payment_account', entityId: row.id, after: toAccount(row as PaymentAccount) });
    return row as PaymentAccount;
  }

  async updateAccount(branchId: string, id: string, input: z.infer<typeof PaymentAccountPatch>) {
    const repo = this.ds.getRepository(PaymentAccount);
    const before = await repo.findOneBy({ id, branchId });
    if (!before) throw notFound('Payment account');
    const { accountDetails, ...rest } = input;
    await repo.update({ id, branchId }, { ...rest, ...(accountDetails !== undefined ? { accountDetails: accountDetails as Record<string, Json> | null } : {}) });
    const after = (await repo.findOneBy({ id }))!;
    await this.audit.record({ action: 'payment_account.updated', entityType: 'payment_account', entityId: id, before: toAccount(before), after: toAccount(after) });
    return after;
  }
}

// ---------------------------------------------------------------- controllers
@Controller('branches')
@Branch('none')
export class BranchesController {
  constructor(private readonly org: OrgService) {}

  @Get()
  async list(@Auth() auth: AuthUser) {
    return (await this.org.branches(auth.id)).map(toBranch);
  }

  @Get(':id')
  async get(@Auth() auth: AuthUser, @Param('id', { schema: idParam }) id: string) {
    return toBranch(await this.org.branch(auth.id, id));
  }

  @Patch(':id')
  @RequirePermission('branches.manage')
  async update(@Auth() auth: AuthUser, @Param('id', { schema: idParam }) id: string, @Body({ schema: BranchPatch }) body: z.infer<typeof BranchPatch>) {
    return toBranch(await this.org.updateBranch(auth.id, id, body));
  }
}

@Controller()
export class SettingsController {
  constructor(private readonly org: OrgService) {}

  @Get('settings')
  @RequirePermission('settings.view')
  settings(@BranchId() branchId: string) {
    return this.org.settings(branchId);
  }

  @Patch('settings')
  @RequirePermission('settings.manage')
  updateSettings(@BranchId() branchId: string, @Body({ schema: UpdateSettingsRequest }) body: z.infer<typeof UpdateSettingsRequest>) {
    return this.org.updateSettings(branchId, body);
  }

  @Get('payment-accounts')
  @RequirePermission('finance.view')
  async accounts(@BranchId() branchId: string) {
    return (await this.org.accounts(branchId)).map(toAccount);
  }

  @Post('payment-accounts')
  @RequirePermission('finance.manage')
  async createAccount(@BranchId() branchId: string, @Body({ schema: PaymentAccountInput }) body: z.infer<typeof PaymentAccountInput>) {
    return toAccount(await this.org.createAccount(branchId, body));
  }

  @Patch('payment-accounts/:id')
  @HttpCode(200)
  @RequirePermission('finance.manage')
  async updateAccount(
    @BranchId() branchId: string,
    @Param('id', { schema: idParam }) id: string,
    @Body({ schema: PaymentAccountPatch }) body: z.infer<typeof PaymentAccountPatch>,
  ) {
    return toAccount(await this.org.updateAccount(branchId, id, body));
  }
}

@Module({ controllers: [BranchesController, SettingsController], providers: [OrgService] })
export class OrgModule {}
