import { Body, Controller, Get, HttpCode, Injectable, Module, Param, Patch, Post, Query } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { z } from 'zod';
import { Branch, RequirePermission } from '../../auth/decorators.js';
import { AuditService } from '../../common/audit.service.js';
import { badRequest, notFound, unprocessable } from '../../common/errors.js';
import { date, factor, idParam, percent, uuid } from '../../common/schemas.js';
import { TaxCategory, Unit, UnitConversion } from '../../database/entities/index.js';
import { uuidv7 } from '../../database/ids.js';

// ---------------------------------------------------------------- schemas
const UnitInput = z.object({
  code: z.string().trim().min(1).max(20),
  name: z.string().trim().min(1).max(50),
  symbol: z.string().trim().min(1).max(10),
  unitType: z.enum(['MASS', 'VOLUME', 'COUNT', 'LENGTH']),
});
const UnitConversionInput = z.object({ itemId: uuid.optional(), fromUnitId: uuid, toUnitId: uuid, factor });
const TaxCategoryInput = z.object({
  name: z.string().trim().min(1).max(100),
  hsnSacCode: z.string().trim().max(10).nullish(),
  ratePercent: percent,
  cessPercent: percent.optional(),
  effectiveFrom: date,
  effectiveTo: date.nullish(),
  isActive: z.boolean().optional(),
});
const TaxCategoryPatch = TaxCategoryInput.partial().refine((o) => Object.keys(o).length > 0, 'send at least one field');

export const toUnit = (u: Unit) => ({ id: u.id, code: u.code, name: u.name, symbol: u.symbol, unitType: u.unitType, isBase: u.isBase });
export const toTax = (t: TaxCategory) => ({
  id: t.id, name: t.name, hsnSacCode: t.hsnSacCode, ratePercent: t.ratePercent, cessPercent: t.cessPercent,
  effectiveFrom: t.effectiveFrom, effectiveTo: t.effectiveTo, isActive: t.isActive,
});
const toConversion = (c: UnitConversion) => ({ id: c.id, itemId: c.itemId, fromUnitId: c.fromUnitId, toUnitId: c.toUnitId, factor: c.factor });

// ---------------------------------------------------------------- service
@Injectable()
export class ReferenceService {
  constructor(
    private readonly ds: DataSource,
    private readonly audit: AuditService,
  ) {}

  units() {
    return this.ds.getRepository(Unit).find({ order: { unitType: 'ASC', code: 'ASC' } });
  }

  async createUnit(input: z.infer<typeof UnitInput>) {
    const unit = { id: uuidv7(), ...input, isBase: false };
    await this.ds.getRepository(Unit).insert(unit); // duplicate code → 409 DUPLICATE
    return unit as Unit;
  }

  conversions(itemId?: string) {
    return this.ds.getRepository(UnitConversion).find({ where: itemId ? { itemId } : {}, order: { fromUnitId: 'ASC' } });
  }

  async createConversion(input: z.infer<typeof UnitConversionInput>) {
    if (input.fromUnitId === input.toUnitId) throw badRequest('fromUnitId and toUnitId must differ');
    if (Number(input.factor) <= 0) throw badRequest('factor must be greater than 0', [{ field: 'factor', message: '> 0' }]);
    const units = await this.ds.getRepository(Unit).findBy([{ id: input.fromUnitId }, { id: input.toUnitId }]);
    const from = units.find((u) => u.id === input.fromUnitId);
    const to = units.find((u) => u.id === input.toUnitId);
    if (!from || !to) throw unprocessable('VALIDATION_ERROR', 'Unknown unit');
    // Converting mass↔volume needs a density, which only makes sense for one item.
    if (from.unitType !== to.unitType && !input.itemId) {
      throw unprocessable('UNIT_CONVERSION_NOT_FOUND', `${from.unitType} ↔ ${to.unitType} conversions need an itemId`);
    }
    const row = { id: uuidv7(), itemId: input.itemId ?? null, fromUnitId: from.id, toUnitId: to.id, factor: input.factor };
    await this.ds.getRepository(UnitConversion).insert(row);
    return row as UnitConversion;
  }

  taxes() {
    return this.ds.getRepository(TaxCategory).find({ order: { ratePercent: 'ASC', name: 'ASC' } });
  }

  async createTax(input: z.infer<typeof TaxCategoryInput>) {
    const row = {
      id: uuidv7(), name: input.name, hsnSacCode: input.hsnSacCode ?? null, ratePercent: input.ratePercent,
      cessPercent: input.cessPercent ?? '0.00', effectiveFrom: input.effectiveFrom, effectiveTo: input.effectiveTo ?? null,
      isActive: input.isActive ?? true,
    };
    await this.ds.getRepository(TaxCategory).insert(row);
    await this.audit.record({ action: 'tax_category.created', entityType: 'tax_category', entityId: row.id, after: row, branchId: null });
    return row as TaxCategory;
  }

  async updateTax(id: string, input: z.infer<typeof TaxCategoryPatch>) {
    const repo = this.ds.getRepository(TaxCategory);
    const before = await repo.findOneBy({ id });
    if (!before) throw notFound('Tax category');
    const result = await repo.update({ id }, input);
    if (!result.affected) throw notFound('Tax category');
    const after = (await repo.findOneBy({ id }))!;
    await this.audit.record({ action: 'tax_category.updated', entityType: 'tax_category', entityId: id, before: toTax(before), after: toTax(after), branchId: null });
    return after;
  }
}

// ---------------------------------------------------------------- controllers
@Controller()
@Branch('none')
export class ReferenceController {
  constructor(private readonly service: ReferenceService) {}

  @Get('units')
  async units() {
    return (await this.service.units()).map(toUnit);
  }

  @Post('units')
  @RequirePermission('settings.manage')
  async createUnit(@Body({ schema: UnitInput }) body: z.infer<typeof UnitInput>) {
    return toUnit(await this.service.createUnit(body));
  }

  @Get('unit-conversions')
  async conversions(@Query('itemId', { schema: uuid.optional() }) itemId?: string) {
    return (await this.service.conversions(itemId)).map(toConversion);
  }

  @Post('unit-conversions')
  @RequirePermission('settings.manage')
  async createConversion(@Body({ schema: UnitConversionInput }) body: z.infer<typeof UnitConversionInput>) {
    return toConversion(await this.service.createConversion(body));
  }

  @Get('tax-categories')
  async taxes() {
    return (await this.service.taxes()).map(toTax);
  }

  @Post('tax-categories')
  @RequirePermission('settings.manage')
  async createTax(@Body({ schema: TaxCategoryInput }) body: z.infer<typeof TaxCategoryInput>) {
    return toTax(await this.service.createTax(body));
  }

  @Patch('tax-categories/:id')
  @HttpCode(200)
  @RequirePermission('settings.manage')
  async updateTax(@Param('id', { schema: idParam }) id: string, @Body({ schema: TaxCategoryPatch }) body: z.infer<typeof TaxCategoryPatch>) {
    return toTax(await this.service.updateTax(id, body));
  }
}

@Module({ controllers: [ReferenceController], providers: [ReferenceService], exports: [ReferenceService] })
export class ReferenceModule {}
