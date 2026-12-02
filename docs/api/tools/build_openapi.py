#!/usr/bin/env python3
"""Builds docs/api/openapi.yaml for Smart Bakery AI.

Usage: python3 docs/api/tools/build_openapi.py > docs/api/openapi.yaml

Why a builder: ~200 operations share one response envelope, one error model,
RBAC permission tags (x-permission), branch header and idempotency rules.
Generating them keeps every operation consistent. Edit this file, re-run,
then lint:  npx @redocly/cli lint docs/api/openapi.yaml
"""
import re
import sys
from collections import OrderedDict

import yaml

# ----------------------------------------------------------------------------
# helpers
# ----------------------------------------------------------------------------

def ref(name):
    return {"$ref": f"#/components/schemas/{name}"}


def arr(item, **kw):
    return {"type": "array", "items": item, **kw}


def obj(props, req=None, desc=None, **kw):
    o = {"type": "object", "properties": props}
    if req:
        o["required"] = req
    if desc:
        o["description"] = desc
    o.update(kw)
    return o


def enum(*vals, desc=None):
    e = {"type": "string", "enum": list(vals)}
    if desc:
        e["description"] = desc
    return e


def nullable(schema):
    if "$ref" in schema:
        return {"oneOf": [schema, {"type": "null"}]}
    s = dict(schema)
    t = s.get("type")
    s["type"] = [t, "null"] if isinstance(t, str) else t
    if "enum" in s:
        s["enum"] = s["enum"] + [None]
    return s


S = lambda **kw: {"type": "string", **kw}
I = lambda **kw: {"type": "integer", **kw}
B = {"type": "boolean"}
UUID = {"type": "string", "format": "uuid"}
DATE = {"type": "string", "format": "date"}
DT = {"type": "string", "format": "date-time"}
MONEY = ref("Money")
QTY = ref("Quantity")
COST = ref("UnitCost")
PCT = ref("Percent")
JSONOBJ = {"type": "object", "additionalProperties": True}

SCHEMAS = OrderedDict()
PATHS = OrderedDict()


def schema(name, s):
    SCHEMAS[name] = s
    return ref(name)


# ----------------------------------------------------------------------------
# primitives & envelope
# ----------------------------------------------------------------------------
schema("Money", S(pattern=r"^-?\d{1,12}(\.\d{1,2})?$", examples=["1250.00"],
                  description="Decimal amount in branch currency (INR) serialised as a string to avoid float rounding. Max 2 decimals."))
schema("Quantity", S(pattern=r"^-?\d{1,14}(\.\d{1,4})?$", examples=["2.5000"],
                     description="Decimal quantity as string, up to 4 decimals. Stock quantities are in the item base unit unless a unitId is given."))
schema("UnitCost", S(pattern=r"^-?\d{1,10}(\.\d{1,6})?$", examples=["0.452300"], description="Unit cost as string, up to 6 decimals."))
schema("Percent", S(pattern=r"^-?\d{1,3}(\.\d{1,2})?$", examples=["18.00"]))

schema("PageMeta", obj({
    "page": I(minimum=1), "pageSize": I(minimum=1, maximum=200), "totalItems": I(minimum=0), "totalPages": I(minimum=0),
}, ["page", "pageSize", "totalItems", "totalPages"]))

schema("SuccessEnvelope", obj({
    "success": {"type": "boolean", "const": True},
    "message": S(examples=["Sale created successfully"]),
    "data": {},
}, ["success", "data"], desc="Standard success envelope (PRD §9.1). `data` is replaced per operation."))

ERROR_CODES = [
    "VALIDATION_ERROR", "UNAUTHENTICATED", "INVALID_CREDENTIALS", "ACCOUNT_LOCKED", "TOKEN_EXPIRED", "FORBIDDEN",
    "BRANCH_ACCESS_DENIED", "NOT_FOUND", "CONFLICT", "VERSION_CONFLICT", "DUPLICATE", "INVALID_STATE_TRANSITION",
    "IDEMPOTENCY_KEY_REQUIRED", "IDEMPOTENCY_KEY_REUSED", "IDEMPOTENCY_IN_PROGRESS",
    "INSUFFICIENT_STOCK", "BATCH_EXPIRED", "BATCH_QUARANTINED", "PRODUCT_NOT_SELLABLE", "UNIT_CONVERSION_NOT_FOUND",
    "PAYMENT_MISMATCH", "CREDIT_NOT_ALLOWED", "CREDIT_LIMIT_EXCEEDED", "DISCOUNT_LIMIT_EXCEEDED",
    "CASH_SESSION_REQUIRED", "CASH_SESSION_ALREADY_OPEN", "REFUND_EXCEEDS_SALE", "CANCELLATION_WINDOW_CLOSED",
    "DUPLICATE_SUPPLIER_INVOICE", "RECEIPT_EXCEEDS_ORDER", "RECIPE_VERSION_LOCKED", "RECIPE_NOT_ACTIVE",
    "APPROVAL_REQUIRED", "SELF_APPROVAL_NOT_ALLOWED", "PERIOD_LOCKED", "FILE_REJECTED",
    "INSUFFICIENT_DATA", "AI_PROVIDER_UNAVAILABLE", "AI_ACTION_NOT_ALLOWED", "RECOMMENDATION_EXPIRED",
    "RATE_LIMITED", "INTERNAL_ERROR",
]
schema("ErrorCode", enum(*ERROR_CODES, desc="Stable machine-readable error codes. Frontend maps these to messages."))
schema("ErrorDetail", obj({"field": S(examples=["items[0].quantity"]), "code": S(), "message": S(),
                           "context": JSONOBJ}, ["message"]))
schema("ErrorResponse", obj({
    "success": {"type": "boolean", "const": False},
    "message": S(examples=["Insufficient inventory"]),
    "errorCode": ref("ErrorCode"),
    "details": arr(ref("ErrorDetail")),
    "requestId": S(description="Correlates with server logs / audit_logs.request_id"),
}, ["success", "message", "errorCode", "details"]))


def envelope(data_schema, paged=False):
    props = {"data": data_schema}
    if paged:
        props["meta"] = ref("PageMeta")
    return {"allOf": [ref("SuccessEnvelope"), obj(props, ["data", "meta"] if paged else ["data"])]}


# ----------------------------------------------------------------------------
# shared small schemas
# ----------------------------------------------------------------------------
schema("IdRef", obj({"id": UUID, "name": S()}, ["id"], desc="Lightweight reference to another entity"))
schema("UserRef", obj({"id": UUID, "name": S()}, ["id", "name"]))
schema("DateRange", obj({"from": DATE, "to": DATE}, ["from", "to"]))
schema("ReasonRequest", obj({"reason": S(minLength=3, maxLength=255)}, ["reason"]))
schema("ApprovalRequest", obj({"note": S(maxLength=500)}))
schema("RejectRequest", obj({"reason": S(minLength=3, maxLength=500)}, ["reason"]))
schema("StorageConditions", obj({"type": enum("AMBIENT", "CHILLED", "FROZEN", "DRY"), "minC": {"type": "number"},
                                 "maxC": {"type": "number"}, "notes": S()}))
schema("ChartPoint", obj({"label": S(), "date": DATE, "value": MONEY, "series": S()}, ["value"]))
schema("ChartSeries", obj({"granularity": enum("HOUR", "DAY", "WEEK", "MONTH"), "points": arr(ref("ChartPoint")),
                           "period": ref("DateRange")}, ["points"]))
schema("SourceReference", obj({
    "metric": S(examples=["wastage_cost"]), "period": ref("DateRange"),
    "report": S(description="Frontend route of the supporting report", examples=["/reports/wastage?from=2026-11-01&to=2026-11-30"]),
    "toolName": S(examples=["get_wastage_report"]),
}, ["metric"]))

# ----------------------------------------------------------------------------
# domain schemas
# ----------------------------------------------------------------------------
# --- access
ROLE_CODES = ["OWNER", "MANAGER", "CASHIER", "BAKER", "INVENTORY", "PURCHASE_MANAGER", "ACCOUNTANT"]
schema("LoginRequest", obj({"login": S(description="Email or phone", examples=["owner@bakery.example"]),
                            "password": S(format="password", minLength=8), "branchId": UUID},
                           ["login", "password"]))
schema("PinLoginRequest", obj({"userId": UUID, "pin": S(pattern="^[0-9]{4,6}$"), "registerCode": S()}, ["userId", "pin"]))
schema("ChangePasswordRequest", obj({"currentPassword": S(format="password"),
                                     "newPassword": S(format="password", minLength=10)}, ["currentPassword", "newPassword"]))
schema("BranchRoleAssignment", obj({"branchId": nullable(UUID), "roleId": UUID, "roleCode": S()}, ["roleId"],
                                   desc="branchId null = all branches"))
schema("CurrentUser", obj({
    "id": UUID, "name": S(), "email": nullable(S(format="email")), "phone": nullable(S()),
    "activeBranchId": UUID, "branches": arr(ref("IdRef")),
    "roles": arr(ref("BranchRoleAssignment")),
    "permissions": arr(S(), description="Effective permission codes for activeBranchId, e.g. sales.create"),
    "mustChangePassword": B,
}, ["id", "name", "activeBranchId", "roles", "permissions"]))
schema("User", obj({"id": UUID, "name": S(), "email": nullable(S(format="email")), "phone": nullable(S()),
                    "isActive": B, "lastLoginAt": nullable(DT), "defaultBranchId": nullable(UUID),
                    "roles": arr(ref("BranchRoleAssignment")), "createdAt": DT},
                   ["id", "name", "isActive", "roles"]))
schema("CreateUserRequest", obj({"name": S(minLength=2, maxLength=150), "email": S(format="email"), "phone": S(),
                                 "password": S(format="password", minLength=10), "pin": S(pattern="^[0-9]{4,6}$"),
                                 "defaultBranchId": UUID, "roles": arr(ref("BranchRoleAssignment"), minItems=1)},
                                ["name", "password", "roles"]))
schema("UpdateUserRequest", obj({"name": S(), "email": S(format="email"), "phone": S(), "isActive": B,
                                 "defaultBranchId": UUID, "pin": S(pattern="^[0-9]{4,6}$")}))
schema("SetUserRolesRequest", obj({"roles": arr(ref("BranchRoleAssignment"))}, ["roles"]))
schema("Permission", obj({"id": UUID, "code": S(examples=["sales.refund"]), "module": S(), "action": S(),
                          "description": S()}, ["id", "code", "module", "action"]))
schema("Role", obj({"id": UUID, "code": S(), "name": S(), "description": nullable(S()), "isSystem": B,
                    "permissions": arr(S())}, ["id", "code", "name", "isSystem"]))
schema("CreateRoleRequest", obj({"code": S(pattern="^[A-Z_]{3,50}$"), "name": S(), "description": S(),
                                 "permissions": arr(S())}, ["code", "name", "permissions"]))
schema("UpdateRoleRequest", obj({"name": S(), "description": S()}))
schema("SetRolePermissionsRequest", obj({"permissions": arr(S())}, ["permissions"]))
schema("Branch", obj({"id": UUID, "code": S(), "name": S(), "legalName": nullable(S()), "gstin": nullable(S()),
                      "stateCode": nullable(S()), "address": nullable(S()), "phone": nullable(S()),
                      "timezone": S(examples=["Asia/Kolkata"]), "currency": S(examples=["INR"]),
                      "businessDayCutoff": S(examples=["04:00"]), "isActive": B},
                     ["id", "code", "name", "timezone", "currency", "isActive"]))
schema("BranchInput", obj({"code": S(), "name": S(), "legalName": S(), "gstin": S(pattern="^[0-9]{2}[A-Z0-9]{13}$"),
                           "stateCode": S(), "address": S(), "phone": S(), "timezone": S(), "currency": S(),
                           "businessDayCutoff": S(pattern="^[0-2][0-9]:[0-5][0-9]$"), "isActive": B}))
schema("SettingEntry", obj({"key": S(examples=["expiry.warningDays"]), "value": {}, "scope": enum("GLOBAL", "BRANCH")},
                           ["key", "value", "scope"]))
schema("UpdateSettingsRequest", obj({"scope": enum("GLOBAL", "BRANCH"),
                                     "values": {"type": "object", "additionalProperties": True}}, ["scope", "values"]))
schema("Attachment", obj({"id": UUID, "fileName": S(), "mimeType": S(), "sizeBytes": I(),
                          "scanStatus": enum("PENDING", "CLEAN", "INFECTED", "SKIPPED"),
                          "downloadUrl": S(format="uri", description="Short-lived signed URL"), "createdAt": DT},
                         ["id", "fileName", "mimeType", "sizeBytes", "scanStatus"]))
schema("AuditLog", obj({"id": UUID, "branchId": nullable(UUID), "user": nullable(ref("UserRef")),
                        "actorType": enum("USER", "SYSTEM", "AI"), "action": S(), "entityType": S(), "entityId": nullable(UUID),
                        "before": nullable(JSONOBJ), "after": nullable(JSONOBJ), "reason": nullable(S()),
                        "ipAddress": nullable(S()), "createdAt": DT},
                       ["id", "actorType", "action", "entityType", "createdAt"]))

# --- catalog
schema("Unit", obj({"id": UUID, "code": S(examples=["kg"]), "name": S(), "symbol": S(),
                    "unitType": enum("MASS", "VOLUME", "COUNT", "LENGTH"), "isBase": B},
                   ["id", "code", "name", "symbol", "unitType", "isBase"]))
schema("UnitInput", obj({"code": S(), "name": S(), "symbol": S(), "unitType": enum("MASS", "VOLUME", "COUNT", "LENGTH")},
                        ["code", "name", "symbol", "unitType"]))
schema("UnitConversion", obj({"id": UUID, "itemId": nullable(UUID), "fromUnitId": UUID, "toUnitId": UUID,
                              "factor": S(pattern=r"^\d+(\.\d{1,10})?$")}, ["id", "fromUnitId", "toUnitId", "factor"]))
schema("UnitConversionInput", obj({"itemId": UUID, "fromUnitId": UUID, "toUnitId": UUID,
                                   "factor": S(pattern=r"^\d+(\.\d{1,10})?$")}, ["fromUnitId", "toUnitId", "factor"]))
schema("TaxCategory", obj({"id": UUID, "name": S(), "hsnSacCode": nullable(S()), "ratePercent": PCT, "cessPercent": PCT,
                           "effectiveFrom": DATE, "effectiveTo": nullable(DATE), "isActive": B},
                          ["id", "name", "ratePercent", "effectiveFrom", "isActive"]))
schema("TaxCategoryInput", obj({"name": S(), "hsnSacCode": S(), "ratePercent": PCT, "cessPercent": PCT,
                                "effectiveFrom": DATE, "effectiveTo": DATE, "isActive": B},
                               ["name", "ratePercent", "effectiveFrom"]))
schema("Category", obj({"id": UUID, "parentId": nullable(UUID), "scope": enum("PRODUCT", "ITEM", "EXPENSE"),
                        "name": S(), "slug": S(), "sortOrder": I(), "isActive": B, "imageUrl": nullable(S(format="uri"))},
                       ["id", "scope", "name", "slug", "isActive"]))
schema("CategoryInput", obj({"parentId": UUID, "scope": enum("PRODUCT", "ITEM", "EXPENSE"), "name": S(),
                             "sortOrder": I(), "imageAttachmentId": UUID, "isActive": B}, ["scope", "name"]))
ITEM_TYPES = ["RAW_MATERIAL", "PACKAGING", "CONSUMABLE", "SEMI_FINISHED", "FINISHED_GOOD"]
schema("Item", obj({
    "id": UUID, "itemType": enum(*ITEM_TYPES), "category": nullable(ref("IdRef")), "name": S(), "sku": S(),
    "barcode": nullable(S()), "baseUnit": ref("Unit"), "isBatchTracked": B, "isPerishable": B,
    "defaultShelfLife": nullable(obj({"value": I(), "unit": enum("HOURS", "DAYS", "MONTHS")})),
    "expiryWarningDays": nullable(I()), "expiryCriticalDays": nullable(I()),
    "storageConditions": nullable(ref("StorageConditions")), "isActive": B,
    "branchSettings": nullable(ref("ItemBranchSettings")), "stock": nullable(ref("StockBalance")),
}, ["id", "itemType", "name", "sku", "baseUnit", "isBatchTracked", "isActive"]))
schema("ItemInput", obj({
    "itemType": enum(*ITEM_TYPES), "categoryId": UUID, "name": S(minLength=2, maxLength=150), "sku": S(),
    "barcode": S(), "baseUnitId": UUID, "isBatchTracked": B, "isPerishable": B,
    "defaultShelfLife": obj({"value": I(minimum=1), "unit": enum("HOURS", "DAYS", "MONTHS")}),
    "expiryWarningDays": I(minimum=0), "expiryCriticalDays": I(minimum=0),
    "storageConditions": ref("StorageConditions"), "isActive": B,
}, ["itemType", "name", "sku", "baseUnitId"]))
schema("ItemBranchSettings", obj({"minStock": QTY, "maxStock": nullable(QTY), "reorderPoint": nullable(QTY),
                                  "safetyStock": QTY, "leadTimeDays": nullable(I()),
                                  "preferredSupplierId": nullable(UUID), "isStocked": B}))
PRODUCT_TYPES = ["PURCHASED", "MANUFACTURED", "PREPARED_ON_DEMAND", "SERVICE"]
INV_POLICIES = ["BATCH_TRACKED", "NON_BATCH", "NO_INVENTORY"]
schema("ProductVariant", obj({
    "id": UUID, "productId": UUID, "itemId": nullable(UUID), "name": S(examples=["1 kg"]), "sku": S(),
    "barcode": nullable(S()), "sellingPrice": MONEY, "mrp": nullable(MONEY), "baseQuantity": QTY,
    "baseUnit": ref("Unit"), "isWeightBased": B, "minDisplayStock": QTY, "sortOrder": I(), "isActive": B,
    "version": I(), "availableQty": nullable(QTY),
}, ["id", "productId", "name", "sku", "sellingPrice", "baseQuantity", "isWeightBased", "isActive", "version"]))
schema("ProductVariantInput", obj({
    "itemId": UUID, "name": S(), "sku": S(), "barcode": S(), "sellingPrice": MONEY, "mrp": MONEY,
    "baseQuantity": QTY, "baseUnitId": UUID, "isWeightBased": B, "minDisplayStock": QTY, "sortOrder": I(), "isActive": B,
    "version": I(description="Required on update (optimistic lock)"),
}, ["name", "sku", "sellingPrice", "baseUnitId"]))
schema("Product", obj({
    "id": UUID, "category": ref("IdRef"), "name": S(), "description": nullable(S()), "imageUrl": nullable(S(format="uri")),
    "productType": enum(*PRODUCT_TYPES), "inventoryPolicy": enum(*INV_POLICIES), "taxCategory": ref("TaxCategory"),
    "priceIncludesTax": B, "isSellable": B, "allowCustomOrder": B, "isActive": B,
    "variants": arr(ref("ProductVariant")), "recipeId": nullable(UUID),
}, ["id", "category", "name", "productType", "inventoryPolicy", "taxCategory", "priceIncludesTax", "isSellable", "isActive"]))
schema("ProductInput", obj({
    "categoryId": UUID, "name": S(minLength=2, maxLength=150), "description": S(), "imageAttachmentId": UUID,
    "productType": enum(*PRODUCT_TYPES), "inventoryPolicy": enum(*INV_POLICIES), "taxCategoryId": UUID,
    "priceIncludesTax": B, "isSellable": B, "allowCustomOrder": B, "isActive": B,
    "variants": arr(ref("ProductVariantInput"), description="Only on create"),
}, ["categoryId", "name", "productType", "inventoryPolicy", "taxCategoryId"]))
schema("PriceChangeRequest", obj({"newPrice": MONEY, "reason": S(maxLength=255), "effectiveFrom": DT,
                                  "branchId": UUID, "aiRecommendationId": UUID, "version": I()},
                                 ["newPrice", "reason", "version"]))
schema("PriceHistoryEntry", obj({"id": UUID, "oldPrice": nullable(MONEY), "newPrice": MONEY, "reason": nullable(S()),
                                 "changedBy": ref("UserRef"), "effectiveFrom": DT, "aiRecommendationId": nullable(UUID)},
                                ["id", "newPrice", "changedBy", "effectiveFrom"]))
schema("PosCatalogEntry", obj({
    "variantId": UUID, "productId": UUID, "productName": S(), "variantName": S(), "categoryId": UUID,
    "sku": S(), "barcode": nullable(S()), "price": MONEY, "priceIncludesTax": B, "taxRate": PCT,
    "isWeightBased": B, "unitSymbol": S(), "stockControlled": B, "availableQty": nullable(QTY),
    "imageUrl": nullable(S(format="uri")),
}, ["variantId", "productName", "variantName", "price", "taxRate", "isWeightBased", "stockControlled"]))

# --- inventory
BATCH_STATUS = ["AVAILABLE", "QUARANTINED", "EXPIRED", "DEPLETED"]
TXN_TYPES = ["OPENING", "PURCHASE_RECEIPT", "PURCHASE_RETURN", "SALE", "SALE_REVERSAL", "CUSTOMER_RETURN",
             "PRODUCTION_CONSUMPTION", "PRODUCTION_OUTPUT", "PRODUCTION_REVERSAL", "WASTAGE", "ADJUSTMENT_IN",
             "ADJUSTMENT_OUT", "COUNT_VARIANCE", "TRANSFER_OUT", "TRANSFER_IN", "QUARANTINE", "RELEASE_QUARANTINE", "EXPIRE"]
schema("StockBalance", obj({"itemId": UUID, "branchId": UUID, "onHandQty": QTY, "availableQty": QTY, "reservedQty": QTY,
                            "quarantinedQty": QTY, "expiredQty": QTY, "avgUnitCost": COST, "stockValue": MONEY,
                            "unitSymbol": S(), "lastMovementAt": nullable(DT),
                            "stockStatus": enum("OK", "LOW", "OUT_OF_STOCK", "OVERSTOCK")},
                           ["itemId", "onHandQty", "availableQty", "reservedQty", "avgUnitCost", "stockValue", "stockStatus"]))
schema("InventoryItemRow", obj({"item": ref("IdRef"), "itemType": enum(*ITEM_TYPES), "sku": S(), "category": nullable(ref("IdRef")),
                                "balance": ref("StockBalance"), "minStock": QTY, "reorderPoint": nullable(QTY),
                                "nearestExpiry": nullable(DATE), "daysOfCover": nullable({"type": "number"})},
                               ["item", "itemType", "sku", "balance"]))
schema("InventoryOverview", obj({
    "totalStockValue": MONEY, "valueByItemType": {"type": "object", "additionalProperties": MONEY},
    "lowStockCount": I(), "outOfStockCount": I(), "nearExpiryCount": I(), "expiredCount": I(),
    "quarantinedValue": MONEY, "asOf": DT,
}, ["totalStockValue", "lowStockCount", "outOfStockCount", "nearExpiryCount", "expiredCount", "asOf"]))
schema("InventoryBatch", obj({
    "id": UUID, "item": ref("IdRef"), "batchNumber": S(), "sourceType": enum("GRN", "PRODUCTION", "OPENING", "ADJUSTMENT", "TRANSFER", "CUSTOMER_RETURN"),
    "sourceId": nullable(UUID), "supplier": nullable(ref("IdRef")), "receivedQty": QTY, "remainingQty": QTY,
    "reservedQty": QTY, "unitSymbol": S(), "unitCost": COST, "receivedAt": DT, "manufacturingDate": nullable(DATE),
    "expiryDate": nullable(DATE), "expiryAt": nullable(DT), "status": enum(*BATCH_STATUS),
    "quarantineReason": nullable(S()), "daysToExpiry": nullable(I()),
    "expiryState": enum("OK", "WARNING", "CRITICAL", "EXPIRED", "NO_EXPIRY"), "version": I(),
}, ["id", "item", "batchNumber", "sourceType", "receivedQty", "remainingQty", "reservedQty", "unitCost", "status", "expiryState"]))
schema("InventoryTransaction", obj({
    "id": UUID, "item": ref("IdRef"), "batchId": UUID, "batchNumber": S(), "transactionType": enum(*TXN_TYPES),
    "quantityIn": QTY, "quantityOut": QTY, "unitCost": COST, "totalCost": MONEY, "balanceAfter": QTY,
    "referenceType": S(), "referenceId": UUID, "referenceNumber": nullable(S()), "reversalOfId": nullable(UUID),
    "reason": nullable(S()), "businessDate": DATE, "createdBy": nullable(ref("UserRef")), "createdAt": DT,
}, ["id", "item", "batchId", "transactionType", "quantityIn", "quantityOut", "unitCost", "balanceAfter", "referenceType", "referenceId", "createdAt"]))
ADJ_REASONS = ["DAMAGE", "FOUND", "DATA_CORRECTION", "OPENING_BALANCE", "SAMPLE", "INTERNAL_USE", "OTHER"]
schema("StockAdjustmentLineInput", obj({"itemId": UUID, "batchId": UUID, "direction": enum("IN", "OUT"), "quantity": QTY,
                                        "unitId": UUID, "unitCost": COST, "expiryDate": DATE},
                                       ["itemId", "direction", "quantity", "unitId"],
                                       desc="OUT requires batchId. IN without batchId creates a new batch and requires unitCost."))
schema("StockAdjustmentInput", obj({"reasonCode": enum(*ADJ_REASONS), "notes": S(maxLength=500),
                                    "lines": arr(ref("StockAdjustmentLineInput"), minItems=1),
                                    "submitForApproval": B}, ["reasonCode", "lines"]))
schema("StockAdjustment", obj({"id": UUID, "adjustmentNumber": S(), "reasonCode": enum(*ADJ_REASONS), "notes": nullable(S()),
                               "status": enum("DRAFT", "PENDING_APPROVAL", "APPROVED", "POSTED", "REJECTED", "CANCELLED"),
                               "totalValue": MONEY, "lines": arr(obj({"id": UUID, "item": ref("IdRef"), "batchId": nullable(UUID),
                                                                      "direction": enum("IN", "OUT"), "quantity": QTY, "unitCost": nullable(COST)})),
                               "createdBy": ref("UserRef"), "approvedBy": nullable(ref("UserRef")), "createdAt": DT},
                              ["id", "adjustmentNumber", "reasonCode", "status", "totalValue", "lines"]))
schema("OpeningStockInput", obj({"lines": arr(obj({"itemId": UUID, "quantity": QTY, "unitId": UUID, "unitCost": COST,
                                                   "batchNumber": S(), "manufacturingDate": DATE, "expiryDate": DATE},
                                                  ["itemId", "quantity", "unitId", "unitCost"]), minItems=1)}, ["lines"]))
schema("StockCount", obj({"id": UUID, "countNumber": S(), "scope": enum("FULL", "CATEGORY", "ITEMS"),
                          "status": enum("IN_PROGRESS", "SUBMITTED", "APPROVED", "POSTED", "CANCELLED"),
                          "lines": arr(obj({"id": UUID, "item": ref("IdRef"), "batchId": nullable(UUID), "systemQty": QTY,
                                            "countedQty": nullable(QTY), "varianceQty": nullable(QTY), "varianceValue": nullable(MONEY)})),
                          "varianceValue": nullable(MONEY), "startedBy": ref("UserRef"), "startedAt": DT},
                         ["id", "countNumber", "scope", "status", "lines"]))
schema("StockCountInput", obj({"scope": enum("FULL", "CATEGORY", "ITEMS"), "categoryId": UUID, "itemIds": arr(UUID)}, ["scope"]))
schema("StockCountLinesInput", obj({"lines": arr(obj({"lineId": UUID, "countedQty": QTY}, ["lineId", "countedQty"]), minItems=1)}, ["lines"]))
schema("StockReservation", obj({"id": UUID, "item": ref("IdRef"), "batchId": nullable(UUID), "quantity": QTY, "consumedQty": QTY,
                                "referenceType": enum("HELD_SALE", "CUSTOM_ORDER", "PRODUCTION_ORDER", "TRANSFER"),
                                "referenceId": UUID, "status": enum("ACTIVE", "CONSUMED", "RELEASED", "EXPIRED"), "expiresAt": nullable(DT)},
                               ["id", "item", "quantity", "referenceType", "referenceId", "status"]))
schema("StockTransferInput", obj({"toBranchId": UUID, "lines": arr(obj({"itemId": UUID, "batchId": UUID, "quantity": QTY},
                                                                         ["itemId", "batchId", "quantity"]), minItems=1), "notes": S()},
                                 ["toBranchId", "lines"]))
schema("StockTransfer", obj({"id": UUID, "transferNumber": S(), "fromBranch": ref("IdRef"), "toBranch": ref("IdRef"),
                             "status": enum("DRAFT", "APPROVED", "IN_TRANSIT", "RECEIVED", "CANCELLED"),
                             "lines": arr(obj({"item": ref("IdRef"), "quantity": QTY, "receivedQty": nullable(QTY)}))},
                            ["id", "transferNumber", "fromBranch", "toBranch", "status"]))
schema("ValuationRow", obj({"item": ref("IdRef"), "itemType": enum(*ITEM_TYPES), "onHandQty": QTY, "avgUnitCost": COST,
                            "stockValue": MONEY}, ["item", "onHandQty", "avgUnitCost", "stockValue"]))
schema("InventoryValuation", obj({"asOf": DT, "method": enum("WEIGHTED_AVERAGE"), "totalValue": MONEY,
                                  "rows": arr(ref("ValuationRow"))}, ["asOf", "method", "totalValue", "rows"]))
schema("LowStockRow", obj({"item": ref("IdRef"), "availableQty": QTY, "reorderPoint": QTY, "safetyStock": QTY,
                           "incomingQty": QTY, "avgDailyUsage": nullable(QTY), "daysOfCover": nullable({"type": "number"}),
                           "predictedStockoutDate": nullable(DATE), "suggestedOrderQty": nullable(QTY),
                           "preferredSupplier": nullable(ref("IdRef"))},
                          ["item", "availableQty", "reorderPoint", "incomingQty"]))

# --- expiry & wastage
WASTE_REASONS = ["EXPIRED", "DAMAGED", "SPOILED", "PRODUCTION_LOSS", "UNSOLD_END_OF_DAY", "QUALITY_REJECT",
                 "CUSTOMER_RETURN_UNSAFE", "SPILLAGE", "OTHER"]
schema("ExpiryOverview", obj({"warningCount": I(), "criticalCount": I(), "expiredCount": I(), "quarantinedCount": I(),
                              "atRiskValue": MONEY, "expiredValue": MONEY, "asOf": DT},
                             ["warningCount", "criticalCount", "expiredCount", "atRiskValue", "expiredValue", "asOf"]))
schema("ExpiryRiskRow", obj({
    "batch": ref("InventoryBatch"), "usableQty": QTY, "forecastConsumptionBeforeExpiry": QTY, "riskQty": QTY,
    "riskValue": MONEY, "riskRank": I(), "confidence": enum("LOW", "MEDIUM", "HIGH"),
    "riskCategory": enum("CONFIRMED_EXPIRED", "APPROACHING_EXPIRY", "PREDICTED_RISK", "QUALITY_QUARANTINE"),
    "suggestedActions": arr(S(), description="Safe actions only, e.g. use in tomorrow's production; never sell expired goods"),
}, ["batch", "usableQty", "forecastConsumptionBeforeExpiry", "riskQty", "riskValue", "riskCategory"],
    desc="riskQty = max(0, usable − forecast consumption before expiry), after FEFO allocation, reservations and production needs"))
schema("QuarantineRequest", obj({"batchId": UUID, "reason": S(minLength=3, maxLength=255)}, ["batchId", "reason"]))
schema("ReleaseQuarantineRequest", obj({"batchId": UUID, "note": S(minLength=3)}, ["batchId", "note"]))
schema("DisposeRequest", obj({"batchId": UUID, "quantity": QTY, "reason": enum(*WASTE_REASONS), "notes": S(),
                              "attachmentId": UUID}, ["batchId", "reason"], desc="quantity defaults to full remaining quantity"))
schema("WastageInput", obj({"itemId": UUID, "batchId": UUID, "quantity": QTY, "unitId": UUID, "reason": enum(*WASTE_REASONS),
                            "stage": enum("STORAGE", "PRODUCTION", "DISPLAY", "RETURN"), "notes": S(maxLength=500),
                            "wastageDate": DATE, "referenceType": S(), "referenceId": UUID, "attachmentId": UUID},
                           ["itemId", "batchId", "quantity", "unitId", "reason", "stage"]))
schema("WastageRecord", obj({"id": UUID, "item": ref("IdRef"), "batchId": UUID, "batchNumber": S(), "quantity": QTY,
                             "unitSymbol": S(), "unitCost": COST, "totalCost": MONEY, "reason": enum(*WASTE_REASONS),
                             "stage": enum("STORAGE", "PRODUCTION", "DISPLAY", "RETURN"), "notes": nullable(S()),
                             "wastageDate": DATE, "status": enum("PENDING_APPROVAL", "POSTED", "REJECTED"),
                             "recordedBy": ref("UserRef"), "approvedBy": nullable(ref("UserRef"))},
                            ["id", "item", "batchId", "quantity", "unitCost", "totalCost", "reason", "stage", "wastageDate", "status", "recordedBy"]))
schema("WastageReport", obj({"period": ref("DateRange"), "totalCost": MONEY, "wastagePercentOfProduction": nullable(PCT),
                             "byReason": arr(obj({"reason": S(), "cost": MONEY, "quantityEvents": I()})),
                             "byItem": arr(obj({"item": ref("IdRef"), "quantity": QTY, "cost": MONEY})),
                             "trend": ref("ChartSeries")}, ["period", "totalCost", "byReason", "byItem"]))

# --- purchase
schema("Supplier", obj({"id": UUID, "code": S(), "name": S(), "contactPerson": nullable(S()), "phone": nullable(S()),
                        "email": nullable(S(format="email")), "gstin": nullable(S()), "address": nullable(S()),
                        "stateCode": nullable(S()), "paymentTermsDays": I(), "defaultLeadTimeDays": I(),
                        "rating": nullable({"type": "number"}), "isActive": B, "outstandingBalance": MONEY},
                       ["id", "code", "name", "paymentTermsDays", "defaultLeadTimeDays", "isActive"]))
schema("SupplierInput", obj({"code": S(), "name": S(minLength=2), "contactPerson": S(), "phone": S(), "email": S(format="email"),
                             "gstin": S(pattern="^[0-9]{2}[A-Z0-9]{13}$"), "pan": S(), "address": S(), "stateCode": S(),
                             "paymentTermsDays": I(minimum=0), "defaultLeadTimeDays": I(minimum=0),
                             "bankDetails": JSONOBJ, "notes": S(), "isActive": B}, ["code", "name"]))
schema("SupplierItem", obj({"id": UUID, "item": ref("IdRef"), "supplierSku": nullable(S()), "purchaseUnit": ref("Unit"),
                            "packSize": QTY, "moq": QTY, "currentPrice": nullable(MONEY), "pricePerBaseUnit": nullable(COST),
                            "taxRate": nullable(PCT), "leadTimeDays": nullable(I()), "isPreferred": B, "isActive": B},
                           ["id", "item", "purchaseUnit", "packSize", "moq", "isPreferred"]))
schema("SupplierItemInput", obj({"itemId": UUID, "supplierSku": S(), "purchaseUnitId": UUID, "packSize": QTY, "moq": QTY,
                                 "currentPrice": MONEY, "taxCategoryId": UUID, "leadTimeDays": I(), "isPreferred": B, "isActive": B},
                                ["itemId", "purchaseUnitId", "packSize"]))
schema("SupplierPerformance", obj({"supplier": ref("IdRef"), "period": ref("DateRange"), "ordersCount": I(),
                                   "onTimeDeliveryPercent": PCT, "fillRatePercent": PCT, "rejectionRatePercent": PCT,
                                   "avgLeadTimeDays": {"type": "number"}, "priceTrend": ref("ChartSeries")},
                                  ["supplier", "period", "ordersCount", "onTimeDeliveryPercent", "fillRatePercent"]))
schema("SupplierLedgerEntry", obj({"date": DATE, "type": enum("BILL", "PAYMENT", "CREDIT_NOTE", "VOID"),
                                   "referenceNumber": S(), "debit": MONEY, "credit": MONEY, "balance": MONEY},
                                  ["date", "type", "debit", "credit", "balance"]))
REQ_STATUS = ["DRAFT", "SUBMITTED", "APPROVED", "REJECTED", "CONVERTED", "CANCELLED"]
schema("RequisitionLineInput", obj({"itemId": UUID, "quantity": QTY, "unitId": UUID, "suggestedSupplierId": UUID,
                                    "estimatedUnitPrice": MONEY}, ["itemId", "quantity", "unitId"]))
schema("PurchaseRequisitionInput", obj({"neededBy": DATE, "notes": S(), "lines": arr(ref("RequisitionLineInput"), minItems=1)}, ["lines"]))
schema("PurchaseRequisition", obj({
    "id": UUID, "requisitionNumber": S(), "source": enum("MANUAL", "AI_RECOMMENDATION", "LOW_STOCK_RULE", "PRODUCTION_SHORTAGE"),
    "aiRecommendationId": nullable(UUID), "status": enum(*REQ_STATUS), "neededBy": nullable(DATE), "notes": nullable(S()),
    "lines": arr(obj({"id": UUID, "item": ref("IdRef"), "quantity": QTY, "unitSymbol": S(),
                      "suggestedSupplier": nullable(ref("IdRef")), "estimatedUnitPrice": nullable(MONEY),
                      "calculation": nullable(JSONOBJ)})),
    "requestedBy": ref("UserRef"), "reviewedBy": nullable(ref("UserRef")), "createdAt": DT,
}, ["id", "requisitionNumber", "source", "status", "lines", "requestedBy"]))
schema("ConvertRequisitionRequest", obj({"orderDate": DATE, "expectedDate": DATE,
                                         "supplierOverrides": arr(obj({"lineId": UUID, "supplierId": UUID}, ["lineId", "supplierId"]))},
                                        desc="Creates one DRAFT PO per supplier"))
PO_STATUS = ["DRAFT", "PENDING_APPROVAL", "APPROVED", "SENT", "PARTIALLY_RECEIVED", "RECEIVED", "CLOSED", "CANCELLED"]
schema("PurchaseOrderLineInput", obj({"itemId": UUID, "quantity": QTY, "unitId": UUID, "unitPrice": MONEY,
                                      "discountAmount": MONEY, "taxRate": PCT}, ["itemId", "quantity", "unitId", "unitPrice"]))
schema("PurchaseOrderInput", obj({"supplierId": UUID, "orderDate": DATE, "expectedDate": DATE, "notes": S(maxLength=1000),
                                  "otherCharges": MONEY, "purchaseRequisitionId": UUID,
                                  "lines": arr(ref("PurchaseOrderLineInput"), minItems=1),
                                  "version": I(description="Required on update")}, ["supplierId", "orderDate", "lines"]))
schema("PurchaseOrderLine", obj({"id": UUID, "item": ref("IdRef"), "quantity": QTY, "unit": ref("Unit"), "baseQuantity": QTY,
                                 "unitPrice": MONEY, "discountAmount": MONEY, "taxRate": PCT, "taxAmount": MONEY,
                                 "lineTotal": MONEY, "receivedQuantity": QTY, "rejectedQuantity": QTY, "pendingQuantity": QTY},
                                ["id", "item", "quantity", "unit", "unitPrice", "lineTotal", "receivedQuantity", "pendingQuantity"]))
schema("PurchaseOrder", obj({
    "id": UUID, "poNumber": S(), "supplier": ref("IdRef"), "orderDate": DATE, "expectedDate": nullable(DATE),
    "status": enum(*PO_STATUS), "subtotal": MONEY, "discountAmount": MONEY, "taxAmount": MONEY, "otherCharges": MONEY,
    "grandTotal": MONEY, "notes": nullable(S()), "lines": arr(ref("PurchaseOrderLine")),
    "grns": arr(obj({"id": UUID, "grnNumber": S(), "receivedDate": DT})),
    "createdBy": ref("UserRef"), "approvedBy": nullable(ref("UserRef")), "approvedAt": nullable(DT), "version": I(),
}, ["id", "poNumber", "supplier", "orderDate", "status", "grandTotal", "lines", "version"]))
schema("GrnLineInput", obj({
    "purchaseOrderItemId": UUID, "itemId": UUID, "receivedQuantity": QTY, "acceptedQuantity": QTY, "rejectedQuantity": QTY,
    "rejectionReason": S(), "unitId": UUID, "unitPrice": MONEY, "taxRate": PCT, "batchNumber": S(),
    "manufacturingDate": DATE, "expiryDate": DATE,
}, ["itemId", "receivedQuantity", "acceptedQuantity", "unitId", "unitPrice"],
    desc="acceptedQuantity + rejectedQuantity must equal receivedQuantity. expiryDate required for perishable batch-tracked items."))
schema("ReceiveGoodsRequest", obj({
    "receivedDate": DT, "supplierInvoiceNumber": S(), "supplierInvoiceDate": DATE, "invoiceAttachmentId": UUID,
    "otherCharges": MONEY, "notes": S(), "lines": arr(ref("GrnLineInput"), minItems=1),
    "closePoShort": {"type": "boolean", "description": "Close PO even if quantities remain pending", "default": False},
}, ["receivedDate", "lines"]))
schema("DirectGrnRequest", {"allOf": [ref("ReceiveGoodsRequest"), obj({"supplierId": UUID}, ["supplierId"])],
                            "description": "Receipt without PO (permission purchase.receive_without_po)"})
schema("Grn", obj({
    "id": UUID, "grnNumber": S(), "supplier": ref("IdRef"), "purchaseOrderId": nullable(UUID), "receivedDate": DT,
    "supplierInvoiceNumber": nullable(S()), "subtotal": MONEY, "taxAmount": MONEY, "otherCharges": MONEY, "grandTotal": MONEY,
    "paidAmount": MONEY, "paymentStatus": enum("UNPAID", "PARTIAL", "PAID"), "dueDate": nullable(DATE),
    "status": enum("DRAFT", "POSTED", "CANCELLED"),
    "lines": arr(obj({"id": UUID, "item": ref("IdRef"), "receivedQuantity": QTY, "acceptedQuantity": QTY,
                      "rejectedQuantity": QTY, "unitCost": COST, "batchNumber": S(), "expiryDate": nullable(DATE),
                      "inventoryBatchId": nullable(UUID), "lineTotal": MONEY})),
    "receivedBy": ref("UserRef"),
}, ["id", "grnNumber", "supplier", "receivedDate", "grandTotal", "paymentStatus", "status", "lines"]))
schema("PurchaseReturnInput", obj({"grnId": UUID, "returnDate": DATE, "reason": S(minLength=3),
                                   "settlement": enum("CREDIT_NOTE", "REFUND", "REPLACEMENT"),
                                   "lines": arr(obj({"grnItemId": UUID, "batchId": UUID, "quantity": QTY},
                                                    ["batchId", "quantity"]), minItems=1)}, ["reason", "lines"]))
schema("PurchaseReturn", obj({"id": UUID, "returnNumber": S(), "supplier": ref("IdRef"), "grnId": nullable(UUID),
                              "returnDate": DATE, "reason": S(), "totalAmount": MONEY,
                              "settlement": enum("CREDIT_NOTE", "REFUND", "REPLACEMENT"), "status": enum("DRAFT", "POSTED", "CANCELLED"),
                              "lines": arr(obj({"item": ref("IdRef"), "batchId": UUID, "quantity": QTY, "unitCost": COST, "lineTotal": MONEY}))},
                             ["id", "returnNumber", "supplier", "returnDate", "totalAmount", "status", "lines"]))
schema("SupplierPaymentInput", obj({
    "supplierId": UUID, "paymentDate": DATE, "amount": MONEY,
    "paymentMethod": enum("CASH", "BANK_TRANSFER", "UPI", "CHEQUE", "CARD", "OTHER"), "paymentAccountId": UUID,
    "referenceNumber": S(), "notes": S(),
    "allocations": arr(obj({"grnId": UUID, "purchaseReturnId": UUID, "amount": MONEY}, ["amount"]),
                       description="Sum must be <= amount; remainder is an on-account advance. Omit to auto-allocate oldest-first."),
}, ["supplierId", "paymentDate", "amount", "paymentMethod", "paymentAccountId"]))
schema("SupplierPayment", obj({"id": UUID, "paymentNumber": S(), "supplier": ref("IdRef"), "paymentDate": DATE, "amount": MONEY,
                               "paymentMethod": S(), "referenceNumber": nullable(S()), "status": enum("POSTED", "VOIDED"),
                               "allocations": arr(obj({"grnId": nullable(UUID), "grnNumber": nullable(S()), "amount": MONEY}))},
                              ["id", "paymentNumber", "supplier", "paymentDate", "amount", "status"]))
schema("PayableRow", obj({"supplier": ref("IdRef"), "totalOutstanding": MONEY, "overdue": MONEY,
                          "aging": obj({"current": MONEY, "d1_30": MONEY, "d31_60": MONEY, "d61_90": MONEY, "d90plus": MONEY}),
                          "nextDueDate": nullable(DATE)}, ["supplier", "totalOutstanding", "overdue", "aging"]))
schema("SupplierPricePoint", obj({"supplier": ref("IdRef"), "item": ref("IdRef"), "price": MONEY, "unitSymbol": S(),
                                  "pricePerBaseUnit": COST, "source": enum("QUOTE", "PURCHASE_ORDER", "GRN", "MANUAL"),
                                  "effectiveDate": DATE}, ["supplier", "item", "price", "pricePerBaseUnit", "effectiveDate"]))
schema("PurchaseReport", obj({"period": ref("DateRange"), "totalPurchases": MONEY,
                              "bySupplier": arr(obj({"supplier": ref("IdRef"), "amount": MONEY, "orders": I()})),
                              "byItem": arr(obj({"item": ref("IdRef"), "quantity": QTY, "amount": MONEY, "avgPrice": COST})),
                              "priceChanges": arr(obj({"item": ref("IdRef"), "oldPrice": COST, "newPrice": COST, "changePercent": PCT})),
                              "trend": ref("ChartSeries")}, ["period", "totalPurchases", "bySupplier", "byItem"]))

# --- recipes & production
schema("RecipeIngredientInput", obj({"itemId": UUID, "quantity": QTY, "unitId": UUID, "expectedWastagePercent": PCT,
                                     "isOptional": B, "sortOrder": I(), "notes": S()}, ["itemId", "quantity", "unitId"]))
schema("RecipeVersionInput", obj({
    "expectedYield": QTY, "yieldUnitId": UUID, "standardLossPercent": PCT, "preparationInstructions": S(),
    "prepTimeMinutes": I(minimum=0), "labourCostPerBatch": MONEY, "overheadCostPerBatch": MONEY,
    "effectiveFrom": DT, "changeNote": S(maxLength=500), "activate": {"type": "boolean", "default": False},
    "ingredients": arr(ref("RecipeIngredientInput"), minItems=1),
}, ["expectedYield", "yieldUnitId", "ingredients"]))
schema("RecipeInput", obj({"name": S(), "outputItemId": UUID, "productVariantId": UUID,
                           "recipeKind": enum("BATCH", "ON_DEMAND"), "initialVersion": ref("RecipeVersionInput")},
                          ["name", "outputItemId", "recipeKind", "initialVersion"]))
schema("RecipeVersion", obj({
    "id": UUID, "versionNumber": I(), "status": enum("DRAFT", "ACTIVE", "ARCHIVED"), "expectedYield": QTY,
    "yieldUnit": ref("Unit"), "standardLossPercent": PCT, "preparationInstructions": nullable(S()),
    "prepTimeMinutes": nullable(I()), "labourCostPerBatch": MONEY, "overheadCostPerBatch": MONEY,
    "standardCostSnapshot": nullable(MONEY), "effectiveFrom": nullable(DT), "effectiveTo": nullable(DT),
    "changeNote": nullable(S()),
    "ingredients": arr(obj({"id": UUID, "item": ref("IdRef"), "itemType": enum(*ITEM_TYPES), "quantity": QTY,
                            "unit": ref("Unit"), "expectedWastagePercent": PCT, "isOptional": B})),
    "createdBy": ref("UserRef"), "approvedBy": nullable(ref("UserRef")), "createdAt": DT,
}, ["id", "versionNumber", "status", "expectedYield", "yieldUnit", "ingredients"]))
schema("Recipe", obj({"id": UUID, "name": S(), "outputItem": ref("IdRef"), "productVariant": nullable(ref("IdRef")),
                      "recipeKind": enum("BATCH", "ON_DEMAND"), "isActive": B, "currentVersion": nullable(ref("RecipeVersion")),
                      "versionCount": I()}, ["id", "name", "outputItem", "recipeKind", "isActive"]))
schema("RecipeCost", obj({
    "recipeVersionId": UUID, "quantity": QTY, "costBasis": enum("WEIGHTED_AVERAGE", "LATEST_PURCHASE", "SNAPSHOT"),
    "lines": arr(obj({"item": ref("IdRef"), "quantity": QTY, "unitSymbol": S(), "unitCost": COST,
                      "wastageAllowance": QTY, "cost": MONEY, "costSharePercent": PCT, "missingCost": B})),
    "materialCost": MONEY, "labourCost": MONEY, "overheadCost": MONEY, "totalCost": MONEY, "costPerUnit": COST,
    "sellingPrice": nullable(MONEY), "contributionPerUnit": nullable(MONEY), "contributionMarginPercent": nullable(PCT),
    "warnings": arr(S()),
}, ["recipeVersionId", "quantity", "costBasis", "lines", "materialCost", "totalCost", "costPerUnit"],
    desc="Recipe Cost = Σ(ingredient qty × applicable unit cost) (+ labour/overhead). Calculated server-side only."))
PROD_ORDER_STATUS = ["DRAFT", "PENDING_APPROVAL", "APPROVED", "IN_PROGRESS", "COMPLETED", "CANCELLED"]
schema("ProductionOrderInput", obj({"recipeVersionId": UUID, "plannedQuantity": QTY, "unitId": UUID, "plannedDate": DATE,
                                    "shift": S(), "customOrderId": UUID, "notes": S(), "version": I()},
                                   ["recipeVersionId", "plannedQuantity", "unitId", "plannedDate"]))
schema("IngredientAvailability", obj({
    "item": ref("IdRef"), "requiredQty": QTY, "availableQty": QTY, "shortageQty": QTY, "unitSymbol": S(),
    "fefoBatches": arr(obj({"batchId": UUID, "batchNumber": S(), "qty": QTY, "expiryDate": nullable(DATE)})),
}, ["item", "requiredQty", "availableQty", "shortageQty"]))
schema("AvailabilityCheck", obj({"canProduce": B, "maxProducibleQty": QTY, "checkedAt": DT,
                                 "ingredients": arr(ref("IngredientAvailability"))}, ["canProduce", "maxProducibleQty", "ingredients"]))
schema("ProductionOrder", obj({
    "id": UUID, "orderNumber": S(), "recipe": ref("IdRef"), "recipeVersionId": UUID, "recipeVersionNumber": I(),
    "outputItem": ref("IdRef"), "plannedQuantity": QTY, "unitSymbol": S(), "plannedDate": DATE, "shift": nullable(S()),
    "source": enum("MANUAL", "AI_RECOMMENDATION", "CUSTOM_ORDER", "MIN_DISPLAY_STOCK"), "aiRecommendationId": nullable(UUID),
    "customOrderId": nullable(UUID), "status": enum(*PROD_ORDER_STATUS), "availability": nullable(ref("AvailabilityCheck")),
    "batches": arr(ref("ProductionBatchSummary")), "createdBy": ref("UserRef"), "approvedBy": nullable(ref("UserRef")), "version": I(),
}, ["id", "orderNumber", "recipe", "recipeVersionId", "outputItem", "plannedQuantity", "plannedDate", "status", "version"]))
schema("ProductionBatchSummary", obj({"id": UUID, "batchNumber": S(), "status": enum("PLANNED", "IN_PROGRESS", "COMPLETED", "CANCELLED", "REVERSED"),
                                      "plannedQuantity": QTY, "actualQuantity": nullable(QTY), "actualCost": MONEY},
                                     ["id", "batchNumber", "status", "plannedQuantity"]))
schema("StartProductionRequest", obj({"batchNumber": S(description="Optional; auto-generated if omitted"), "startedAt": DT,
                                      "plannedQuantity": QTY}))
schema("CompleteProductionRequest", obj({
    "productionBatchId": UUID, "completedAt": DT, "actualQuantity": QTY, "rejectedQuantity": QTY,
    "expiryDate": DATE, "expiryAt": DT,
    "consumptions": arr(obj({"itemId": UUID, "actualQuantity": QTY, "unitId": UUID,
                             "batchAllocations": arr(obj({"inventoryBatchId": UUID, "quantity": QTY}, ["inventoryBatchId", "quantity"]),
                                                     description="Optional manual batch choice; default FEFO")},
                            ["itemId", "actualQuantity", "unitId"]),
                        description="Omit to consume recipe quantities scaled to actualQuantity"),
    "labourCost": MONEY, "packagingCost": MONEY, "overheadCost": MONEY,
    "outputs": arr(obj({"itemId": UUID, "productVariantId": UUID, "quantity": QTY, "isByProduct": B}, ["itemId", "quantity"]),
                   description="Omit for single main output = actualQuantity"),
    "wastage": arr(obj({"itemId": UUID, "quantity": QTY, "reason": enum(*WASTE_REASONS), "notes": S()}, ["itemId", "quantity", "reason"])),
    "notes": S(),
}, ["actualQuantity"]))
schema("ProductionBatch", obj({
    "id": UUID, "batchNumber": S(), "productionOrderId": UUID, "orderNumber": S(), "outputItem": ref("IdRef"),
    "status": enum("PLANNED", "IN_PROGRESS", "COMPLETED", "CANCELLED", "REVERSED"), "plannedQuantity": QTY,
    "actualQuantity": nullable(QTY), "rejectedQuantity": QTY, "productionDate": DATE, "expiryDate": nullable(DATE),
    "materialCost": MONEY, "labourCost": MONEY, "packagingCost": MONEY, "overheadCost": MONEY, "actualCost": MONEY,
    "unitCost": nullable(COST), "yieldVariancePercent": nullable(PCT),
    "consumptions": arr(obj({"item": ref("IdRef"), "inventoryBatchId": UUID, "batchNumber": S(), "plannedQuantity": QTY,
                             "actualQuantity": QTY, "varianceQty": QTY, "unitCost": COST, "totalCost": MONEY})),
    "outputs": arr(obj({"item": ref("IdRef"), "inventoryBatchId": UUID, "quantity": QTY, "unitCost": COST, "isByProduct": B})),
    "startedBy": nullable(ref("UserRef")), "completedBy": nullable(ref("UserRef")), "startedAt": nullable(DT), "completedAt": nullable(DT),
}, ["id", "batchNumber", "productionOrderId", "status", "plannedQuantity", "actualCost"]))
schema("ProductionPlanSuggestion", obj({
    "date": DATE, "generatedAt": DT,
    "lines": arr(obj({"productVariant": ref("IdRef"), "outputItem": ref("IdRef"), "forecastDemand": QTY, "forecastLow": QTY,
                      "forecastHigh": QTY, "confirmedOrdersQty": QTY, "currentSellableStock": QTY, "minDisplayStock": QTY,
                      "suggestedQuantity": QTY, "canProduce": B, "shortages": arr(ref("IngredientAvailability")),
                      "dataSufficiency": enum("INSUFFICIENT", "LOW", "MEDIUM", "HIGH"), "explanation": S()})),
}, ["date", "lines"], desc="suggested = forecast + confirmed orders + min display − sellable stock (rounded to recipe yield)"))
schema("ProductionVarianceRow", obj({"recipe": ref("IdRef"), "batches": I(), "expectedYield": QTY, "actualYield": QTY,
                                     "yieldVariancePercent": PCT, "expectedMaterialCost": MONEY, "actualMaterialCost": MONEY,
                                     "costVariance": MONEY, "topIngredientVariances": arr(obj({"item": ref("IdRef"), "varianceQty": QTY, "varianceCost": MONEY}))},
                                    ["recipe", "batches", "yieldVariancePercent", "costVariance"]))

# --- POS & sales
PAY_METHODS = ["CASH", "UPI", "CARD", "CREDIT", "LOYALTY_POINTS", "ADVANCE_ADJUSTMENT", "OTHER"]
schema("CashSession", obj({"id": UUID, "registerCode": S(), "status": enum("OPEN", "CLOSED"), "businessDate": DATE,
                           "openedBy": ref("UserRef"), "openedAt": DT, "openingCash": MONEY, "closedBy": nullable(ref("UserRef")),
                           "closedAt": nullable(DT), "expectedCash": nullable(MONEY), "countedCash": nullable(MONEY),
                           "cashVariance": nullable(MONEY),
                           "totals": nullable(obj({"salesCount": I(), "grossSales": MONEY, "refunds": MONEY,
                                                   "byMethod": {"type": "object", "additionalProperties": MONEY},
                                                   "payIns": MONEY, "payOuts": MONEY}))},
                          ["id", "registerCode", "status", "businessDate", "openedBy", "openedAt", "openingCash"]))
schema("OpenCashSessionRequest", obj({"registerCode": S(), "openingCash": MONEY, "denominations": JSONOBJ}, ["registerCode", "openingCash"]))
schema("CloseCashSessionRequest", obj({"countedCash": MONEY, "denominations": JSONOBJ, "notes": S()}, ["countedCash"]))
schema("CashMovementInput", obj({"movementType": enum("PAY_IN", "PAY_OUT", "DROP_TO_SAFE"), "amount": MONEY,
                                 "reason": S(minLength=3), "expenseCategoryId": UUID}, ["movementType", "amount", "reason"],
                                desc="PAY_OUT with expenseCategoryId also records a petty-cash expense"))
schema("SaleLineInput", obj({
    "productVariantId": UUID, "quantity": QTY, "unitPrice": MONEY,
    "discount": obj({"type": enum("PERCENT", "AMOUNT"), "value": S(), "reason": S()}),
    "customAttributes": JSONOBJ,
}, ["productVariantId", "quantity"],
    desc="unitPrice override only with permission pos.price_override; otherwise server price is used. Weight-based variants take quantity in base unit (kg)."))
schema("PaymentInput", obj({"method": enum(*PAY_METHODS), "amount": MONEY, "tenderedAmount": MONEY,
                            "referenceNumber": S(description="UPI RRN / card auth code"), "paymentAccountId": UUID,
                            "loyaltyPoints": I(minimum=1)}, ["method", "amount"]))
schema("SaleQuoteRequest", obj({"customerId": UUID, "lines": arr(ref("SaleLineInput"), minItems=1),
                                "billDiscount": obj({"type": enum("PERCENT", "AMOUNT"), "value": S(), "reason": S()}),
                                "redeemLoyaltyPoints": I(minimum=0)}, ["lines"]))
schema("CreateSaleRequest", {"allOf": [ref("SaleQuoteRequest"), obj({
    "action": enum("COMPLETE", "HOLD", desc="COMPLETE = checkout now; HOLD = park bill and reserve stock"),
    "cashSessionId": UUID, "payments": arr(ref("PaymentInput")), "notes": S(maxLength=500),
    "expectedGrandTotal": {**MONEY, "description": "Client total; mismatch returns PAYMENT_MISMATCH so cashier re-confirms"},
}, ["action"])]})
schema("SaleTotals", obj({"subtotal": MONEY, "itemDiscountTotal": MONEY, "billDiscountAmount": MONEY, "taxableAmount": MONEY,
                          "cgstAmount": MONEY, "sgstAmount": MONEY, "igstAmount": MONEY, "cessAmount": MONEY, "taxAmount": MONEY,
                          "roundOff": MONEY, "grandTotal": MONEY},
                         ["subtotal", "taxableAmount", "taxAmount", "roundOff", "grandTotal"]))
schema("SaleLine", obj({
    "id": UUID, "lineNo": I(), "productVariantId": UUID, "productName": S(), "variantName": S(), "hsnSacCode": nullable(S()),
    "quantity": QTY, "unitSymbol": S(), "unitPrice": MONEY, "discountAmount": MONEY, "taxableAmount": MONEY, "taxRate": PCT,
    "cgstAmount": MONEY, "sgstAmount": MONEY, "igstAmount": MONEY, "taxAmount": MONEY, "lineTotal": MONEY,
    "refundedQuantity": QTY, "customAttributes": nullable(JSONOBJ),
    "unitCostSnapshot": nullable({**COST, "description": "Visible only with permission finance.view_costs"}),
    "stockWarning": nullable(S(description="Quote only: e.g. only 2 left")),
}, ["id", "lineNo", "productVariantId", "productName", "variantName", "quantity", "unitPrice", "taxableAmount", "taxAmount", "lineTotal"]))
schema("SaleQuote", obj({"lines": arr(ref("SaleLine")), "totals": ref("SaleTotals"), "loyaltyPointsEarnable": I(),
                         "loyaltyRedemptionValue": MONEY, "warnings": arr(S())}, ["lines", "totals"]))
schema("Payment", obj({"id": UUID, "method": enum(*PAY_METHODS), "direction": enum("IN", "OUT"), "amount": MONEY,
                       "tenderedAmount": nullable(MONEY), "changeAmount": nullable(MONEY), "referenceNumber": nullable(S()),
                       "status": enum("PENDING", "SUCCESS", "FAILED", "VOIDED"), "paidAt": DT, "receivedBy": ref("UserRef")},
                      ["id", "method", "direction", "amount", "status", "paidAt"]))
SALE_STATUS = ["HELD", "COMPLETED", "CANCELLED"]
PAY_STATUS = ["UNPAID", "PARTIALLY_PAID", "PAID", "PARTIALLY_REFUNDED", "REFUNDED"]
schema("SaleSummary", obj({"id": UUID, "invoiceNumber": nullable(S()), "status": enum(*SALE_STATUS),
                           "paymentStatus": enum(*PAY_STATUS), "channel": enum("COUNTER", "CUSTOM_ORDER", "PHONE", "ONLINE"),
                           "customer": nullable(ref("IdRef")), "saleDate": DT, "businessDate": DATE, "itemCount": I(),
                           "grandTotal": MONEY, "paidAmount": MONEY, "dueAmount": MONEY, "createdBy": ref("UserRef")},
                          ["id", "status", "paymentStatus", "saleDate", "grandTotal", "paidAmount", "dueAmount"]))
schema("Sale", {"allOf": [ref("SaleSummary"), obj({
    "lines": arr(ref("SaleLine")), "totals": ref("SaleTotals"), "payments": arr(ref("Payment")),
    "refunds": arr(obj({"id": UUID, "refundNumber": S(), "amount": MONEY, "status": S()})),
    "refundedAmount": MONEY, "cashSessionId": nullable(UUID), "customOrderId": nullable(UUID),
    "loyaltyPointsEarned": I(), "loyaltyPointsRedeemed": I(), "notes": nullable(S()),
    "cancelledBy": nullable(ref("UserRef")), "cancelledAt": nullable(DT), "cancelReason": nullable(S()), "version": I(),
}, ["lines", "totals", "payments", "version"])]})
schema("CompleteHeldSaleRequest", obj({"cashSessionId": UUID, "payments": arr(ref("PaymentInput"), minItems=1),
                                       "lines": arr(ref("SaleLineInput"), description="Optional edited cart; replaces held lines"),
                                       "customerId": UUID, "expectedGrandTotal": MONEY, "version": I()}, ["payments", "version"]))
schema("AddPaymentRequest", obj({"payments": arr(ref("PaymentInput"), minItems=1)}, ["payments"],
                                desc="Collect remaining due on a credit/partially-paid sale"))
schema("CancelSaleRequest", obj({"reason": S(minLength=3, maxLength=255),
                                 "refundMethod": enum("CASH", "UPI", "CARD", "ORIGINAL_METHOD", "ADJUST_DUE"), "version": I()},
                                ["reason", "version"]))
schema("RefundRequest", obj({
    "reason": S(minLength=3, maxLength=255),
    "refundMethod": enum("CASH", "UPI", "CARD", "CREDIT_NOTE", "ORIGINAL_METHOD", "ADJUST_DUE"),
    "lines": arr(obj({"saleItemId": UUID, "quantity": QTY,
                      "itemCondition": enum("RESALEABLE", "DAMAGED", "UNSAFE", "NOT_RETURNED", desc="Only RESALEABLE is restocked; UNSAFE becomes wastage")},
                     ["saleItemId", "quantity", "itemCondition"]), minItems=1),
    "cashSessionId": UUID, "referenceNumber": S(),
}, ["reason", "refundMethod", "lines"]))
schema("Refund", obj({"id": UUID, "refundNumber": S(), "saleId": UUID, "invoiceNumber": S(), "refundType": enum("FULL", "PARTIAL"),
                      "reason": S(), "subtotal": MONEY, "taxAmount": MONEY, "amount": MONEY, "refundMethod": S(),
                      "status": enum("PENDING_APPROVAL", "APPROVED", "COMPLETED", "REJECTED"),
                      "lines": arr(obj({"saleItemId": UUID, "productName": S(), "quantity": QTY, "amount": MONEY,
                                        "itemCondition": S(), "restocked": B})),
                      "createdBy": ref("UserRef"), "approvedBy": nullable(ref("UserRef")), "createdAt": DT},
                     ["id", "refundNumber", "saleId", "refundType", "reason", "amount", "refundMethod", "status", "lines"]))
schema("Invoice", obj({
    "invoiceNumber": S(), "invoiceDate": DT, "invoiceType": enum("TAX_INVOICE", "BILL_OF_SUPPLY"),
    "seller": obj({"legalName": S(), "branchName": S(), "gstin": nullable(S()), "address": S(), "phone": nullable(S()), "stateCode": nullable(S())}),
    "buyer": nullable(obj({"name": S(), "phone": nullable(S()), "gstin": nullable(S()), "address": nullable(S())})),
    "placeOfSupply": nullable(S()), "lines": arr(ref("SaleLine")), "totals": ref("SaleTotals"),
    "taxBreakup": arr(obj({"hsnSacCode": nullable(S()), "taxRate": PCT, "taxableAmount": MONEY, "cgst": MONEY, "sgst": MONEY, "igst": MONEY})),
    "amountInWords": S(), "payments": arr(ref("Payment")), "cashier": S(), "footerText": nullable(S()),
    "qrPayload": nullable(S(description="UPI/receipt QR content")),
}, ["invoiceNumber", "invoiceDate", "invoiceType", "seller", "lines", "totals", "taxBreakup"]))
schema("DailySalesReport", obj({"businessDate": DATE, "grossSales": MONEY, "discounts": MONEY, "returns": MONEY,
                                "netSales": MONEY, "taxCollected": MONEY, "orders": I(), "averageOrderValue": MONEY,
                                "byPaymentMethod": {"type": "object", "additionalProperties": MONEY},
                                "byCategory": arr(obj({"category": ref("IdRef"), "netSales": MONEY, "quantity": QTY})),
                                "byHour": arr(obj({"hour": I(minimum=0, maximum=23), "netSales": MONEY, "orders": I()})),
                                "cancelledCount": I(), "cancelledValue": MONEY},
                               ["businessDate", "grossSales", "discounts", "returns", "netSales", "orders", "averageOrderValue"]))
schema("ProductSalesRow", obj({"productVariant": ref("IdRef"), "product": ref("IdRef"), "category": ref("IdRef"),
                               "quantitySold": QTY, "quantityReturned": QTY, "netSales": MONEY, "discount": MONEY,
                               "cogs": nullable(MONEY), "grossProfit": nullable(MONEY), "grossMarginPercent": nullable(PCT),
                               "shareOfSalesPercent": PCT, "rank": I()},
                              ["productVariant", "product", "quantitySold", "netSales", "rank"]))
CUSTOM_STATUS = ["ENQUIRY", "CONFIRMED", "IN_PRODUCTION", "READY", "DELIVERED", "CANCELLED"]
schema("CustomOrderInput", obj({
    "customerId": UUID, "productVariantId": UUID, "title": S(maxLength=150), "flavour": S(), "sizeDescription": S(),
    "weightKg": S(pattern=r"^\d{1,4}(\.\d{1,3})?$"), "tiers": I(minimum=1, maximum=10), "isEggless": B,
    "designNotes": S(), "messageOnItem": S(maxLength=255), "referenceAttachmentId": UUID,
    "fulfilmentType": enum("PICKUP", "DELIVERY"), "dueAt": DT, "deliveryAddress": S(), "quotedPrice": MONEY, "version": I(),
}, ["customerId", "title", "fulfilmentType", "dueAt", "quotedPrice"]))
schema("CustomOrder", obj({
    "id": UUID, "orderNumber": S(), "customer": ref("IdRef"), "customerPhone": nullable(S()), "productVariant": nullable(ref("IdRef")),
    "title": S(), "flavour": nullable(S()), "sizeDescription": nullable(S()), "weightKg": nullable(S()), "tiers": nullable(I()),
    "isEggless": B, "designNotes": nullable(S()), "messageOnItem": nullable(S()), "referenceImageUrl": nullable(S(format="uri")),
    "fulfilmentType": enum("PICKUP", "DELIVERY"), "dueAt": DT, "deliveryAddress": nullable(S()), "quotedPrice": MONEY,
    "advanceAmount": MONEY, "balanceDue": MONEY, "status": enum(*CUSTOM_STATUS), "productionOrderIds": arr(UUID),
    "saleId": nullable(UUID), "cancelReason": nullable(S()), "createdBy": ref("UserRef"), "createdAt": DT, "version": I(),
}, ["id", "orderNumber", "customer", "title", "fulfilmentType", "dueAt", "quotedPrice", "advanceAmount", "balanceDue", "status", "version"]))
schema("ConfirmCustomOrderRequest", obj({"advancePayments": arr(ref("PaymentInput")), "cashSessionId": UUID,
                                         "createProductionOrder": {"type": "boolean", "default": True}, "version": I()}, ["version"]))
schema("CustomOrderStatusRequest", obj({"status": enum("IN_PRODUCTION", "READY"), "note": S(), "version": I()}, ["status", "version"]))
schema("DeliverCustomOrderRequest", obj({"cashSessionId": UUID, "payments": arr(ref("PaymentInput")),
                                         "finalPrice": MONEY, "version": I()}, ["version"],
                                        desc="Creates the final COMPLETED sale, applying the advance"))
schema("CancelCustomOrderRequest", obj({"reason": S(minLength=3), "advanceRefundAmount": MONEY,
                                        "refundMethod": enum("CASH", "UPI", "CARD", "CREDIT_NOTE"), "version": I()}, ["reason", "version"]))

# --- customers
schema("Customer", obj({
    "id": UUID, "code": nullable(S()), "name": S(), "phone": nullable(S()), "email": nullable(S(format="email")),
    "gstin": nullable(S()), "billingAddress": nullable(S()), "birthday": nullable(DATE), "anniversary": nullable(DATE),
    "allowCredit": B, "creditLimit": MONEY, "outstandingBalance": MONEY, "loyaltyPoints": I(), "lifetimeSpend": MONEY,
    "visitCount": I(), "lastPurchaseAt": nullable(DT), "segment": nullable(S()), "marketingConsent": B,
    "favouriteProducts": arr(ref("IdRef")), "notes": nullable(S()), "createdAt": DT,
}, ["id", "name", "allowCredit", "creditLimit", "outstandingBalance", "loyaltyPoints", "lifetimeSpend", "visitCount", "marketingConsent"]))
schema("CustomerInput", obj({"name": S(minLength=1, maxLength=150), "phone": S(pattern=r"^\+?[0-9]{10,15}$"),
                             "email": S(format="email"), "gstin": S(), "billingAddress": S(), "birthday": DATE, "anniversary": DATE,
                             "allowCredit": B, "creditLimit": MONEY, "marketingConsent": B, "notes": S()}, ["name"],
                            desc="allowCredit/creditLimit require permission customers.manage_credit"))
schema("CustomerLedgerEntry", obj({"id": UUID, "date": DT, "transactionType": S(), "debit": MONEY, "credit": MONEY,
                                   "balanceAfter": MONEY, "referenceType": S(), "referenceId": UUID, "referenceNumber": nullable(S()),
                                   "notes": nullable(S())}, ["id", "date", "transactionType", "debit", "credit", "balanceAfter"]))
schema("CollectDueRequest", obj({"payments": arr(ref("PaymentInput"), minItems=1), "cashSessionId": UUID,
                                 "allocateToSaleIds": arr(UUID, description="Default oldest-first")}, ["payments"]))
schema("LoyaltyTransaction", obj({"id": UUID, "transactionType": enum("EARN", "REDEEM", "EXPIRE", "REVERSE", "ADJUST"),
                                  "points": I(), "balanceAfter": I(), "saleId": nullable(UUID), "expiresOn": nullable(DATE),
                                  "reason": nullable(S()), "createdAt": DT}, ["id", "transactionType", "points", "balanceAfter", "createdAt"]))
schema("LoyaltyAdjustRequest", obj({"points": I(description="Signed; non-zero"), "reason": S(minLength=3)}, ["points", "reason"]))
schema("CustomerSegment", obj({"segment": enum("NEW", "REPEAT", "HIGH_VALUE", "INACTIVE", "DISCOUNT_SEEKER", "PRODUCT_PREFERENCE"),
                               "customerCount": I(), "revenueShare": PCT, "avgOrderValue": MONEY, "avgVisitsPerMonth": {"type": "number"},
                               "definition": S(), "topProducts": arr(ref("IdRef"))},
                              ["segment", "customerCount", "revenueShare", "avgOrderValue", "definition"]))
schema("CustomerFeedbackInput", obj({"saleId": UUID, "productVariantId": UUID, "rating": I(minimum=1, maximum=5), "comment": S(),
                                     "channel": enum("IN_STORE", "PHONE", "WHATSAPP", "ONLINE")}, ["rating"]))
schema("CustomerFeedback", obj({"id": UUID, "rating": I(), "comment": nullable(S()), "productVariant": nullable(ref("IdRef")),
                                "saleId": nullable(UUID), "channel": S(), "createdAt": DT}, ["id", "rating", "createdAt"]))

# --- finance
schema("PaymentAccount", obj({"id": UUID, "name": S(), "accountType": enum("CASH", "BANK", "UPI", "CARD_SETTLEMENT", "WALLET"),
                              "isActive": B, "currentBalance": MONEY}, ["id", "name", "accountType", "isActive"]))
schema("PaymentAccountInput", obj({"name": S(), "accountType": enum("CASH", "BANK", "UPI", "CARD_SETTLEMENT", "WALLET"),
                                   "accountDetails": JSONOBJ, "openingBalance": MONEY, "isActive": B}, ["name", "accountType"]))
schema("ExpenseInput", obj({
    "categoryId": UUID, "supplierId": UUID, "description": S(minLength=3, maxLength=500), "amount": MONEY, "taxAmount": MONEY,
    "expenseDate": DATE, "periodStart": DATE, "periodEnd": DATE,
    "paymentMethod": enum("CASH", "BANK_TRANSFER", "UPI", "CARD", "CHEQUE", "UNPAID"), "paymentAccountId": UUID,
    "referenceNumber": S(), "attachmentId": UUID, "isRecurring": B,
}, ["categoryId", "description", "amount", "expenseDate", "paymentMethod"]))
schema("Expense", obj({"id": UUID, "expenseNumber": S(), "category": ref("IdRef"), "supplier": nullable(ref("IdRef")),
                       "description": S(), "amount": MONEY, "taxAmount": MONEY, "totalAmount": MONEY, "expenseDate": DATE,
                       "periodStart": nullable(DATE), "periodEnd": nullable(DATE), "paymentMethod": S(),
                       "paymentAccount": nullable(ref("IdRef")), "referenceNumber": nullable(S()), "attachment": nullable(ref("Attachment")),
                       "status": enum("RECORDED", "APPROVED", "VOIDED"), "createdBy": ref("UserRef"), "createdAt": DT},
                      ["id", "expenseNumber", "category", "description", "amount", "totalAmount", "expenseDate", "status"]))
schema("ProfitAndLoss", obj({
    "period": ref("DateRange"), "basis": enum("OPERATIONAL", desc="Operational summary — not audited financial statements (PRD §5.7)"),
    "grossSales": MONEY, "discounts": MONEY, "returns": MONEY, "netSales": MONEY, "costOfGoodsSold": MONEY,
    "grossProfit": MONEY, "grossMarginPercent": PCT, "wastageCost": MONEY,
    "operatingExpenses": arr(obj({"category": ref("IdRef"), "amount": MONEY})), "totalOperatingExpenses": MONEY,
    "operatingProfit": MONEY, "operatingMarginPercent": PCT, "taxCollected": MONEY,
    "excludedItems": arr(S(), description="What is NOT included (e.g. finance costs, depreciation, income tax), so the number is never mislabelled as net profit"),
    "comparison": nullable(obj({"period": ref("DateRange"), "netSales": MONEY, "grossProfit": MONEY, "operatingProfit": MONEY})),
}, ["period", "basis", "grossSales", "netSales", "costOfGoodsSold", "grossProfit", "totalOperatingExpenses", "operatingProfit", "excludedItems"],
    desc="Net Sales = Gross − Discounts − Returns; Gross Profit = Net Sales − COGS; Operating Profit = Gross Profit − Operating Expenses"))
schema("CashFlow", obj({"period": ref("DateRange"), "openingBalance": MONEY,
                        "inflows": obj({"sales": MONEY, "dueCollections": MONEY, "advances": MONEY, "other": MONEY}),
                        "outflows": obj({"supplierPayments": MONEY, "expenses": MONEY, "refunds": MONEY, "other": MONEY}),
                        "netCashFlow": MONEY, "closingBalance": MONEY,
                        "byAccount": arr(obj({"account": ref("IdRef"), "opening": MONEY, "in": MONEY, "out": MONEY, "closing": MONEY})),
                        "daily": ref("ChartSeries")}, ["period", "openingBalance", "inflows", "outflows", "netCashFlow", "closingBalance"]))
schema("DailyClosing", obj({"id": UUID, "businessDate": DATE, "grossSales": MONEY, "discounts": MONEY, "returnsAmount": MONEY,
                            "netSales": MONEY, "taxCollected": MONEY, "cogs": MONEY, "grossProfit": MONEY, "wastageCost": MONEY,
                            "expensesTotal": MONEY, "operatingProfit": MONEY, "purchasesTotal": MONEY, "orderCount": I(),
                            "paymentBreakdown": {"type": "object", "additionalProperties": MONEY}, "inventoryValue": MONEY,
                            "isLocked": B, "closedBy": nullable(ref("UserRef")), "closedAt": DT},
                           ["id", "businessDate", "netSales", "grossProfit", "operatingProfit", "isLocked", "closedAt"]))
schema("DayCloseRequest", obj({"businessDate": DATE, "force": {"type": "boolean", "description": "Close even with open cash sessions (owner only)"}}, ["businessDate"]))
schema("GstSummary", obj({"period": ref("DateRange"),
                          "outward": arr(obj({"taxRate": PCT, "hsnSacCode": nullable(S()), "taxableValue": MONEY, "cgst": MONEY, "sgst": MONEY, "igst": MONEY, "cess": MONEY})),
                          "creditNotes": obj({"count": I(), "taxableValue": MONEY, "tax": MONEY}),
                          "inward": obj({"taxableValue": MONEY, "tax": MONEY}),
                          "disclaimer": S()}, ["period", "outward"],
                         desc="Helper for the accountant; not a GST return filing"))
schema("ReceivableRow", obj({"customer": ref("IdRef"), "outstanding": MONEY, "creditLimit": MONEY, "oldestDueDate": nullable(DATE),
                             "aging": obj({"d0_30": MONEY, "d31_60": MONEY, "d61plus": MONEY})}, ["customer", "outstanding"]))

# --- dashboard & reports
schema("KpiValue", obj({"value": MONEY, "previous": nullable(MONEY), "changePercent": nullable(PCT),
                        "definition": S(description="Metric definition shown on hover")}, ["value"]))
schema("DashboardOverview", obj({
    "period": ref("DateRange"),
    "kpis": obj({k: ref("KpiValue") for k in [
        "netSales", "grossProfit", "operatingProfit", "averageOrderValue", "inventoryValue", "wastageCost", "purchases",
        "supplierPayables", "customerReceivables", "expiryRiskValue"]} | {"orders": obj({"value": I(), "previous": nullable(I())})}),
    "operatingProfitIsComplete": {"type": "boolean", "description": "False when some expense categories for the period are missing; UI must label accordingly"},
    "alerts": obj({"lowStock": I(), "nearExpiry": I(), "expired": I(), "pendingApprovals": I(), "criticalRecommendations": I()}),
    "generatedAt": DT,
}, ["period", "kpis", "alerts", "generatedAt"]))
schema("TopProductRow", obj({"productVariant": ref("IdRef"), "productName": S(), "quantity": QTY, "netSales": MONEY,
                             "grossProfit": nullable(MONEY), "changePercent": nullable(PCT)}, ["productVariant", "quantity", "netSales"]))
schema("StockAlert", obj({"item": ref("IdRef"), "severity": enum("WARNING", "CRITICAL"), "availableQty": QTY,
                          "reorderPoint": QTY, "daysOfCover": nullable({"type": "number"}), "message": S()},
                         ["item", "severity", "availableQty", "message"]))
schema("ExpiryAlert", obj({"batchId": UUID, "item": ref("IdRef"), "batchNumber": S(), "remainingQty": QTY, "value": MONEY,
                           "expiryDate": nullable(DATE), "expiryState": enum("WARNING", "CRITICAL", "EXPIRED")},
                          ["batchId", "item", "remainingQty", "expiryState"]))
schema("ProfitabilityRow", obj({"productVariant": ref("IdRef"), "category": ref("IdRef"), "quantitySold": QTY, "netSales": MONEY,
                                "discount": MONEY, "materialCost": MONEY, "packagingCost": MONEY, "wastageCost": MONEY,
                                "contribution": MONEY, "contributionPerUnit": MONEY, "contributionMarginPercent": PCT,
                                "marginChangePercent": nullable(PCT), "flag": nullable(enum("LOW_MARGIN", "NEGATIVE_MARGIN", "MARGIN_DECLINING"))},
                               ["productVariant", "quantitySold", "netSales", "contribution", "contributionMarginPercent"]))
schema("ReportExportRequest", obj({"report": enum("SALES_DAILY", "SALES_PRODUCT", "INVENTORY_VALUATION", "STOCK_LEDGER", "PURCHASES",
                                                  "PRODUCTION", "WASTAGE", "PROFITABILITY", "PROFIT_LOSS", "EXPENSES", "GST_SUMMARY", "CUSTOMERS"),
                                   "format": enum("CSV", "XLSX", "PDF"), "filters": JSONOBJ}, ["report", "format"]))
schema("ReportExport", obj({"id": UUID, "report": S(), "format": S(), "status": enum("QUEUED", "RUNNING", "SUCCEEDED", "FAILED"),
                            "downloadUrl": nullable(S(format="uri")), "expiresAt": nullable(DT), "error": nullable(S()), "createdAt": DT},
                           ["id", "report", "format", "status", "createdAt"]))

# --- AI
RECO_TYPES = ["PURCHASE", "PRODUCTION", "EXPIRY_ACTION", "PRICE_REVIEW", "RECIPE_REVIEW", "SUPPLIER_REVIEW", "PROMOTION",
              "NEW_PRODUCT", "WASTAGE_REDUCTION", "ANOMALY", "OTHER"]
RECO_STATUS = ["PENDING", "ACCEPTED", "REJECTED", "IN_PROGRESS", "COMPLETED", "EXPIRED"]
schema("EvidenceItem", obj({"label": S(examples=["Usable stock"]), "value": S(examples=["8 kg"]), "metric": S(),
                            "source": ref("SourceReference")}, ["label", "value"]))
schema("ProposedAction", obj({"type": enum("CREATE_PURCHASE_DRAFT", "CREATE_PRODUCTION_DRAFT", "QUARANTINE_BATCH", "REVIEW_PRICE",
                                           "REVIEW_RECIPE", "INFO_ONLY"),
                              "payload": JSONOBJ, "requiresPermission": S(examples=["purchase.create"])}, ["type"]))
schema("AiRecommendation", obj({
    "id": UUID, "recommendationType": enum(*RECO_TYPES), "title": S(examples=["Butter stock may run out soon"]),
    "description": S(), "priority": enum("CRITICAL", "HIGH", "MEDIUM", "LOW"),
    "confidenceScore": nullable({"type": "number", "minimum": 0, "maximum": 1}),
    "confidenceLabel": enum("LOW", "MEDIUM", "HIGH"), "evidence": arr(ref("EvidenceItem")), "assumptions": arr(S()),
    "proposedAction": nullable(ref("ProposedAction")),
    "estimatedImpact": nullable(obj({"metric": S(), "value": MONEY, "description": S()})),
    "status": enum(*RECO_STATUS), "source": enum("RULE_ENGINE", "FORECAST_JOB", "LLM_ASSISTANT", "ANALYTICS_JOB"),
    "modelVersion": nullable(S()), "validUntil": nullable(DT), "reviewedBy": nullable(ref("UserRef")), "reviewedAt": nullable(DT),
    "reviewNote": nullable(S()), "executedBy": nullable(ref("UserRef")), "executedAt": nullable(DT),
    "executionReference": nullable(obj({"type": S(), "id": UUID, "number": S()})),
    "actualImpact": nullable(JSONOBJ), "createdAt": DT,
    "history": arr(obj({"fromStatus": nullable(S()), "toStatus": S(), "actor": nullable(ref("UserRef")), "note": nullable(S()), "at": DT}),
                   description="Detail view only"),
}, ["id", "recommendationType", "title", "description", "priority", "confidenceLabel", "evidence", "status", "source", "createdAt"]))
schema("ExecuteRecommendationRequest", obj({"payloadOverrides": JSONOBJ, "note": S()},
                                           desc="Creates the DRAFT document described by proposedAction (purchase requisition / production order). "
                                                "Never issues a PO, starts production or changes prices directly."))
schema("ExecuteRecommendationResult", obj({"recommendation": ref("AiRecommendation"),
                                           "createdDocument": obj({"type": enum("PURCHASE_REQUISITION", "PRODUCTION_ORDER", "STOCK_QUARANTINE"),
                                                                   "id": UUID, "number": S(), "status": S()})},
                                          ["recommendation", "createdDocument"]))
schema("AiChatRequest", obj({"message": S(minLength=1, maxLength=2000, examples=["Which products are causing the most wastage?"]),
                             "sessionId": UUID, "context": obj({"period": enum("today", "yesterday", "last_7_days", "last_30_days", "this_month", "last_month", "custom"),
                                                                "from": DATE, "to": DATE, "focus": S()})}, ["message"]))
schema("AiChatAnswer", obj({
    "sessionId": UUID, "messageId": UUID, "answer": S(),
    "insights": arr(obj({"label": S(), "value": S(), "detail": S()})),
    "suggestions": arr(S()), "sourcePeriod": ref("DateRange"), "sources": arr(ref("SourceReference")),
    "toolsUsed": arr(S()), "dataSufficiency": enum("INSUFFICIENT", "LOW", "MEDIUM", "HIGH"),
    "draftActions": arr(ref("ProposedAction"), description="Optional drafts the user can confirm via /ai/recommendations"),
    "disclaimer": nullable(S()),
}, ["sessionId", "messageId", "answer", "sourcePeriod", "sources", "dataSufficiency"],
    desc="All numbers come from tool results (backend calculations), never from the LLM itself."))
schema("AiChatSession", obj({"id": UUID, "title": nullable(S()), "createdAt": DT, "lastMessageAt": nullable(DT)}, ["id", "createdAt"]))
schema("AiChatMessage", obj({"id": UUID, "role": enum("USER", "ASSISTANT"), "content": S(), "structuredAnswer": nullable(ref("AiChatAnswer")),
                             "createdAt": DT}, ["id", "role", "content", "createdAt"]))
schema("AiSummary", obj({"businessDate": DATE, "summaryText": S(), "highlights": arr(obj({"type": enum("POSITIVE", "WARNING", "CRITICAL", "INFO"),
                                                                                         "text": S(), "link": S()})),
                         "metrics": JSONOBJ, "topRecommendations": arr(ref("AiRecommendation")), "generatedAt": DT, "model": S()},
                        ["businessDate", "summaryText", "highlights", "metrics", "generatedAt"]))
schema("ForecastPoint", obj({"date": DATE, "predicted": QTY, "low": nullable(QTY), "high": nullable(QTY), "actual": nullable(QTY)},
                            ["date", "predicted"]))
schema("DemandForecast", obj({
    "productVariant": nullable(ref("IdRef")), "item": nullable(ref("IdRef")), "horizonDays": enum("7", "15", "30"),
    "model": obj({"name": S(), "version": S(), "trainedOn": ref("DateRange")}),
    "dataSufficiency": enum("INSUFFICIENT", "LOW", "MEDIUM", "HIGH"), "historyDays": I(),
    "accuracy": nullable(obj({"mae": {"type": "number"}, "wape": {"type": "number"}, "bias": {"type": "number"}, "evaluatedOn": ref("DateRange")})),
    "points": arr(ref("ForecastPoint")), "total": QTY, "notes": arr(S()),
}, ["horizonDays", "model", "dataSufficiency", "points", "total"]))
schema("StockForecastRow", obj({
    "item": ref("IdRef"), "usableQty": QTY, "reservedQty": QTY, "incomingQty": QTY, "avgDailyUsage": QTY, "forecastDailyUsage": QTY,
    "daysOfCover": nullable({"type": "number"}), "predictedStockoutDate": nullable(DATE), "leadTimeDays": I(),
    "reorderPoint": QTY, "safetyStock": QTY, "suggestedPurchaseQty": QTY, "roundedToPack": QTY, "supplier": nullable(ref("IdRef")),
    "estimatedCost": nullable(MONEY), "confidence": enum("LOW", "MEDIUM", "HIGH"), "assumptions": arr(S()),
}, ["item", "usableQty", "incomingQty", "avgDailyUsage", "reorderPoint", "suggestedPurchaseQty", "confidence"],
    desc="Reorder Point = lead-time demand + safety stock; Suggested = forecast + safety − usable/incoming (timing-aware), rounded to MOQ/pack"))
schema("ProfitAnalysis", obj({
    "period": ref("DateRange"), "comparedTo": ref("DateRange"), "grossMarginPercent": PCT, "previousGrossMarginPercent": PCT,
    "drivers": arr(obj({"driver": enum("PRICE", "INGREDIENT_COST", "WASTAGE", "DISCOUNT", "SALES_MIX", "RECIPE_CHANGE", "PACKAGING"),
                        "impact": MONEY, "explanation": S()})),
    "lowMarginProducts": arr(ref("ProfitabilityRow")), "opportunities": arr(ref("AiRecommendation")), "narrative": nullable(S()),
}, ["period", "comparedTo", "grossMarginPercent", "drivers", "lowMarginProducts"]))
schema("ProductIntelligence", obj({
    "period": ref("DateRange"),
    "products": arr(obj({"productVariant": ref("IdRef"), "quadrant": enum("STAR", "CASH_COW", "PUZZLE", "DOG",
                                                                         desc="Sales volume × contribution margin matrix"),
                         "quantity": QTY, "contributionMarginPercent": PCT, "trendPercent": nullable(PCT), "wastagePercent": nullable(PCT)})),
    "newProductIdeas": arr(ref("NewProductIdea")),
}, ["period", "products"]))
schema("NewProductIdea", obj({"title": S(), "targetCustomer": S(), "ingredients": arr(obj({"item": ref("IdRef"), "inStock": B})),
                              "trialQuantity": QTY, "estimatedCost": MONEY, "suggestedPrice": MONEY, "estimatedContribution": MONEY,
                              "assumptions": arr(S()), "successMeasure": S(), "isHypothesis": {"type": "boolean", "const": True}},
                             ["title", "targetCustomer", "estimatedCost", "suggestedPrice", "assumptions", "successMeasure", "isHypothesis"]))
schema("AiFeedbackInput", obj({"recommendationId": UUID, "chatMessageId": UUID,
                               "feedbackType": enum("HELPFUL", "NOT_HELPFUL", "INCORRECT_DATA", "NOT_RELEVANT", "ALREADY_DONE", "OTHER"),
                               "rating": I(minimum=1, maximum=5), "feedbackText": S(maxLength=2000), "actualImpact": JSONOBJ},
                              ["feedbackType"], desc="Exactly one of recommendationId / chatMessageId"))
schema("AiPerformance", obj({
    "period": ref("DateRange"),
    "forecastAccuracy": arr(obj({"model": S(), "scope": S(), "mae": {"type": "number"}, "wape": {"type": "number"},
                                 "bias": {"type": "number"}, "sampleSize": I()})),
    "recommendations": obj({"total": I(), "accepted": I(), "rejected": I(), "expired": I(), "completed": I(),
                            "acceptanceRatePercent": PCT, "realisedImpact": MONEY, "estimatedImpact": MONEY}),
    "feedback": obj({"helpful": I(), "notHelpful": I(), "incorrectData": I()}),
    "assistant": obj({"questions": I(), "avgLatencyMs": I(), "toolDenials": I(), "insufficientDataAnswers": I()}),
}, ["period", "forecastAccuracy", "recommendations"]))

# --- notifications
NOTIF_EVENTS = ["LOW_STOCK", "STOCKOUT_RISK", "NEAR_EXPIRY", "CRITICAL_EXPIRY", "EXPIRED_STOCK", "PO_PENDING_APPROVAL", "PO_OVERDUE",
                "PRODUCTION_SHORTAGE", "WASTAGE_SPIKE", "COST_VARIANCE", "SALES_DROP", "UNUSUAL_EXPENSE", "MARGIN_DECREASE",
                "SUPPLIER_PAYMENT_DUE", "CUSTOM_ORDER_DUE", "CASH_VARIANCE", "AI_RECOMMENDATION"]
schema("Notification", obj({"id": UUID, "eventType": enum(*NOTIF_EVENTS), "severity": enum("INFO", "WARNING", "CRITICAL"),
                            "title": S(), "body": nullable(S()), "link": nullable(S()), "data": nullable(JSONOBJ),
                            "readAt": nullable(DT), "createdAt": DT}, ["id", "eventType", "severity", "title", "createdAt"]))
schema("NotificationRule", obj({"id": UUID, "eventType": enum(*NOTIF_EVENTS), "isEnabled": B, "thresholds": nullable(JSONOBJ),
                                "severity": enum("INFO", "WARNING", "CRITICAL"), "channels": arr(enum("IN_APP", "EMAIL", "WHATSAPP", "PUSH")),
                                "recipientRoleIds": arr(UUID), "cooldownMinutes": I()},
                               ["id", "eventType", "isEnabled", "severity", "channels", "cooldownMinutes"]))
schema("NotificationRuleInput", obj({"isEnabled": B, "thresholds": JSONOBJ, "severity": enum("INFO", "WARNING", "CRITICAL"),
                                     "channels": arr(enum("IN_APP", "EMAIL", "WHATSAPP", "PUSH")), "recipientRoleIds": arr(UUID),
                                     "cooldownMinutes": I(minimum=0)}))
schema("Health", obj({"status": enum("ok", "degraded", "down"), "version": S(),
                      "checks": obj({"database": S(), "redis": S(), "queue": S(), "storage": S(), "llm": S()})}, ["status"]))

# ----------------------------------------------------------------------------
# parameters & responses
# ----------------------------------------------------------------------------
PARAMS = OrderedDict()


def param(name, p):
    PARAMS[name] = p
    return {"$ref": f"#/components/parameters/{name}"}


P_BRANCH = param("BranchHeader", {"name": "X-Branch-Id", "in": "header", "required": True, "schema": UUID,
                                  "description": "Active branch. Server verifies the user holds a role for this branch (BRANCH_ACCESS_DENIED otherwise)."})
P_IDEM = param("IdempotencyKey", {"name": "Idempotency-Key", "in": "header", "required": True,
                                  "schema": S(minLength=16, maxLength=100),
                                  "description": "Client-generated UUID per user action. Same key + same body within 24 h returns the original response; "
                                                 "same key + different body returns 422 IDEMPOTENCY_KEY_REUSED; concurrent duplicate returns 409 IDEMPOTENCY_IN_PROGRESS."})
P_PAGE = param("Page", {"name": "page", "in": "query", "schema": I(minimum=1, default=1)})
P_SIZE = param("PageSize", {"name": "pageSize", "in": "query", "schema": I(minimum=1, maximum=200, default=25)})
P_SORT = param("Sort", {"name": "sort", "in": "query", "schema": S(examples=["-createdAt"]),
                        "description": "Comma-separated fields; prefix with - for descending. Allowed fields are listed per endpoint in x-sortable."})
P_Q = param("Search", {"name": "q", "in": "query", "schema": S(maxLength=100), "description": "Free-text search"})
P_FROM = param("DateFrom", {"name": "from", "in": "query", "schema": DATE, "description": "Inclusive business date (branch timezone)"})
P_TO = param("DateTo", {"name": "to", "in": "query", "schema": DATE, "description": "Inclusive business date (branch timezone)"})
P_COMPARE = param("Compare", {"name": "compare", "in": "query", "schema": enum("none", "previous_period", "same_period_last_year"),
                              "description": "Include comparison values"})
P_GRAN = param("Granularity", {"name": "granularity", "in": "query", "schema": enum("hour", "day", "week", "month")})
P_LIMIT = param("TopN", {"name": "limit", "in": "query", "schema": I(minimum=1, maximum=100, default=10)})
P_CATEGORY = param("CategoryFilter", {"name": "categoryId", "in": "query", "schema": UUID})
P_ITEMTYPE = param("ItemTypeFilter", {"name": "itemType", "in": "query", "schema": enum(*ITEM_TYPES)})
P_ITEM = param("ItemFilter", {"name": "itemId", "in": "query", "schema": UUID})
P_STATUS = lambda *vals: {"name": "status", "in": "query", "schema": {"type": "array", "items": enum(*vals)},
                          "style": "form", "explode": False, "description": "One or more statuses (comma-separated)"}
P_ACTIVE = param("ActiveFilter", {"name": "isActive", "in": "query", "schema": B})
P_SUPPLIER = param("SupplierFilter", {"name": "supplierId", "in": "query", "schema": UUID})
P_CUSTOMER = param("CustomerFilter", {"name": "customerId", "in": "query", "schema": UUID})
P_VARIANT = param("VariantFilter", {"name": "productVariantId", "in": "query", "schema": UUID})
P_DATE = param("BusinessDate", {"name": "date", "in": "query", "schema": DATE, "description": "Defaults to current business date"})

LIST_PARAMS = [P_PAGE, P_SIZE, P_SORT]
RANGE = [P_FROM, P_TO]

RESPONSES = OrderedDict()
ERR_DESC = {
    "400": ("BadRequest", "Validation failed (VALIDATION_ERROR) — `details` lists field errors"),
    "401": ("Unauthorized", "Not authenticated or access token expired (UNAUTHENTICATED / TOKEN_EXPIRED)"),
    "403": ("Forbidden", "Missing permission or branch access (FORBIDDEN / BRANCH_ACCESS_DENIED)"),
    "404": ("NotFound", "Resource not found in the caller's branch scope (NOT_FOUND)"),
    "409": ("Conflict", "State conflict: VERSION_CONFLICT, INVALID_STATE_TRANSITION, DUPLICATE, IDEMPOTENCY_IN_PROGRESS, CASH_SESSION_ALREADY_OPEN"),
    "422": ("BusinessRuleViolation", "Business rule rejected the request, e.g. INSUFFICIENT_STOCK, BATCH_EXPIRED, CREDIT_LIMIT_EXCEEDED, PERIOD_LOCKED, IDEMPOTENCY_KEY_REUSED"),
    "429": ("TooManyRequests", "Rate limit exceeded (RATE_LIMITED). See Retry-After header."),
    "503": ("ServiceUnavailable", "Dependency unavailable (AI_PROVIDER_UNAVAILABLE)"),
}
for code, (name, desc) in ERR_DESC.items():
    r = {"description": desc, "content": {"application/json": {"schema": ref("ErrorResponse")}}}
    if code == "429":
        r["headers"] = {"Retry-After": {"schema": I(), "description": "Seconds"}}
    RESPONSES[name] = r

EXAMPLES = {
    "InsufficientStock": {"summary": "Two cashiers selling the last unit", "value": {
        "success": False, "message": "Insufficient inventory", "errorCode": "INSUFFICIENT_STOCK",
        "details": [{"field": "lines[0].quantity", "code": "INSUFFICIENT_STOCK", "message": "Only 0.0000 pcs available",
                     "context": {"productVariantId": "0193a4f2-7c1e-7d3a-9b2f-3c4d5e6f7a8b", "requested": "1.0000", "available": "0.0000"}}],
        "requestId": "req_01JE4"}},
    "SaleCreated": {"summary": "Completed sale", "value": {
        "success": True, "message": "Sale created successfully",
        "data": {"id": "0193a4f2-7c1e-7d3a-9b2f-3c4d5e6f7a8b", "invoiceNumber": "MAIN/INV/2026-27/00001", "status": "COMPLETED",
                 "paymentStatus": "PAID", "channel": "COUNTER", "customer": None, "saleDate": "2026-12-02T05:41:10.120Z",
                 "businessDate": "2026-12-02", "itemCount": 2, "grandTotal": "520.00", "paidAmount": "520.00", "dueAmount": "0.00",
                 "createdBy": {"id": "0193a4f2-0000-7000-8000-0000000000c1", "name": "Asha (Cashier)"},
                 "lines": [
                     {"id": "0193a4f2-0000-7000-8000-0000000000d1", "lineNo": 1, "productVariantId": "0193a4f2-0000-7000-8000-000000000101",
                      "productName": "Black Forest Cake", "variantName": "500 g", "hsnSacCode": "1905", "quantity": "1.0000", "unitSymbol": "pcs",
                      "unitPrice": "450.00", "discountAmount": "0.00", "taxableAmount": "381.36", "taxRate": "18.00", "cgstAmount": "34.32",
                      "sgstAmount": "34.32", "igstAmount": "0.00", "taxAmount": "68.64", "lineTotal": "450.00", "refundedQuantity": "0.0000"},
                     {"id": "0193a4f2-0000-7000-8000-0000000000d2", "lineNo": 2, "productVariantId": "0193a4f2-0000-7000-8000-000000000102",
                      "productName": "Butter Cookies", "variantName": "Loose (per kg)", "hsnSacCode": "1905", "quantity": "0.5000", "unitSymbol": "kg",
                      "unitPrice": "140.00", "discountAmount": "0.00", "taxableAmount": "66.67", "taxRate": "5.00", "cgstAmount": "1.67",
                      "sgstAmount": "1.66", "igstAmount": "0.00", "taxAmount": "3.33", "lineTotal": "70.00", "refundedQuantity": "0.0000"}],
                 "totals": {"subtotal": "520.00", "itemDiscountTotal": "0.00", "billDiscountAmount": "0.00", "taxableAmount": "448.03",
                            "cgstAmount": "35.99", "sgstAmount": "35.98", "igstAmount": "0.00", "cessAmount": "0.00", "taxAmount": "71.97",
                            "roundOff": "0.00", "grandTotal": "520.00"},
                 "payments": [{"id": "0193a4f2-0000-7000-8000-0000000000e1", "method": "UPI", "direction": "IN", "amount": "520.00",
                               "referenceNumber": "433812345678", "status": "SUCCESS", "paidAt": "2026-12-02T05:41:10.120Z",
                               "receivedBy": {"id": "0193a4f2-0000-7000-8000-0000000000c1", "name": "Asha (Cashier)"}}],
                 "refunds": [], "refundedAmount": "0.00", "loyaltyPointsEarned": 0, "loyaltyPointsRedeemed": 0, "version": 1}}},
    "ChatAnswer": {"summary": "Wastage question (illustrative values)", "value": {
        "success": True, "data": {
            "sessionId": "0193a4f2-0000-7000-8000-000000000001", "messageId": "0193a4f2-0000-7000-8000-000000000002",
            "answer": "Chocolate Pastry has the highest recorded wastage cost in the last 30 days.",
            "insights": [{"label": "Chocolate Pastry", "value": "₹1,250.00", "detail": "Production exceeded recorded demand on 9 of 30 days"}],
            "suggestions": ["Review next production batch size (−10%) and compare wastage next week."],
            "sourcePeriod": {"from": "2026-11-02", "to": "2026-12-01"},
            "sources": [{"metric": "wastage_cost", "toolName": "get_wastage_report", "period": {"from": "2026-11-02", "to": "2026-12-01"},
                         "report": "/reports/wastage?from=2026-11-02&to=2026-12-01"}],
            "toolsUsed": ["get_wastage_report", "get_demand_forecast"], "dataSufficiency": "MEDIUM", "draftActions": []}}},
}


def std_errors(extra=()):
    codes = ["400", "401", "403"] + list(extra)
    return {c: {"$ref": f"#/components/responses/{ERR_DESC[c][0]}"} for c in codes}


# ----------------------------------------------------------------------------
# operation builder
# ----------------------------------------------------------------------------
TAGS = OrderedDict()


def tag(name, desc):
    TAGS[name] = desc


def op(method, path, tg, summary, perm, req=None, res=None, *, paged=False, params=None, idem=False, errors=(),
       phase=1, desc=None, status=None, branch=True, auth=True, res_desc=None, op_id=None, sortable=None,
       content_types=None, req_example=None, res_examples=None, req_content=None):
    path_params = re.findall(r"{(\w+)}", path)
    plist = [{"name": p, "in": "path", "required": True, "schema": UUID if p.endswith("Id") or p == "id" else S()} for p in path_params]
    if branch:
        plist.append(P_BRANCH)
    if idem:
        plist.append(P_IDEM)
    if paged:
        plist += LIST_PARAMS
    plist += params or []
    o = OrderedDict()
    o["tags"] = [tg]
    o["summary"] = summary
    o["operationId"] = op_id or make_op_id(method, path)
    d = desc or ""
    if perm:
        d = (d + "\n\n" if d else "") + f"**Permission:** `{perm}`"
    if idem:
        d += "\n\n**Idempotent:** requires `Idempotency-Key`."
    o["description"] = d.strip()
    if plist:
        o["parameters"] = plist
    if req_content:
        o["requestBody"] = {"required": True, "content": req_content}
    elif req is not None:
        rb = {"required": True, "content": {"application/json": {"schema": req}}}
        if req_example:
            rb["content"]["application/json"]["example"] = req_example
        o["requestBody"] = rb
    code = str(status or (201 if method == "post" and res is not None and summary.lower().startswith(("create", "open", "record", "add", "upload", "start a"))
                          else 200))
    if res is None:
        resp = {code if code != "200" else "204": {"description": res_desc or "No content"}}
    else:
        content = {"application/json": {"schema": envelope(res, paged)}}
        if res_examples:
            content["application/json"]["examples"] = {k: {"$ref": f"#/components/examples/{k}"} for k in res_examples}
        for ct, sch in (content_types or {}).items():
            content[ct] = {"schema": sch}
        resp = {code: {"description": res_desc or "Success", "content": content}}
    errs = list(errors)
    if path_params and "404" not in errs:
        errs.append("404")
    if method in ("post", "put", "patch", "delete") and "409" not in errs and (idem or path_params):
        errs.append("409")
    resp.update(std_errors(errs) if auth else {k: v for k, v in std_errors(errs).items() if k not in ("401", "403")})
    resp["429"] = {"$ref": "#/components/responses/TooManyRequests"}
    o["responses"] = resp
    if not auth:
        o["security"] = []
    if perm:
        o["x-permission"] = perm
    o["x-phase"] = phase
    if sortable:
        o["x-sortable"] = sortable
    PATHS.setdefault(path, OrderedDict())[method] = o
    return o


_used_ids = set()


def make_op_id(method, path):
    parts = [p for p in path.strip("/").split("/") if p]
    words = []
    for p in parts:
        if p.startswith("{"):
            words.append("By" + p[1:-1][0].upper() + p[1:-1][1:])
        else:
            words.append("".join(w.capitalize() for w in re.split(r"[-_]", p)))
    verb = {"get": "get", "post": "post", "put": "put", "patch": "update", "delete": "delete"}[method]
    oid = verb + "".join(words)
    n, base = 2, oid
    while oid in _used_ids:
        oid = f"{base}{n}"
        n += 1
    _used_ids.add(oid)
    return oid


# ============================================================================
# ENDPOINTS
# ============================================================================
tag("System", "Health and metadata")
op("get", "/health", "System", "Health check", None, res=ref("Health"), branch=False, auth=False, phase=1,
   desc="Liveness/readiness for Docker & Nginx. Detailed checks only from internal network.")

# ---------------- Auth
schema("AuthTokens", obj({"accessToken": S(), "refreshToken": S(), "accessExpiresAt": DT, "refreshExpiresAt": DT},
                         ["accessToken", "refreshToken", "accessExpiresAt", "refreshExpiresAt"],
                         desc="Returned only to native clients (X-Client-Type: mobile). Browsers receive cookies instead."))
schema("LoginResult", obj({"user": ref("CurrentUser"), "tokens": nullable(ref("AuthTokens"))}, ["user", "tokens"]))
schema("RefreshRequest", obj({"refreshToken": S(description="Mobile clients only; browsers send the sb_rt cookie")}))
P_CLIENT = param("ClientType", {"name": "X-Client-Type", "in": "header", "schema": enum("web", "mobile"),
                               "description": "`mobile` = token mode: tokens are returned in the body and must be sent as `Authorization: Bearer`. Default `web` = cookie mode."})
tag("Auth", "Login, sessions and current user (PRD §9.2).\n\n"
            "**Web (cookie mode):** `sb_at` access JWT (15 min, HttpOnly, Secure, SameSite=Strict, Path=/api) and `sb_rt` refresh token "
            "(7 days, Path=/api/v1/auth). State-changing requests send `X-CSRF-Token` matching the non-HttpOnly `sb_csrf` cookie.\n\n"
            "**Mobile (token mode, Flutter app):** send `X-Client-Type: mobile` on login/refresh. Tokens come back in `tokens`; send "
            "`Authorization: Bearer <accessToken>` on every call (no CSRF header needed). Store the refresh token only in "
            "Keychain/Keystore (flutter_secure_storage). Refresh rotation and reuse detection are identical in both modes.")
op("post", "/auth/login", "Auth", "Login", None, req=ref("LoginRequest"), res=ref("LoginResult"), branch=False, auth=False,
   errors=("422",), status=200, params=[P_CLIENT],
   desc="Web: sets `sb_at`, `sb_rt` and `sb_csrf` cookies and returns `tokens: null`. Mobile: returns tokens in the body and sets no cookies. "
        "5 failed attempts lock the account for 15 min (ACCOUNT_LOCKED). Rate-limited per IP and login.",
   res_desc="Logged in")
op("post", "/auth/pin-login", "Auth", "Quick POS user switch with PIN", "pos.access", req=ref("PinLoginRequest"), res=ref("LoginResult"),
   branch=True, auth=True, status=200, params=[P_CLIENT],
   desc="Allowed only from a session that already has `pos.access`; switches the active cashier on a shared counter. The target user must also hold `pos.access` in the branch.")
op("post", "/auth/logout", "Auth", "Logout", None, branch=False, res_desc="Session revoked, cookies cleared",
   desc="Revokes the refresh-token family and clears cookies (web) / invalidates the bearer session (mobile).")
op("post", "/auth/refresh", "Auth", "Refresh session", None, req=ref("RefreshRequest"), res=ref("LoginResult"), branch=False, auth=False,
   status=200, params=[P_CLIENT],
   desc="Rotates the refresh token (reuse of an old token revokes the whole family). Web reads the `sb_rt` cookie; mobile sends `refreshToken` in the body.")
op("get", "/auth/me", "Auth", "Current user", None, res=ref("CurrentUser"), branch=False,
   desc="Returns roles and effective permissions; the SPA uses `permissions` to build menus (backend still enforces).")
op("post", "/auth/change-password", "Auth", "Change own password", None, req=ref("ChangePasswordRequest"), branch=False, errors=("422",),
   desc="Revokes all other sessions.")

# ---------------- Users / roles / branches / settings
tag("Users & Roles", "User administration and RBAC (PRD §3, §9.2)")
op("get", "/users", "Users & Roles", "List users", "users.view", res=arr(ref("User")), paged=True,
   params=[P_Q, P_ACTIVE, {"name": "roleId", "in": "query", "schema": UUID}], sortable=["name", "createdAt", "lastLoginAt"])
op("post", "/users", "Users & Roles", "Create user", "users.manage", req=ref("CreateUserRequest"), res=ref("User"), errors=("409",))
op("get", "/users/{id}", "Users & Roles", "Get user", "users.view", res=ref("User"))
op("patch", "/users/{id}", "Users & Roles", "Update user", "users.manage", req=ref("UpdateUserRequest"), res=ref("User"),
   desc="Deactivating a user revokes all their sessions.")
op("put", "/users/{id}/roles", "Users & Roles", "Replace user's branch roles", "users.manage", req=ref("SetUserRolesRequest"), res=ref("User"),
   desc="Audited. An owner cannot remove their own OWNER role.")
op("post", "/users/{id}/reset-password", "Users & Roles", "Reset user password", "users.manage",
   req=obj({"newPassword": S(format="password", minLength=10), "mustChange": B}, ["newPassword"]))
op("get", "/roles", "Users & Roles", "List roles", "roles.view", res=arr(ref("Role")))
op("post", "/roles", "Users & Roles", "Create role", "roles.manage", req=ref("CreateRoleRequest"), res=ref("Role"), errors=("409",))
op("get", "/roles/{id}", "Users & Roles", "Get role", "roles.view", res=ref("Role"))
op("patch", "/roles/{id}", "Users & Roles", "Update role", "roles.manage", req=ref("UpdateRoleRequest"), res=ref("Role"))
op("delete", "/roles/{id}", "Users & Roles", "Delete custom role", "roles.manage", desc="System roles and roles still assigned cannot be deleted (CONFLICT).")
op("put", "/roles/{id}/permissions", "Users & Roles", "Replace role permissions", "roles.manage", req=ref("SetRolePermissionsRequest"), res=ref("Role"),
   desc="Audited (permission change).")
op("get", "/permissions", "Users & Roles", "List permissions", "roles.view", res=arr(ref("Permission")), branch=False)

tag("Settings", "Branches, business configuration, units, taxes, payment accounts")
op("get", "/branches", "Settings", "List branches", None, res=arr(ref("Branch")), branch=False,
   desc="Returns branches the caller can access (owners: all).")
op("post", "/branches", "Settings", "Create branch", "branches.manage", req=ref("BranchInput"), res=ref("Branch"), branch=False, errors=("409",), phase=7)
op("get", "/branches/{id}", "Settings", "Get branch", None, res=ref("Branch"), branch=False)
op("patch", "/branches/{id}", "Settings", "Update branch", "branches.manage", req=ref("BranchInput"), res=ref("Branch"), branch=False)
op("get", "/settings", "Settings", "Get effective settings", "settings.view", res=arr(ref("SettingEntry")),
   desc="Branch values override global defaults. Keys include `expiry.warningDays`, `expiry.criticalDays`, `pos.maxDiscountPercent`, `pos.cancelWindow`, "
        "`refund.approvalThreshold`, `loyalty.earnPer100`, `loyalty.pointValue`, `invoice.footer`, `ai.dailySummaryTime`.")
op("patch", "/settings", "Settings", "Update settings", "settings.manage", req=ref("UpdateSettingsRequest"), res=arr(ref("SettingEntry")))
op("get", "/units", "Settings", "List units", None, res=arr(ref("Unit")), branch=False)
op("post", "/units", "Settings", "Create unit", "settings.manage", req=ref("UnitInput"), res=ref("Unit"), branch=False, errors=("409",))
op("get", "/unit-conversions", "Settings", "List unit conversions", None, res=arr(ref("UnitConversion")), branch=False, params=[P_ITEM])
op("post", "/unit-conversions", "Settings", "Create unit conversion", "settings.manage", req=ref("UnitConversionInput"), res=ref("UnitConversion"),
   branch=False, errors=("409", "422"), desc="Universal conversions must stay within one unit type. MASS↔VOLUME requires itemId (density).")
op("get", "/tax-categories", "Settings", "List tax categories", None, res=arr(ref("TaxCategory")), branch=False)
op("post", "/tax-categories", "Settings", "Create tax category", "settings.manage", req=ref("TaxCategoryInput"), res=ref("TaxCategory"), branch=False)
op("patch", "/tax-categories/{id}", "Settings", "Update tax category", "settings.manage", req=ref("TaxCategoryInput"), res=ref("TaxCategory"), branch=False,
   desc="Rate changes should be done by end-dating and creating a new category to keep invoices reproducible.")
op("get", "/payment-accounts", "Settings", "List payment accounts", "finance.view", res=arr(ref("PaymentAccount")))
op("post", "/payment-accounts", "Settings", "Create payment account", "finance.manage", req=ref("PaymentAccountInput"), res=ref("PaymentAccount"))
op("patch", "/payment-accounts/{id}", "Settings", "Update payment account", "finance.manage", req=ref("PaymentAccountInput"), res=ref("PaymentAccount"))

tag("Files", "Uploads to S3-compatible storage")
op("post", "/attachments", "Files", "Upload attachment", None, res=ref("Attachment"), errors=("422",),
   req_content={"multipart/form-data": {"schema": obj({"file": S(format="binary"),
                                                       "purpose": enum("PRODUCT_IMAGE", "INVOICE", "EXPENSE_RECEIPT", "CUSTOM_ORDER_REFERENCE", "WASTAGE_PHOTO")},
                                                      ["file", "purpose"])}},
   desc="Max 10 MB. Allowed: image/jpeg, image/png, image/webp, application/pdf (magic-byte checked). Malware scan async; INFECTED files are never served (FILE_REJECTED).")
op("get", "/attachments/{id}", "Files", "Get attachment (signed URL)", None, res=ref("Attachment"))

tag("Audit", "Audit trail (PRD §15.1)")
op("get", "/audit-logs", "Audit", "Search audit logs", "audit.view", res=arr(ref("AuditLog")), paged=True,
   params=RANGE + [{"name": "entityType", "in": "query", "schema": S()}, {"name": "entityId", "in": "query", "schema": UUID},
                   {"name": "userId", "in": "query", "schema": UUID}, {"name": "action", "in": "query", "schema": S()}])

# ---------------- Catalog
tag("Catalog", "Categories, products, variants, pricing (PRD §4, §9.4)")
op("get", "/categories", "Catalog", "List categories", None, res=arr(ref("Category")),
   params=[{"name": "scope", "in": "query", "schema": enum("PRODUCT", "ITEM", "EXPENSE")}, P_ACTIVE], branch=False)
op("post", "/categories", "Catalog", "Create category", "catalog.manage", req=ref("CategoryInput"), res=ref("Category"), branch=False, errors=("409",))
op("patch", "/categories/{id}", "Catalog", "Update category", "catalog.manage", req=ref("CategoryInput"), res=ref("Category"), branch=False)
op("delete", "/categories/{id}", "Catalog", "Deactivate category", "catalog.manage", branch=False, desc="Soft delete; fails if active products remain.")
op("get", "/products", "Catalog", "List products", "catalog.view", res=arr(ref("Product")), paged=True,
   params=[P_Q, P_CATEGORY, P_ACTIVE, {"name": "productType", "in": "query", "schema": enum(*PRODUCT_TYPES)},
           {"name": "isSellable", "in": "query", "schema": B}], sortable=["name", "createdAt"])
op("post", "/products", "Catalog", "Create product", "catalog.manage", req=ref("ProductInput"), res=ref("Product"), errors=("409",),
   desc="May include initial variants. For PURCHASED/MANUFACTURED products with inventory, the server creates the linked FINISHED_GOOD item when `itemId` is omitted.")
op("get", "/products/{id}", "Catalog", "Get product", "catalog.view", res=ref("Product"))
op("patch", "/products/{id}", "Catalog", "Update product", "catalog.manage", req=ref("ProductInput"), res=ref("Product"))
op("delete", "/products/{id}", "Catalog", "Deactivate product", "catalog.manage", desc="Soft delete (PRD: deactivate). Historical sales remain intact.")
op("get", "/products/{id}/variants", "Catalog", "List variants", "catalog.view", res=arr(ref("ProductVariant")))
op("post", "/products/{id}/variants", "Catalog", "Create variant", "catalog.manage", req=ref("ProductVariantInput"), res=ref("ProductVariant"), errors=("409",))
op("patch", "/variants/{id}", "Catalog", "Update variant", "catalog.manage", req=ref("ProductVariantInput"), res=ref("ProductVariant"),
   desc="Price cannot be changed here; use POST /variants/{id}/price so the change is reasoned and audited.")
op("post", "/variants/{id}/price", "Catalog", "Change selling price", "catalog.price_change", req=ref("PriceChangeRequest"), res=ref("ProductVariant"),
   status=200, desc="Writes variant_price_history and audit log. May reference the AI recommendation that suggested it.")
op("get", "/variants/{id}/price-history", "Catalog", "Variant price history", "catalog.view", res=arr(ref("PriceHistoryEntry")))
op("get", "/variants/lookup", "Catalog", "Lookup variant by barcode/SKU", "pos.access", res=ref("PosCatalogEntry"),
   params=[{"name": "code", "in": "query", "required": True, "schema": S()}], errors=("404",), desc="P95 < 300 ms target.")

tag("Items", "Stockable item master: raw materials, packaging, semi-finished and finished goods")
op("get", "/items", "Items", "List items", "inventory.view", res=arr(ref("Item")), paged=True,
   params=[P_Q, P_ITEMTYPE, P_CATEGORY, P_ACTIVE, {"name": "include", "in": "query", "schema": enum("stock", "settings", "stock,settings")}],
   sortable=["name", "sku", "createdAt"])
op("post", "/items", "Items", "Create item", "inventory.manage_items", req=ref("ItemInput"), res=ref("Item"), errors=("409",))
op("get", "/items/{id}", "Items", "Get item", "inventory.view", res=ref("Item"))
op("patch", "/items/{id}", "Items", "Update item", "inventory.manage_items", req=ref("ItemInput"), res=ref("Item"),
   desc="Base unit cannot change once stock movements exist (CONFLICT).")
op("delete", "/items/{id}", "Items", "Deactivate item", "inventory.manage_items", desc="Soft delete; fails if stock on hand > 0 or used by an active recipe.")
op("put", "/items/{id}/branch-settings", "Items", "Set reorder settings for active branch", "inventory.manage_items",
   req=ref("ItemBranchSettings"), res=ref("ItemBranchSettings"))
op("get", "/items/{id}/suppliers", "Items", "Suppliers offering this item", "purchase.view", res=arr(obj({"supplier": ref("IdRef"), "supplierItem": ref("SupplierItem")})))

# ---------------- POS & Sales
tag("POS", "Counter operations: catalog, cash sessions (PRD §5.2)")
op("get", "/pos/catalog", "POS", "POS catalog with live availability", "pos.access", res=arr(ref("PosCatalogEntry")),
   params=[P_CATEGORY, P_Q, {"name": "updatedSince", "in": "query", "schema": DT, "description": "Delta sync for the POS cache"}],
   desc="Sellable, active variants only. Cached in Redis; `availableQty` invalidated on stock movement.")
op("get", "/cash-sessions", "POS", "List cash sessions", "pos.sessions_view", res=arr(ref("CashSession")), paged=True,
   params=RANGE + [P_STATUS("OPEN", "CLOSED"), {"name": "registerCode", "in": "query", "schema": S()}])
op("post", "/cash-sessions", "POS", "Open cash session", "pos.access", req=ref("OpenCashSessionRequest"), res=ref("CashSession"), idem=True,
   errors=("409",), desc="One OPEN session per register (CASH_SESSION_ALREADY_OPEN).")
op("get", "/cash-sessions/current", "POS", "Current open session for register", "pos.access", res=ref("CashSession"),
   params=[{"name": "registerCode", "in": "query", "required": True, "schema": S()}], errors=("404",))
op("get", "/cash-sessions/{id}", "POS", "Get cash session", "pos.access", res=ref("CashSession"))
op("post", "/cash-sessions/{id}/movements", "POS", "Record cash pay-in / pay-out", "pos.cash_movement", req=ref("CashMovementInput"),
   res=ref("CashSession"), idem=True, status=201)
op("post", "/cash-sessions/{id}/close", "POS", "Close cash session", "pos.access", req=ref("CloseCashSessionRequest"), res=ref("CashSession"),
   idem=True, status=200, desc="Computes expected cash and variance; variance above threshold raises CASH_VARIANCE notification. Held bills must be resolved first.")

tag("Sales", "Sales, payments, refunds, invoices (PRD §9.5, §10.3)")
op("post", "/sales/quote", "Sales", "Price a cart (no save)", "pos.access", req=ref("SaleQuoteRequest"), res=ref("SaleQuote"), status=200,
   desc="Server-side tax, discount, rounding and loyalty calculation so the POS never computes money itself. Includes stock warnings.")
op("post", "/sales", "Sales", "Create sale", "sales.create", req=ref("CreateSaleRequest"), res=ref("Sale"), idem=True,
   errors=("409", "422"), res_examples=["SaleCreated"],
   desc="`action=COMPLETE`: validates the cart, locks stock, allocates batches FEFO, writes payments and the ledger, and assigns the invoice number, all in one transaction. "
        "`action=HOLD`: parks the bill and reserves stock (no invoice number).\n\n"
        "Rules: only active and sellable variants. Expired or quarantined batches are never allocated. Discounts above `pos.maxDiscountPercent` require `sales.discount_override`. "
        "CREDIT payments require a customer with `allowCredit` within `creditLimit`. The sum of payments must equal the grand total (or the remainder is CREDIT). A cash session is required for CASH.",
   req_example={"action": "COMPLETE", "cashSessionId": "0193a4f2-0000-7000-8000-0000000000aa",
                "lines": [{"productVariantId": "0193a4f2-0000-7000-8000-000000000101", "quantity": "1.0000"},
                          {"productVariantId": "0193a4f2-0000-7000-8000-000000000102", "quantity": "0.5000"}],
                "payments": [{"method": "UPI", "amount": "520.00", "referenceNumber": "433812345678"}],
                "expectedGrandTotal": "520.00"})
PATHS["/sales"]["post"]["responses"]["422"] = {"description": ERR_DESC["422"][1], "content": {"application/json": {
    "schema": ref("ErrorResponse"), "examples": {"InsufficientStock": {"$ref": "#/components/examples/InsufficientStock"}}}}}
op("get", "/sales", "Sales", "List sales", "sales.view", res=arr(ref("SaleSummary")), paged=True,
   params=RANGE + [P_Q, P_CUSTOMER, P_STATUS(*SALE_STATUS), {"name": "paymentStatus", "in": "query", "schema": enum(*PAY_STATUS)},
                   {"name": "cashSessionId", "in": "query", "schema": UUID}, {"name": "createdBy", "in": "query", "schema": UUID}],
   sortable=["saleDate", "grandTotal", "invoiceNumber"], desc="Cashiers see only their own sales unless they have `sales.view_all`.")
op("get", "/sales/{id}", "Sales", "Get sale", "sales.view", res=ref("Sale"))
op("post", "/sales/{id}/complete", "Sales", "Complete a held sale", "sales.create", req=ref("CompleteHeldSaleRequest"), res=ref("Sale"), idem=True,
   errors=("422",), status=200)
op("post", "/sales/{id}/discard", "Sales", "Discard a held sale", "sales.create", req=ref("ReasonRequest"), status=204,
   desc="Releases reservations. Only for HELD sales (never COMPLETED).")
op("post", "/sales/{id}/payments", "Sales", "Add payment to sale", "sales.collect_payment", req=ref("AddPaymentRequest"), res=ref("Sale"),
   idem=True, errors=("422",), status=201)
op("post", "/sales/{id}/refunds", "Sales", "Process refund", "sales.refund", req=ref("RefundRequest"), res=ref("Refund"), idem=True, errors=("422",),
   status=201, desc="Creates a credit note. Above `refund.approvalThreshold` the refund stays PENDING_APPROVAL. Restocks RESALEABLE lines only; UNSAFE lines create wastage. Never deletes the original sale.")
op("post", "/sales/{id}/cancel", "Sales", "Cancel sale", "sales.cancel", req=ref("CancelSaleRequest"), res=ref("Sale"), idem=True, errors=("422",),
   status=200, desc="Allowed within `pos.cancelWindow` (default: same business day). Writes SALE_REVERSAL ledger rows and refund payments; the invoice number is kept (status CANCELLED) for GST continuity.")
op("get", "/sales/{id}/invoice", "Sales", "Invoice data (JSON or PDF)", "sales.view", res=ref("Invoice"),
   params=[{"name": "format", "in": "query", "schema": enum("json", "pdf", "escpos"), "description": "escpos returns base64 ESC/POS bytes for 58/80 mm thermal printers"},
           {"name": "paperWidth", "in": "query", "schema": enum("58mm", "80mm", "A4")}],
   content_types={"application/pdf": S(format="binary")})
op("get", "/refunds", "Sales", "List refunds", "sales.view", res=arr(ref("Refund")), paged=True,
   params=RANGE + [P_STATUS("PENDING_APPROVAL", "APPROVED", "COMPLETED", "REJECTED")])
op("post", "/refunds/{id}/approve", "Sales", "Approve refund", "sales.refund_approve", req=ref("ApprovalRequest"), res=ref("Refund"), idem=True,
   status=200, desc="Approver must differ from requester (SELF_APPROVAL_NOT_ALLOWED).")
op("post", "/refunds/{id}/reject", "Sales", "Reject refund", "sales.refund_approve", req=ref("RejectRequest"), res=ref("Refund"), status=200)
op("get", "/sales/reports/daily", "Sales", "Daily sales report", "reports.sales", res=ref("DailySalesReport"), params=[P_DATE])
op("get", "/sales/reports/product-wise", "Sales", "Product-wise sales", "reports.sales", res=arr(ref("ProductSalesRow")), paged=True,
   params=RANGE + [P_CATEGORY], sortable=["netSales", "quantitySold", "grossProfit"],
   desc="COGS/profit columns are null unless caller has `finance.view_costs`.")
op("get", "/sales/reports/hourly", "Sales", "Hourly sales pattern", "reports.sales",
   res=arr(obj({"weekday": I(minimum=0, maximum=6), "hour": I(), "avgNetSales": MONEY, "avgOrders": {"type": "number"}})), params=RANGE)

tag("Custom Orders", "Custom cake and advance orders (PRD §4.3)")
op("get", "/custom-orders", "Custom Orders", "List custom orders", "custom_orders.view", res=arr(ref("CustomOrder")), paged=True,
   params=RANGE + [P_STATUS(*CUSTOM_STATUS), P_CUSTOMER, P_Q,
                   {"name": "dueFrom", "in": "query", "schema": DT}, {"name": "dueTo", "in": "query", "schema": DT}], sortable=["dueAt", "createdAt"])
op("post", "/custom-orders", "Custom Orders", "Create custom order (enquiry)", "custom_orders.manage", req=ref("CustomOrderInput"), res=ref("CustomOrder"),
   idem=True, status=201)
op("get", "/custom-orders/{id}", "Custom Orders", "Get custom order", "custom_orders.view", res=ref("CustomOrder"))
op("patch", "/custom-orders/{id}", "Custom Orders", "Update custom order", "custom_orders.manage", req=ref("CustomOrderInput"), res=ref("CustomOrder"),
   desc="Only before IN_PRODUCTION; later changes require cancel and re-create.")
op("post", "/custom-orders/{id}/confirm", "Custom Orders", "Confirm with advance", "custom_orders.manage", req=ref("ConfirmCustomOrderRequest"),
   res=ref("CustomOrder"), idem=True, errors=("422",), status=200, desc="Records advance payments (customer advance ledger) and optionally creates a DRAFT production order.")
op("post", "/custom-orders/{id}/status", "Custom Orders", "Update production status", "custom_orders.manage", req=ref("CustomOrderStatusRequest"),
   res=ref("CustomOrder"), status=200)
op("post", "/custom-orders/{id}/deliver", "Custom Orders", "Deliver and invoice", "sales.create", req=ref("DeliverCustomOrderRequest"), res=ref("Sale"),
   idem=True, errors=("422",), status=201)
op("post", "/custom-orders/{id}/cancel", "Custom Orders", "Cancel custom order", "custom_orders.cancel", req=ref("CancelCustomOrderRequest"),
   res=ref("CustomOrder"), idem=True, status=200)

# ---------------- Inventory
tag("Inventory", "Stock overview, batches, ledger, adjustments, counts (PRD §5.3, §9.6)")
op("get", "/inventory/overview", "Inventory", "Stock overview", "inventory.view", res=ref("InventoryOverview"))
op("get", "/inventory/items", "Inventory", "Inventory listing", "inventory.view", res=arr(ref("InventoryItemRow")), paged=True,
   params=[P_Q, P_ITEMTYPE, P_CATEGORY, {"name": "stockStatus", "in": "query", "schema": enum("OK", "LOW", "OUT_OF_STOCK", "OVERSTOCK")}],
   sortable=["name", "availableQty", "stockValue", "nearestExpiry"])
op("get", "/inventory/batches", "Inventory", "Batch listing", "inventory.view", res=arr(ref("InventoryBatch")), paged=True,
   params=[P_ITEM, P_ITEMTYPE, P_STATUS(*BATCH_STATUS), P_SUPPLIER, {"name": "expiringBefore", "in": "query", "schema": DATE}, P_Q],
   sortable=["expiryDate", "receivedAt", "remainingQty"])
op("get", "/inventory/batches/{id}", "Inventory", "Batch details", "inventory.view",
   res={"allOf": [ref("InventoryBatch"), obj({"transactions": arr(ref("InventoryTransaction")), "reservations": arr(ref("StockReservation"))})]})
op("get", "/inventory/transactions", "Inventory", "Stock ledger", "inventory.view", res=arr(ref("InventoryTransaction")), paged=True,
   params=RANGE + [P_ITEM, {"name": "batchId", "in": "query", "schema": UUID},
                   {"name": "transactionType", "in": "query", "schema": {"type": "array", "items": enum(*TXN_TYPES)}, "style": "form", "explode": False},
                   {"name": "referenceType", "in": "query", "schema": S()}, {"name": "referenceId", "in": "query", "schema": UUID}],
   sortable=["createdAt"], desc="Read-only. The ledger is immutable.")
op("post", "/inventory/opening-stock", "Inventory", "Record opening stock", "inventory.opening_stock", req=ref("OpeningStockInput"),
   res=arr(ref("InventoryBatch")), idem=True, status=201, desc="Go-live only; disabled after the first daily closing unless owner re-enables.")
op("get", "/inventory/adjustments", "Inventory", "List stock adjustments", "inventory.view", res=arr(ref("StockAdjustment")), paged=True,
   params=RANGE + [P_STATUS("DRAFT", "PENDING_APPROVAL", "APPROVED", "POSTED", "REJECTED", "CANCELLED")])
op("post", "/inventory/adjustments", "Inventory", "Create stock adjustment", "inventory.adjust", req=ref("StockAdjustmentInput"),
   res=ref("StockAdjustment"), idem=True, errors=("422",), status=201,
   desc="Posts immediately when the value is under the `inventory.adjustmentApprovalThreshold` setting and the user holds `inventory.adjust_approve`. Otherwise it waits for approval (PRD: increase or decrease with reason and approval).")
op("get", "/inventory/adjustments/{id}", "Inventory", "Get stock adjustment", "inventory.view", res=ref("StockAdjustment"))
op("post", "/inventory/adjustments/{id}/approve", "Inventory", "Approve & post adjustment", "inventory.adjust_approve", req=ref("ApprovalRequest"),
   res=ref("StockAdjustment"), idem=True, errors=("422",), status=200)
op("post", "/inventory/adjustments/{id}/reject", "Inventory", "Reject adjustment", "inventory.adjust_approve", req=ref("RejectRequest"),
   res=ref("StockAdjustment"), status=200)
op("get", "/inventory/counts", "Inventory", "List stock counts", "inventory.view", res=arr(ref("StockCount")), paged=True, params=RANGE)
op("post", "/inventory/counts", "Inventory", "Start stock count", "inventory.count", req=ref("StockCountInput"), res=ref("StockCount"), status=201,
   desc="Snapshots system quantities at start.")
op("get", "/inventory/counts/{id}", "Inventory", "Get stock count", "inventory.view", res=ref("StockCount"))
op("put", "/inventory/counts/{id}/lines", "Inventory", "Enter counted quantities", "inventory.count", req=ref("StockCountLinesInput"), res=ref("StockCount"))
op("post", "/inventory/counts/{id}/submit", "Inventory", "Submit count for approval", "inventory.count", res=ref("StockCount"), status=200)
op("post", "/inventory/counts/{id}/approve", "Inventory", "Approve & post count variances", "inventory.adjust_approve", req=ref("ApprovalRequest"),
   res=ref("StockCount"), idem=True, status=200, desc="Writes COUNT_VARIANCE ledger rows.")
op("get", "/inventory/reservations", "Inventory", "Active reservations", "inventory.view", res=arr(ref("StockReservation")), paged=True,
   params=[P_ITEM, P_STATUS("ACTIVE", "CONSUMED", "RELEASED", "EXPIRED")])
op("get", "/inventory/low-stock", "Inventory", "Low-stock items", "inventory.view", res=arr(ref("LowStockRow")),
   params=[P_ITEMTYPE], desc="available + incoming ≤ reorder point.")
op("get", "/inventory/valuation", "Inventory", "Inventory valuation", "inventory.valuation", res=ref("InventoryValuation"),
   params=[P_ITEMTYPE, {"name": "asOf", "in": "query", "schema": DATE, "description": "Historical valuation rebuilt from the ledger"}])
op("post", "/inventory/transfers", "Inventory", "Create stock transfer", "inventory.transfer", req=ref("StockTransferInput"), res=ref("StockTransfer"),
   idem=True, phase=7, status=201, desc="**Future (multi-branch).**")
op("get", "/inventory/transfers", "Inventory", "List stock transfers", "inventory.view", res=arr(ref("StockTransfer")), paged=True, phase=7)

tag("Expiry & Wastage", "Expiry monitoring, quarantine, disposal, wastage (PRD §5.4, §9.6)")
op("get", "/expiry/overview", "Expiry & Wastage", "Expiry summary", "inventory.view", res=ref("ExpiryOverview"))
op("get", "/expiry/upcoming", "Expiry & Wastage", "Upcoming expiry", "inventory.view", res=arr(ref("InventoryBatch")), paged=True,
   params=[{"name": "withinDays", "in": "query", "schema": I(minimum=0, maximum=90, default=3)}, P_ITEMTYPE,
           {"name": "state", "in": "query", "schema": enum("WARNING", "CRITICAL")}], sortable=["expiryDate", "value"])
op("get", "/expiry/expired", "Expiry & Wastage", "Expired stock", "inventory.view", res=arr(ref("InventoryBatch")), paged=True, params=[P_ITEMTYPE])
op("get", "/expiry/risk-analysis", "Expiry & Wastage", "Expiry risk analysis", "inventory.view", res=arr(ref("ExpiryRiskRow")),
   params=[{"name": "horizonDays", "in": "query", "schema": I(minimum=1, maximum=30, default=7)}, P_ITEMTYPE],
   desc="Ranked by risk value. Suggestions never include selling or using expired, unsafe or quarantined goods.")
op("post", "/expiry/quarantine", "Expiry & Wastage", "Quarantine batch", "inventory.quarantine", req=ref("QuarantineRequest"), res=ref("InventoryBatch"),
   idem=True, status=200, desc="Blocks the batch from sale and production immediately; releases conflicting reservations.")
op("post", "/expiry/release", "Expiry & Wastage", "Release batch from quarantine", "inventory.quarantine_release", req=ref("ReleaseQuarantineRequest"),
   res=ref("InventoryBatch"), idem=True, errors=("422",), status=200, desc="Not allowed for expired batches (BATCH_EXPIRED).")
op("post", "/expiry/dispose", "Expiry & Wastage", "Record disposal", "inventory.dispose", req=ref("DisposeRequest"), res=ref("WastageRecord"),
   idem=True, status=201, desc="Creates a wastage record and a WASTAGE ledger row.")
op("get", "/wastage", "Expiry & Wastage", "List wastage records", "wastage.view", res=arr(ref("WastageRecord")), paged=True,
   params=RANGE + [P_ITEM, {"name": "reason", "in": "query", "schema": enum(*WASTE_REASONS)},
                   {"name": "stage", "in": "query", "schema": enum("STORAGE", "PRODUCTION", "DISPLAY", "RETURN")}], sortable=["wastageDate", "totalCost"])
op("post", "/wastage", "Expiry & Wastage", "Record wastage", "wastage.record", req=ref("WastageInput"), res=ref("WastageRecord"), idem=True,
   errors=("422",), status=201, desc="Above `wastage.approvalThreshold` the record is created as PENDING_APPROVAL (no stock posted) unless the recorder holds `wastage.approve`; see POST /wastage/{id}/approve.")
op("post", "/wastage/{id}/approve", "Expiry & Wastage", "Approve pending wastage", "wastage.approve", req=ref("ApprovalRequest"),
   res=ref("WastageRecord"), idem=True, errors=("422",), status=200,
   desc="Posts the WASTAGE ledger row for a record held as PENDING_APPROVAL because its value exceeded `wastage.approvalThreshold`. Approver must differ from the recorder (SOD-1).")
op("post", "/wastage/{id}/reject", "Expiry & Wastage", "Reject pending wastage", "wastage.approve", req=ref("RejectRequest"),
   res=ref("WastageRecord"), status=200, desc="No stock movement is posted; the recorder is notified.")
op("get", "/wastage/report", "Expiry & Wastage", "Wastage report", "wastage.view", res=ref("WastageReport"), params=RANGE + [P_CATEGORY])

# ---------------- Purchase
tag("Suppliers", "Supplier master, items and performance (PRD §5.5, §9.7)")
op("get", "/suppliers", "Suppliers", "List suppliers", "purchase.view", res=arr(ref("Supplier")), paged=True, params=[P_Q, P_ACTIVE],
   sortable=["name", "outstandingBalance"])
op("post", "/suppliers", "Suppliers", "Create supplier", "suppliers.manage", req=ref("SupplierInput"), res=ref("Supplier"), errors=("409",))
op("get", "/suppliers/{id}", "Suppliers", "Get supplier", "purchase.view", res=ref("Supplier"))
op("patch", "/suppliers/{id}", "Suppliers", "Update supplier", "suppliers.manage", req=ref("SupplierInput"), res=ref("Supplier"))
op("get", "/suppliers/{id}/items", "Suppliers", "Supplier price list", "purchase.view", res=arr(ref("SupplierItem")))
op("put", "/suppliers/{id}/items", "Suppliers", "Replace supplier price list", "suppliers.manage",
   req=obj({"items": arr(ref("SupplierItemInput"))}, ["items"]), res=arr(ref("SupplierItem")), desc="Price changes are written to supplier_price_history.")
op("get", "/suppliers/{id}/ledger", "Suppliers", "Supplier statement", "purchase.payables_view", res=arr(ref("SupplierLedgerEntry")), paged=True, params=RANGE)
op("get", "/suppliers/{id}/performance", "Suppliers", "Supplier delivery & price performance", "purchase.view", res=ref("SupplierPerformance"), params=RANGE)

tag("Purchase", "Requisitions, purchase orders, GRN, returns, supplier payments (PRD §9.7, §10.1)")
op("get", "/purchase/requisitions", "Purchase", "List requisitions", "purchase.view", res=arr(ref("PurchaseRequisition")), paged=True,
   params=RANGE + [P_STATUS(*REQ_STATUS), {"name": "source", "in": "query", "schema": enum("MANUAL", "AI_RECOMMENDATION", "LOW_STOCK_RULE", "PRODUCTION_SHORTAGE")}])
op("post", "/purchase/requisitions", "Purchase", "Create requisition", "purchase.requisition", req=ref("PurchaseRequisitionInput"),
   res=ref("PurchaseRequisition"), idem=True, status=201)
op("get", "/purchase/requisitions/{id}", "Purchase", "Get requisition", "purchase.view", res=ref("PurchaseRequisition"))
op("post", "/purchase/requisitions/{id}/submit", "Purchase", "Submit requisition", "purchase.requisition", res=ref("PurchaseRequisition"), status=200)
op("post", "/purchase/requisitions/{id}/approve", "Purchase", "Approve requisition", "purchase.approve", req=ref("ApprovalRequest"),
   res=ref("PurchaseRequisition"), status=200)
op("post", "/purchase/requisitions/{id}/reject", "Purchase", "Reject requisition", "purchase.approve", req=ref("RejectRequest"),
   res=ref("PurchaseRequisition"), status=200)
op("post", "/purchase/requisitions/{id}/convert", "Purchase", "Convert to purchase orders", "purchase.create", req=ref("ConvertRequisitionRequest"),
   res=arr(ref("PurchaseOrder")), idem=True, status=201)
op("get", "/purchase/orders", "Purchase", "List purchase orders", "purchase.view", res=arr(ref("PurchaseOrder")), paged=True,
   params=RANGE + [P_STATUS(*PO_STATUS), P_SUPPLIER, P_Q, {"name": "overdue", "in": "query", "schema": B}], sortable=["orderDate", "expectedDate", "grandTotal"])
op("post", "/purchase/orders", "Purchase", "Create purchase order", "purchase.create", req=ref("PurchaseOrderInput"), res=ref("PurchaseOrder"),
   idem=True, errors=("422",), status=201, desc="Created as DRAFT. Units must be convertible to the item base unit (UNIT_CONVERSION_NOT_FOUND).")
op("get", "/purchase/orders/{id}", "Purchase", "Purchase order details", "purchase.view", res=ref("PurchaseOrder"))
op("patch", "/purchase/orders/{id}", "Purchase", "Update draft purchase order", "purchase.create", req=ref("PurchaseOrderInput"), res=ref("PurchaseOrder"),
   desc="DRAFT only; requires `version`.")
op("post", "/purchase/orders/{id}/submit", "Purchase", "Submit for approval", "purchase.create", res=ref("PurchaseOrder"), status=200)
op("post", "/purchase/orders/{id}/approve", "Purchase", "Approve purchase", "purchase.approve", req=ref("ApprovalRequest"), res=ref("PurchaseOrder"),
   status=200, desc="Approver must differ from creator unless OWNER. Above `purchase.ownerApprovalLimit` requires OWNER.")
op("post", "/purchase/orders/{id}/reject", "Purchase", "Reject purchase", "purchase.approve", req=ref("RejectRequest"), res=ref("PurchaseOrder"), status=200)
op("post", "/purchase/orders/{id}/send", "Purchase", "Mark as sent to supplier", "purchase.create",
   req=obj({"channel": enum("MANUAL", "EMAIL", "WHATSAPP"), "note": S()}), res=ref("PurchaseOrder"), status=200,
   desc="Phase 2 records the send manually; email/WhatsApp dispatch comes later.")
op("post", "/purchase/orders/{id}/cancel", "Purchase", "Cancel purchase order", "purchase.cancel", req=ref("ReasonRequest"), res=ref("PurchaseOrder"), status=200)
op("post", "/purchase/orders/{id}/close", "Purchase", "Close short", "purchase.approve", req=ref("ReasonRequest"), res=ref("PurchaseOrder"), status=200)
op("post", "/purchase/orders/{id}/receive", "Purchase", "Receive goods / GRN", "purchase.receive", req=ref("ReceiveGoodsRequest"), res=ref("Grn"),
   idem=True, errors=("422",), status=201,
   desc="Supports partial receipt and rejected quantities. Creates one inventory batch per accepted line, writes PURCHASE_RECEIPT ledger rows, updates weighted-average cost, "
        "PO received quantities and status, supplier price history and payable. Over-receipt beyond `purchase.overReceiptTolerancePercent` fails with RECEIPT_EXCEEDS_ORDER. "
        "A duplicate supplier invoice number for the same supplier fails with DUPLICATE_SUPPLIER_INVOICE.")
op("post", "/purchase/orders/{id}/return", "Purchase", "Supplier return", "purchase.return", req=ref("PurchaseReturnInput"), res=ref("PurchaseReturn"),
   idem=True, errors=("422",), status=201, desc="Returns from specific batches (including quarantined/expired ones). Creates a credit note against the payable.")
op("get", "/purchase/grns", "Purchase", "List GRNs", "purchase.view", res=arr(ref("Grn")), paged=True,
   params=RANGE + [P_SUPPLIER, {"name": "paymentStatus", "in": "query", "schema": enum("UNPAID", "PARTIAL", "PAID")}])
op("post", "/purchase/grns", "Purchase", "Direct receipt without PO", "purchase.receive_without_po", req=ref("DirectGrnRequest"), res=ref("Grn"),
   idem=True, errors=("422",), status=201)
op("get", "/purchase/grns/{id}", "Purchase", "GRN details", "purchase.view", res=ref("Grn"))
op("get", "/purchase/returns", "Purchase", "List supplier returns", "purchase.view", res=arr(ref("PurchaseReturn")), paged=True, params=RANGE + [P_SUPPLIER])
op("get", "/purchase/supplier-payments", "Purchase", "List supplier payments", "purchase.payables_view", res=arr(ref("SupplierPayment")), paged=True,
   params=RANGE + [P_SUPPLIER])
op("post", "/purchase/supplier-payments", "Purchase", "Record supplier payment", "purchase.pay", req=ref("SupplierPaymentInput"),
   res=ref("SupplierPayment"), idem=True, errors=("422",), status=201, desc="Records the payment only; the system never moves money itself (PRD §2.5).")
op("post", "/purchase/supplier-payments/{id}/void", "Purchase", "Void supplier payment", "purchase.pay_void", req=ref("ReasonRequest"),
   res=ref("SupplierPayment"), status=200)
op("get", "/purchase/payables", "Purchase", "Outstanding payables & aging", "purchase.payables_view", res=arr(ref("PayableRow")))
op("get", "/purchase/price-history", "Purchase", "Supplier price history", "purchase.view", res=arr(ref("SupplierPricePoint")), paged=True,
   params=RANGE + [P_ITEM, P_SUPPLIER])
op("get", "/purchase/reports", "Purchase", "Purchase analytics", "reports.purchase", res=ref("PurchaseReport"), params=RANGE + [P_SUPPLIER, P_CATEGORY])

# ---------------- Recipes & production
tag("Recipes", "Versioned recipes and costing (PRD §5.6, §9.8)")
op("get", "/recipes", "Recipes", "List recipes", "recipes.view", res=arr(ref("Recipe")), paged=True,
   params=[P_Q, P_ACTIVE, {"name": "recipeKind", "in": "query", "schema": enum("BATCH", "ON_DEMAND")}])
op("post", "/recipes", "Recipes", "Create recipe", "recipes.manage", req=ref("RecipeInput"), res=ref("Recipe"), errors=("409",))
op("get", "/recipes/{id}", "Recipes", "Get recipe", "recipes.view", res=ref("Recipe"))
op("patch", "/recipes/{id}", "Recipes", "Rename / activate / deactivate recipe", "recipes.manage",
   req=obj({"name": S(), "isActive": B}), res=ref("Recipe"))
op("get", "/recipes/{id}/versions", "Recipes", "List recipe versions", "recipes.view", res=arr(ref("RecipeVersion")))
op("post", "/recipes/{id}/versions", "Recipes", "Create recipe version", "recipes.manage", req=ref("RecipeVersionInput"), res=ref("RecipeVersion"),
   errors=("422",), desc="Recipes are never edited in place. A change creates a new version (PRD §5.6). Units must convert to the ingredient base unit.")
op("get", "/recipes/{id}/versions/{versionId}", "Recipes", "Get recipe version", "recipes.view", res=ref("RecipeVersion"))
op("post", "/recipes/{id}/versions/{versionId}/activate", "Recipes", "Activate version", "recipes.approve", req=ref("ApprovalRequest"),
   res=ref("RecipeVersion"), status=200, desc="Archives the previous ACTIVE version, snapshots standard cost, audited.")
op("get", "/recipes/{id}/cost", "Recipes", "Calculate recipe cost", "recipes.view_cost", res=ref("RecipeCost"),
   params=[{"name": "versionId", "in": "query", "schema": UUID, "description": "Default: current version"},
           {"name": "quantity", "in": "query", "schema": QTY, "description": "Default: expected yield"},
           {"name": "costBasis", "in": "query", "schema": enum("WEIGHTED_AVERAGE", "LATEST_PURCHASE", "SNAPSHOT")}])

tag("Production", "Production planning, orders and batches (PRD §9.8, §10.2)")
op("get", "/production/orders", "Production", "List production orders", "production.view", res=arr(ref("ProductionOrder")), paged=True,
   params=RANGE + [P_STATUS(*PROD_ORDER_STATUS), P_Q], sortable=["plannedDate", "createdAt"])
op("post", "/production/orders", "Production", "Create production order", "production.plan", req=ref("ProductionOrderInput"), res=ref("ProductionOrder"),
   idem=True, errors=("422",), status=201, desc="recipeVersion must be ACTIVE (RECIPE_NOT_ACTIVE).")
op("get", "/production/orders/{id}", "Production", "Get production order", "production.view", res=ref("ProductionOrder"))
op("patch", "/production/orders/{id}", "Production", "Update draft production order", "production.plan", req=ref("ProductionOrderInput"), res=ref("ProductionOrder"))
op("post", "/production/orders/{id}/check-availability", "Production", "Check ingredient availability (FEFO)", "production.view",
   res=ref("AvailabilityCheck"), status=200, desc="Excludes expired and quarantined batches and reserved quantities.")
op("post", "/production/orders/{id}/submit", "Production", "Submit for approval", "production.plan", res=ref("ProductionOrder"), status=200)
op("post", "/production/orders/{id}/approve", "Production", "Approve production", "production.approve", req=ref("ApprovalRequest"),
   res=ref("ProductionOrder"), errors=("422",), status=200, desc="Reserves ingredients (item-level reservations).")
op("post", "/production/orders/{id}/start", "Production", "Start production", "production.execute", req=ref("StartProductionRequest"),
   res=ref("ProductionBatch"), idem=True, errors=("422",), status=201, desc="Creates a production batch (IN_PROGRESS).")
op("post", "/production/orders/{id}/complete", "Production", "Complete production", "production.execute", req=ref("CompleteProductionRequest"),
   res=ref("ProductionBatch"), idem=True, errors=("422",), status=200,
   desc="In one transaction: consumes ingredients FEFO across multiple batches (rejecting expired or quarantined ones), records actual consumption, output and wastage, "
        "creates the finished or semi-finished batch with its expiry, computes actual cost and unit cost, and releases reservations. Variances feed reports and notifications.")
op("post", "/production/orders/{id}/cancel", "Production", "Cancel production order", "production.approve", req=ref("ReasonRequest"),
   res=ref("ProductionOrder"), status=200)
op("get", "/production/batches", "Production", "List production batches", "production.view", res=arr(ref("ProductionBatch")), paged=True,
   params=RANGE + [P_STATUS("PLANNED", "IN_PROGRESS", "COMPLETED", "CANCELLED", "REVERSED"), P_ITEM])
op("get", "/production/batches/{id}", "Production", "Get production batch", "production.view", res=ref("ProductionBatch"))
op("post", "/production/batches/{id}/reverse", "Production", "Reverse completed batch", "production.reverse", req=ref("ReasonRequest"),
   res=ref("ProductionBatch"), idem=True, errors=("422",), status=200,
   desc="Only if the output batch is still fully unsold/unused. Writes PRODUCTION_REVERSAL rows.")
op("get", "/production/forecast", "Production", "Production forecast / suggested plan", "production.view", res=ref("ProductionPlanSuggestion"),
   params=[P_DATE, P_CATEGORY])
op("get", "/production/reports/variance", "Production", "Yield & cost variance report", "reports.production", res=arr(ref("ProductionVarianceRow")), params=RANGE)

# ---------------- Customers
tag("Customers", "Profiles, history, credit, loyalty, segments (PRD §5.8, §9.9)")
op("get", "/customers", "Customers", "List customers", "customers.view", res=arr(ref("Customer")), paged=True,
   params=[P_Q, {"name": "segment", "in": "query", "schema": S()}, {"name": "hasDue", "in": "query", "schema": B}],
   sortable=["name", "lifetimeSpend", "lastPurchaseAt", "outstandingBalance"])
op("post", "/customers", "Customers", "Create customer", "customers.manage", req=ref("CustomerInput"), res=ref("Customer"), errors=("409",),
   desc="Phone is unique (DUPLICATE). Cashiers can create with name+phone at POS.")
op("get", "/customers/lookup", "Customers", "Find customer by phone", "pos.access", res=ref("Customer"),
   params=[{"name": "phone", "in": "query", "required": True, "schema": S()}], errors=("404",))
op("get", "/customers/segments", "Customers", "Customer segments", "customers.insights", res=arr(ref("CustomerSegment")), params=RANGE)
op("get", "/customers/{id}", "Customers", "Get customer", "customers.view", res=ref("Customer"))
op("patch", "/customers/{id}", "Customers", "Update customer", "customers.manage", req=ref("CustomerInput"), res=ref("Customer"))
op("get", "/customers/{id}/history", "Customers", "Customer purchase history", "customers.view", res=arr(ref("SaleSummary")), paged=True, params=RANGE)
op("get", "/customers/{id}/ledger", "Customers", "Customer account statement", "customers.credit_view", res=arr(ref("CustomerLedgerEntry")), paged=True, params=RANGE)
op("post", "/customers/{id}/payments", "Customers", "Collect outstanding dues", "sales.collect_payment", req=ref("CollectDueRequest"),
   res=ref("Customer"), idem=True, errors=("422",), status=201)
op("get", "/customers/{id}/loyalty", "Customers", "Loyalty transactions", "customers.view", res=arr(ref("LoyaltyTransaction")), paged=True)
op("post", "/customers/{id}/loyalty/adjust", "Customers", "Adjust loyalty points", "customers.loyalty_adjust", req=ref("LoyaltyAdjustRequest"),
   res=ref("LoyaltyTransaction"), idem=True, status=201)
op("get", "/customers/{id}/feedback", "Customers", "List customer feedback", "customers.view", res=arr(ref("CustomerFeedback")))
op("post", "/customers/{id}/feedback", "Customers", "Record feedback", "customers.manage", req=ref("CustomerFeedbackInput"), res=ref("CustomerFeedback"), status=201)

# ---------------- Finance
tag("Finance", "Expenses, P&L, cash flow, day close (PRD §5.7, §9.9)")
op("get", "/expenses", "Finance", "List expenses", "finance.view", res=arr(ref("Expense")), paged=True,
   params=RANGE + [P_CATEGORY, P_Q, P_STATUS("RECORDED", "APPROVED", "VOIDED")], sortable=["expenseDate", "totalAmount"])
op("post", "/expenses", "Finance", "Create expense", "finance.expense_create", req=ref("ExpenseInput"), res=ref("Expense"), idem=True, errors=("422",),
   status=201, desc="Category must have scope EXPENSE. Back-dating into a locked day fails (PERIOD_LOCKED).")
op("get", "/expenses/{id}", "Finance", "Get expense", "finance.view", res=ref("Expense"))
op("patch", "/expenses/{id}", "Finance", "Update expense", "finance.expense_create", req=ref("ExpenseInput"), res=ref("Expense"),
   desc="Only RECORDED status and unlocked periods; audited.")
op("post", "/expenses/{id}/void", "Finance", "Void expense", "finance.expense_void", req=ref("ReasonRequest"), res=ref("Expense"), status=200)
op("get", "/finance/profit-loss", "Finance", "P&L report", "finance.reports", res=ref("ProfitAndLoss"), params=RANGE + [P_COMPARE],
   desc="Operational P&L. It is never labelled net profit unless all expenses, taxes and finance costs are included (PRD §5.1).")
op("get", "/finance/cash-flow", "Finance", "Cash flow", "finance.reports", res=ref("CashFlow"), params=RANGE)
op("get", "/finance/receivables", "Finance", "Customer receivables & aging", "finance.view", res=arr(ref("ReceivableRow")))
op("get", "/finance/gst-summary", "Finance", "GST summary helper", "finance.reports", res=ref("GstSummary"), params=RANGE)
op("get", "/finance/day-closings", "Finance", "List day closings", "finance.view", res=arr(ref("DailyClosing")), paged=True, params=RANGE)
op("post", "/finance/day-close", "Finance", "Close business day", "finance.day_close", req=ref("DayCloseRequest"), res=ref("DailyClosing"),
   idem=True, errors=("409", "422"), status=201,
   desc="Requires all cash sessions closed (unless force + owner). Snapshots KPIs, locks the day, and triggers the AI daily summary job.")
op("post", "/finance/day-closings/{id}/reopen", "Finance", "Reopen a closed day", "finance.day_reopen", req=ref("ReasonRequest"), res=ref("DailyClosing"),
   status=200, desc="Owner only; audited.")

# ---------------- Dashboard & reports
tag("Dashboard", "Owner dashboard (PRD §5.1, §9.3)")
DASH = RANGE + [P_CATEGORY, P_COMPARE]
op("get", "/dashboard/overview", "Dashboard", "KPI summary", "dashboard.view", res=ref("DashboardOverview"), params=DASH,
   desc="P95 < 2 s for standard ranges (served from daily_item_sales / daily_closings + today's live delta).")
op("get", "/dashboard/sales-trend", "Dashboard", "Sales chart", "dashboard.view", res=ref("ChartSeries"), params=DASH + [P_GRAN])
op("get", "/dashboard/profit-trend", "Dashboard", "Profit trend", "dashboard.financials", res=ref("ChartSeries"), params=DASH + [P_GRAN],
   desc="Series: netSales, cogs, grossProfit, expenses, operatingProfit")
op("get", "/dashboard/top-products", "Dashboard", "Top products", "dashboard.view", res=arr(ref("TopProductRow")),
   params=DASH + [P_LIMIT, {"name": "order", "in": "query", "schema": enum("top", "bottom")}, {"name": "metric", "in": "query", "schema": enum("netSales", "quantity", "grossProfit")}])
op("get", "/dashboard/category-revenue", "Dashboard", "Revenue by category", "dashboard.view",
   res=arr(obj({"category": ref("IdRef"), "netSales": MONEY, "sharePercent": PCT})), params=DASH)
op("get", "/dashboard/hourly-sales", "Dashboard", "Hourly sales", "dashboard.view", res=ref("ChartSeries"), params=RANGE)
op("get", "/dashboard/payment-methods", "Dashboard", "Payment method split", "dashboard.view",
   res=arr(obj({"method": enum(*PAY_METHODS), "amount": MONEY, "count": I(), "sharePercent": PCT})), params=RANGE)
op("get", "/dashboard/stock-alerts", "Dashboard", "Stock alerts", "dashboard.view", res=arr(ref("StockAlert")), params=[P_LIMIT])
op("get", "/dashboard/expiry-alerts", "Dashboard", "Expiry alerts", "dashboard.view", res=arr(ref("ExpiryAlert")), params=[P_LIMIT])
op("get", "/dashboard/wastage", "Dashboard", "Wastage summary", "dashboard.view", res=ref("WastageReport"), params=RANGE)
op("get", "/dashboard/ai-summary", "Dashboard", "AI daily summary", "ai.view", res=ref("AiSummary"), params=[P_DATE], errors=("404",),
   desc="Returns the summary generated after the last day close. 404 if not generated yet.")

tag("Reports", "Cross-module reports and exports (PRD §13.1)")
op("get", "/reports/product-profitability", "Reports", "Product contribution & margin", "reports.profitability", res=arr(ref("ProfitabilityRow")),
   paged=True, params=RANGE + [P_CATEGORY, {"name": "flag", "in": "query", "schema": enum("LOW_MARGIN", "NEGATIVE_MARGIN", "MARGIN_DECLINING")}],
   sortable=["contribution", "contributionMarginPercent", "netSales"], phase=4)
op("post", "/reports/exports", "Reports", "Request report export", "reports.export", req=ref("ReportExportRequest"), res=ref("ReportExport"),
   status=202, desc="Heavy reports run asynchronously (BullMQ). Poll GET /reports/exports/{id} or wait for a notification.")
op("get", "/reports/exports/{id}", "Reports", "Get export status", "reports.export", res=ref("ReportExport"))

# ---------------- AI
tag("AI", "AI assistant, recommendations, forecasts and analysis (PRD §6, §7, §9.10). The LLM only calls allow-listed tools, and each tool re-checks the user's permission and branch. Numbers always come from backend calculations.")
op("post", "/ai/chat", "AI", "Ask AI assistant", "ai.chat", req=ref("AiChatRequest"), res=ref("AiChatAnswer"), errors=("422", "503"), phase=5, status=200,
   res_examples=["ChatAnswer"], content_types={"text/event-stream": S(description="SSE stream when `Accept: text/event-stream`: events `token`, `tool_call`, `answer` (final AiChatAnswer JSON), `error`")},
   desc="Rate-limited per user. Tool calls are logged to ai_tool_invocations. If data is insufficient, the answer says so and `dataSufficiency` is INSUFFICIENT, never invented numbers. "
        "Prompt-injection hardening: user content and documents are treated as untrusted. Tools are read-only except `create_purchase_draft` and `create_production_draft`, which only create PENDING recommendations.",
   req_example={"message": "Which products are causing the most wastage?", "context": {"period": "last_30_days"}})
op("get", "/ai/chat/sessions", "AI", "List my chat sessions", "ai.chat", res=arr(ref("AiChatSession")), paged=True, phase=5)
op("get", "/ai/chat/sessions/{id}/messages", "AI", "Chat session messages", "ai.chat", res=arr(ref("AiChatMessage")), paged=True, phase=5)
op("get", "/ai/summary", "AI", "Business summary", "ai.view", res=ref("AiSummary"), params=[P_DATE] + RANGE, phase=5,
   desc="Daily (date) or period (from/to) summary built from verified analytics.")
op("get", "/ai/recommendations", "AI", "Recommendation listing", "ai.view", res=arr(ref("AiRecommendation")), paged=True, phase=5,
   params=RANGE + [P_STATUS(*RECO_STATUS), {"name": "priority", "in": "query", "schema": {"type": "array", "items": enum("CRITICAL", "HIGH", "MEDIUM", "LOW")}, "style": "form", "explode": False},
                   {"name": "type", "in": "query", "schema": enum(*RECO_TYPES)}], sortable=["priority", "createdAt"])
op("get", "/ai/recommendations/{id}", "AI", "Recommendation detail", "ai.view", res=ref("AiRecommendation"), phase=5)
op("post", "/ai/recommendations/{id}/accept", "AI", "Accept recommendation", "ai.review", req=ref("ApprovalRequest"), res=ref("AiRecommendation"),
   phase=5, status=200, errors=("422",), desc="RECOMMENDATION_EXPIRED if past validUntil.")
op("post", "/ai/recommendations/{id}/reject", "AI", "Reject recommendation", "ai.review", req=ref("RejectRequest"), res=ref("AiRecommendation"),
   phase=5, status=200)
op("post", "/ai/recommendations/{id}/execute", "AI", "Execute approved action", "ai.execute", req=ref("ExecuteRecommendationRequest"),
   res=ref("ExecuteRecommendationResult"), idem=True, errors=("422",), phase=5, status=200,
   desc="Requires status ACCEPTED **and** the caller holding the permission named in proposedAction.requiresPermission (e.g. purchase.create). Creates a DRAFT requisition or production order, which still goes through the normal approval. Never issues a PO, starts production or changes prices directly (AI_ACTION_NOT_ALLOWED).")
op("get", "/ai/forecast/demand", "AI", "Demand forecast", "ai.view", res=arr(ref("DemandForecast")), phase=5,
   params=[P_VARIANT, P_ITEM, P_CATEGORY, {"name": "horizon", "in": "query", "schema": enum("7", "15", "30")}],
   desc="Shows range, data sufficiency and measured accuracy. New products/bakery show LOW or INSUFFICIENT.")
op("get", "/ai/forecast/stock", "AI", "Stock forecast & purchase suggestion", "ai.view", res=arr(ref("StockForecastRow")), phase=5,
   params=[P_ITEMTYPE, P_SUPPLIER, {"name": "onlyAtRisk", "in": "query", "schema": B}])
op("get", "/ai/forecast/expiry", "AI", "Expiry risk forecast", "ai.view", res=arr(ref("ExpiryRiskRow")), phase=5,
   params=[{"name": "horizonDays", "in": "query", "schema": I(minimum=1, maximum=30, default=7)}])
op("get", "/ai/analysis/profit", "AI", "Profit analysis", "ai.financials", res=ref("ProfitAnalysis"), params=RANGE, phase=5,
   desc="Explains margin drivers (price, cost, wastage, discount, mix) from verified data.")
op("get", "/ai/analysis/products", "AI", "Product intelligence & new product ideas", "ai.financials", res=ref("ProductIntelligence"), params=RANGE, phase=6,
   desc="New product ideas are labelled hypotheses, never guaranteed demand.")
op("post", "/ai/feedback", "AI", "Submit AI feedback", "ai.view", req=ref("AiFeedbackInput"), status=201, phase=5, res=obj({"id": UUID}, ["id"]))
op("get", "/ai/performance", "AI", "Prediction accuracy & recommendation outcomes", "ai.admin", res=ref("AiPerformance"), params=RANGE, phase=5)

# ---------------- Notifications
tag("Notifications", "In-app notifications and rules (PRD §12). Real-time push via Socket.IO namespace `/ws`, event `notification`.")
op("get", "/notifications", "Notifications", "My notifications", None, res=arr(ref("Notification")), paged=True,
   params=[{"name": "unreadOnly", "in": "query", "schema": B}, {"name": "severity", "in": "query", "schema": enum("INFO", "WARNING", "CRITICAL")}])
op("get", "/notifications/unread-count", "Notifications", "Unread count", None, res=obj({"count": I(), "critical": I()}, ["count", "critical"]))
op("post", "/notifications/{id}/read", "Notifications", "Mark as read", None, status=204)
op("post", "/notifications/read-all", "Notifications", "Mark all as read", None, status=204)
op("get", "/notification-rules", "Notifications", "List notification rules", "settings.view", res=arr(ref("NotificationRule")))
op("patch", "/notification-rules/{id}", "Notifications", "Update notification rule", "settings.manage", req=ref("NotificationRuleInput"),
   res=ref("NotificationRule"))


# ============================================================================
# assemble
# ============================================================================
INFO_DESC = """
REST API for **Smart Bakery AI**, an AI-first bakery operations and business-intelligence platform (PRD v1.0 §9).

## Conventions
* **Base URL** `/api/v1`. JSON only (except uploads, PDF invoices and SSE chat).
* **Envelope**: every response is `{ success, message?, data, meta? }` or `{ success:false, message, errorCode, details[], requestId }`.
* **Auth**: web uses an HttpOnly cookie session (`sb_at` access JWT 15 min + `sb_rt` rotating refresh token) with the `X-CSRF-Token` header on state-changing requests. The Flutter app uses token mode (`X-Client-Type: mobile` → `Authorization: Bearer`).
* **Branch scope**: send `X-Branch-Id` on every branch-scoped call. RBAC is enforced in backend guards per branch (PRD §3). Each operation lists its permission in `x-permission`.
* **Money & quantities** are decimal **strings** (`"1250.00"`, `"2.5000"`). Clients never compute authoritative totals; use `POST /sales/quote`.
* **Idempotency**: POST operations that touch money or stock require an `Idempotency-Key` header (PRD §5.2 rule 6).
* **Optimistic locking**: updates to versioned documents send `version`. A stale version returns 409 `VERSION_CONFLICT`.
* **Pagination**: `page`, `pageSize` (max 200), `sort=-createdAt`. The response `meta` holds the totals.
* **Dates**: `from`/`to` are inclusive business dates in the branch timezone. Timestamps are ISO-8601 UTC.
* **Immutability**: stock, payment and ledger records are never deleted. Cancellations and refunds create reversal entries.
* **x-phase**: delivery phase from the PRD roadmap (§17): 1 Foundation, 2 Core ops, 3 Production, 4 Finance, 5 AI, 6 Growth, 7 Expansion.

## Rate limits
Login: 5/min per IP+login. AI chat: 20/min per user. Others: 300/min per user. Exceeding a limit returns 429 with `Retry-After`.
""".strip()

# the phase of an op defaults to 1; derive sensible phase per tag when not given explicitly
TAG_PHASE = {"POS": 2, "Sales": 2, "Custom Orders": 2, "Inventory": 2, "Expiry & Wastage": 2, "Suppliers": 2, "Purchase": 2,
             "Recipes": 3, "Production": 3, "Customers": 2, "Finance": 4, "Dashboard": 4, "Reports": 4, "Notifications": 2}
for path, methods in PATHS.items():
    for m, o in methods.items():
        if o["x-phase"] == 1 and o["tags"][0] in TAG_PHASE:
            o["x-phase"] = TAG_PHASE[o["tags"][0]]

doc = OrderedDict()
doc["openapi"] = "3.1.0"
doc["info"] = {"title": "Smart Bakery AI API", "version": "0.1.0", "description": INFO_DESC,
               "license": {"name": "Proprietary", "identifier": "LicenseRef-Proprietary"}}
doc["servers"] = [{"url": "/api/v1", "description": "Same origin (SPA and API behind one Nginx host); local dev: http://localhost:3000/api/v1"}]
doc["security"] = [{"cookieAuth": [], "csrfToken": []}, {"bearerAuth": []}]
doc["tags"] = [{"name": k, "description": v} for k, v in TAGS.items()]
doc["paths"] = PATHS
doc["components"] = {
    "securitySchemes": {
        "cookieAuth": {"type": "apiKey", "in": "cookie", "name": "sb_at", "description": "Access JWT in HttpOnly cookie"},
        "csrfToken": {"type": "apiKey", "in": "header", "name": "X-CSRF-Token", "description": "Must equal the sb_csrf cookie on non-GET requests"},
        "bearerAuth": {"type": "http", "scheme": "bearer", "bearerFormat": "JWT", "description": "Mobile (Flutter) token mode; see the Auth tag"},
    },
    "parameters": PARAMS,
    "responses": RESPONSES,
    "examples": EXAMPLES,
    "schemas": SCHEMAS,
}


class Dumper(yaml.SafeDumper):
    pass


Dumper.add_representer(OrderedDict, lambda d, data: d.represent_dict(data.items()))
Dumper.ignore_aliases = lambda *a: True


def str_rep(dumper, data):
    if "\n" in data:
        return dumper.represent_scalar("tag:yaml.org,2002:str", data, style="|")
    return dumper.represent_scalar("tag:yaml.org,2002:str", data)


Dumper.add_representer(str, str_rep)

sys.stdout.write("# GENERATED by docs/api/tools/build_openapi.py — edit the builder, not this file.\n")
sys.stdout.write(yaml.dump(doc, Dumper=Dumper, sort_keys=False, allow_unicode=True, width=140))
n_ops = sum(len(v) for v in PATHS.values())
sys.stderr.write(f"paths={len(PATHS)} operations={n_ops} schemas={len(SCHEMAS)}\n")
