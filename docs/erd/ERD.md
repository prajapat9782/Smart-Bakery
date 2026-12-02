# Smart Bakery AI — Entity Relationship Design

*Version 0.1 (Phase 0 design draft) · 02 Dec 2026 · Baseline: Developer PRD v1.0 §8*

| File | What it is |
|---|---|
| [`schema.sql`](./schema.sql) | **Source of truth.** MySQL 8.0.16+ DDL for all 82 tables: columns, types, PK/FK/unique keys, indexes, CHECK constraints. The first TypeORM migration must reproduce it. |
| [`diagrams.md`](./diagrams.md) | Mermaid ER diagrams per domain, generated from `schema.sql`. Do not edit by hand. |
| [`tools/sql_to_mermaid.py`](./tools/sql_to_mermaid.py) | Generator + FK integrity check. Run `python3 docs/erd/tools/sql_to_mermaid.py docs/erd/schema.sql > docs/erd/diagrams.md` after any schema change. |
| This file | Design decisions, table catalog, state machines, transaction and locking rules, open questions. |

---

## 1. Conventions

| Topic | Rule |
|---|---|
| Engine / charset | InnoDB, `utf8mb4` |
| Primary keys | `CHAR(36)` UUID generated in the app. **Use UUIDv7** (time-ordered) so inserts stay index-friendly. |
| Time | `DATETIME(3)` in **UTC**. Business dates (`business_date`, `expiry_date`, `wastage_date`) are `DATE` values in the branch timezone (Asia/Kolkata at launch). `branches.business_day_cutoff` (default 04:00) decides which business day a late-night sale belongs to. |
| Money | `DECIMAL(14,2)` |
| Quantities | `DECIMAL(18,4)`, always stored in the **item base unit** (g, ml, pcs) on stock tables |
| Unit costs | `DECIMAL(16,6)` (cost per gram is often below ₹0.01) |
| Conversion factors | `DECIMAL(20,10)` |
| Branch scope | Every operational row has `branch_id`. Masters (items, products, suppliers, customers) are global; per-branch overrides live in `item_branch_settings` and `variant_branch_prices`. |
| Soft delete | `deleted_at` only on master data: branches, users, categories, items, products, variants, suppliers, customers, recipes. |
| Immutability | Insert-only ledgers: `inventory_transactions`, `payments`, `customer_transactions`, `loyalty_transactions`, `audit_logs`, `ai_recommendation_events`. Corrections are **reversal rows**. ACTIVE recipe versions are never edited. |
| Optimistic locking | A `version` column on documents edited from several screens (sales, POs, production, variants, batches, balances), mapped to TypeORM `@VersionColumn`. |
| Document numbers | `document_sequences` row is locked `FOR UPDATE` inside the business transaction, which gives gap-free, per-branch, per-financial-year series (needed for GST invoices). |
| Naming | snake_case tables (plural) and columns; FKs named `<entity>_id`; constraints `fk_*`, `uq_*`, `ix_*`, `ck_*`. |

---

## 2. Key design decisions (and where they deviate from the PRD)

| # | Decision | Why |
|---|---|---|
| D1 | **Single `items` master** for everything that is stocked: `RAW_MATERIAL`, `PACKAGING`, `CONSUMABLE`, `SEMI_FINISHED`, `FINISHED_GOOD`. This replaces the PRD's `raw_materials` table and the polymorphic `item_type + item_id` on batches and transactions. | Real foreign keys on every stock table. One FEFO, expiry and valuation engine. Semi-finished goods (cream, dough, fillings) get stock and recipes without special cases. |
| D2 | **Sellable vs stockable are separate.** `products` / `product_variants` are what the cashier sells. `product_variants.item_id` points to the stock item consumed (`base_quantity` per unit sold). | Covers all four PRD product types. **Purchased** (cold drink): variant → finished-good item bought from a supplier. **Manufactured** (bread): variant → finished-good item produced in batches. **Prepared on demand** (coffee, pizza): no item; an `ON_DEMAND` recipe is consumed at sale time. **No inventory** (service, delivery charge): no item. A "Box of 6 pastries" variant points at the same item with `base_quantity = 6`. |
| D3 | **`stock_balances`** materialised per (branch, item), updated in the **same transaction** as each ledger row. | POS stock checks and dashboards in milliseconds. Gives one row to lock. Can always be rebuilt from `inventory_transactions`. |
| D4 | **Reservations are tracked separately** (`stock_reservations` + `inventory_batches.reserved_qty`). There is no `RESERVED` batch status. | Follows the PRD warning that a status field must not create ambiguous quantity accounting. A batch can be partly reserved. |
| D5 | Batch statuses are `AVAILABLE`, `QUARANTINED`, `EXPIRED` and `DEPLETED`. Expired or quarantined batches are excluded by the FEFO query, and the service layer rejects them explicitly. | Food-safety rule (PRD §5.4). Covered by acceptance test "expired stock cannot be sold or consumed". |
| D6 | **Non-batch items** use one rolling batch per (branch, item) with `batch_number = 'DEFAULT'`. | Ledger and FKs stay uniform: every transaction has a `batch_id`. |
| D7 | **Weighted-average valuation** in `stock_balances.avg_unit_cost`. Each batch also keeps its own `unit_cost`. | Follows PRD §19.7: weighted average to start, with batch-level traceability kept for a later switch to FIFO costing. |
| D8 | Each sale line stores `unit_cost_snapshot`. Each production batch stores `recipe_version_id` and actual costs. | Historical margins never change when recipes or prices change (PRD §5.6). |
| D9 | **`sale_item_allocations`** records which batch each sale line consumed. | Batch traceability (recalls), exact reversal on cancel or refund, and per-batch COGS. |
| D10 | **The cart is client-side.** A `sales` row is created only on HELD (parked bill, with reservations) or COMPLETED. The invoice number is assigned only at COMPLETED. | No gaps in the GST invoice series and no orphan draft rows. |
| D11 | **The GRN is also the supplier bill** (`grand_total`, `paid_amount`, `payment_status`, `due_date`). `supplier_payment_allocations` link payments to GRNs and credit notes. | Keeps phases 1–4 simple. Double-entry journals are deferred to the finance phase, as the PRD says. |
| D12 | `payment_accounts` (cash drawer, bank, UPI QR) are referenced by payments, supplier payments and expenses. | Gives a cash and bank position and enables reconciliation. |
| D13 | **GST built in:** `tax_categories` (rate + HSN), CGST/SGST/IGST split on sale lines, `branches.gstin` and `state_code`, `price_includes_tax` flag. | Indian GST invoice requirements. Exact rates are still pending owner confirmation (§7). |
| D14 | **AI tables:** `ai_recommendations` (content immutable), `ai_recommendation_events` (status history), `ai_prediction_logs`, `forecast_runs` + `demand_forecasts` (with `actual_qty` filled for accuracy), `ai_chat_*`, and **`ai_tool_invocations`** (audit of every LLM tool call and its authorization result). | Covers PRD §6.9 and §7: evidence, model version, confidence and outcome tracking. "Tool authorization" becomes testable. |
| D15 | `daily_item_sales` aggregate, with `stockout_minutes` and `event_tags`. | Forecasting input. Stock-out minutes mark censored demand, so a sold-out day isn't read as low demand. |
| D16 | `daily_closings` snapshot and lock. | Feeds the AI daily summary from verified numbers. Locked days reject back-dated postings. |
| D17 | `idempotency_keys` table: (user, key) is unique, and the stored request hash and response are replayed on retry. | PRD §5.2 rule 6 and §9.1. |
| D18 | `stock_transfers` tables are created now but used in phase 7. | Makes the branch model complete, so no breaking migration is needed later. |

---

## 3. Table catalog (82 tables)

### 3.1 Organisation, identity & access (12)
| Table | Purpose |
|---|---|
| `branches` | Outlets with GSTIN, state code, timezone, currency, business-day cutoff |
| `users` | Staff accounts (argon2id hash, optional POS PIN, lockout) |
| `roles`, `permissions`, `role_permissions` | RBAC. Permission codes use `module.action` (e.g. `sales.refund`) |
| `user_roles` | Role assignment **scoped to a branch** (`branch_id` NULL = all branches) |
| `auth_sessions` | Refresh-token rotation with family-based reuse detection; logout revokes |
| `settings` | Key/value JSON config, global or per branch (expiry windows, discount caps, loyalty rate, ...) |
| `document_sequences` | Gap-free numbering per branch, document type and financial year |
| `idempotency_keys` | Duplicate-request protection for POST endpoints that change money or stock |
| `attachments` | S3 object metadata + malware-scan status |
| `audit_logs` | Before/after JSON for stock, price, payment, purchase, recipe and permission changes |

### 3.2 Catalog (10)
| Table | Purpose |
|---|---|
| `units`, `unit_conversions` | g/kg/ml/l/pcs. Universal conversions within a unit type; item-specific ones (1 tray = 30 eggs, 1 L milk = 1030 g) |
| `tax_categories` | GST rate + HSN/SAC, effective-dated |
| `categories` | Hierarchical; `scope` = PRODUCT / ITEM / EXPENSE |
| `items` | Stockable master (D1) with shelf-life and expiry-window defaults |
| `item_branch_settings` | Min/max, reorder point, safety stock, lead time, preferred supplier per branch |
| `products` | Sellable product, product_type, inventory_policy, tax category |
| `product_variants` | SKU/barcode, price, MRP, weight-based flag, min display stock, link to stock item |
| `variant_branch_prices`, `variant_price_history` | Branch price override; price-change history (with optional AI recommendation link) |

### 3.3 Inventory, expiry & wastage (11)
| Table | Purpose |
|---|---|
| `stock_balances` | Fast per-item balance (D3) |
| `inventory_batches` | Batch quantity, cost, mfg/expiry (date **and** hour-level `expiry_at`), status |
| `inventory_transactions` | **Immutable stock ledger**: 18 movement types, `balance_after`, `reversal_of_id` |
| `stock_reservations` | Holds for parked bills, custom orders and production orders |
| `stock_adjustments`, `stock_adjustment_items` | Manual increase/decrease with reason and approval |
| `stock_counts`, `stock_count_items` | Physical count, variance, posting |
| `wastage_records` | Item, batch, qty, cost, reason, stage, responsible user |
| `stock_transfers`, `stock_transfer_items` | Inter-branch transfers (future) |

### 3.4 Suppliers & purchasing (13)
| Table | Purpose |
|---|---|
| `suppliers` | Supplier master with GSTIN, terms, lead time, computed rating |
| `supplier_items` | What each supplier sells: purchase unit, pack size, MOQ, price, lead time |
| `supplier_price_history` | Normalised price per base unit for cross-supplier comparison |
| `purchase_requisitions` (+ `_items`) | Manual or AI-generated purchase drafts, with the calculation stored |
| `purchase_orders`, `purchase_order_items` | POs with approval; received/rejected quantities rolled up |
| `goods_received_notes`, `grn_items` | Partial receipts, accept/reject, batch and expiry capture, landed cost, payable |
| `purchase_returns` (+ `_items`) | Supplier returns from a specific batch; credit note |
| `supplier_payments`, `supplier_payment_allocations` | Payments allocated to GRNs and credit notes |

### 3.5 Recipes & production (7)
| Table | Purpose |
|---|---|
| `recipes` | One recipe per output item (BATCH) or per on-demand variant (ON_DEMAND) |
| `recipe_versions` | Versioned yield, standard loss, labour/overhead, effective dates, approval |
| `recipe_ingredients` | Ingredient (raw, packaging or semi-finished) qty per yield, wastage % |
| `production_orders` | Planned production with source (manual / AI / custom order / min display) and approval |
| `production_batches` | Actual output, rejects, cost breakdown, yield variance |
| `production_consumptions` | Actual ingredient use **per source batch** |
| `production_outputs` | Finished or semi-finished stock created (new inventory batch) |

### 3.6 Customers, POS & sales (14)
| Table | Purpose |
|---|---|
| `customers` | Profile, credit, loyalty balance, lifetime metrics, segment, consent |
| `payment_accounts` | Cash drawer, bank, UPI and card settlement accounts |
| `cash_sessions`, `cash_movements` | Shift open/close, denomination count, variance, pay-in/out. **One open session per register is enforced by a unique generated column.** |
| `sales` | Invoice header with GST split, round-off, paid/due/refunded, COGS snapshot |
| `sale_items` | Line with name/HSN snapshot, tax split, cost snapshot, modifiers |
| `sale_item_allocations` | FEFO batch allocation per line (D9) |
| `payments` | Split payments, refunds out, advances and due collections; UPI RRN / card reference unique per gateway |
| `refunds`, `refund_items` | Credit notes. The item condition decides restock vs wastage. |
| `custom_orders` | Cake design, message, flavour, weight, eggless, due date, advance |
| `customer_transactions` | Receivable/advance ledger |
| `loyalty_transactions` | Points earn/redeem/expire ledger |
| `customer_feedback` | Ratings and comments |

### 3.7 Finance (2) · 3.8 Analytics & AI (11) · 3.9 Notifications (2)
| Table | Purpose |
|---|---|
| `expenses` | Categorised operating expenses with tax, period, attachment, void |
| `daily_closings` | End-of-day KPI snapshot and period lock (D16) |
| `daily_item_sales` | Daily per-variant aggregate (D15) |
| `forecast_runs`, `demand_forecasts` | Model runs with backtest metrics; per-day predictions with ranges, data sufficiency and actuals |
| `ai_recommendations`, `ai_recommendation_events` | Recommendation lifecycle (D14) |
| `ai_prediction_logs` | Input snapshot, output, interval and actual for every prediction |
| `ai_feedback` | User feedback on recommendations or chat answers |
| `ai_chat_sessions`, `ai_chat_messages` | Assistant conversations with structured answers and token usage |
| `ai_tool_invocations` | Audit of every LLM tool call |
| `ai_daily_summaries` | Generated summary plus the verified metrics it was based on |
| `notification_rules` | Per-event thresholds, severity, recipients, cooldown |
| `notifications` | Per-user in-app notifications with dedup key |

---

## 4. Cardinality summary

```
branch 1─* (sales, inventory_batches, purchase_orders, production_orders, expenses, cash_sessions, ...)
category 1─* product 1─* product_variant *─0..1 item
item 1─* inventory_batch 1─* inventory_transaction
item 1─0..1 recipe 1─* recipe_version 1─* recipe_ingredient *─1 item
supplier 1─* supplier_item *─1 item
supplier 1─* purchase_order 1─* purchase_order_item
purchase_order 1─* goods_received_note 1─* grn_item 1─1 inventory_batch
production_order 1─* production_batch 1─* production_consumption *─1 inventory_batch
production_batch 1─* production_output 1─1 inventory_batch
sale 1─* sale_item 1─* sale_item_allocation *─1 inventory_batch
sale 1─* payment ; sale 1─* refund 1─* refund_item *─1 sale_item
customer 1─* sale / custom_order / customer_transaction / loyalty_transaction
custom_order 0..1─1 sale (final invoice) ; custom_order 1─* production_order
ai_recommendation 1─* ai_recommendation_event / ai_feedback
ai_recommendation 1─0..* purchase_requisition / production_order (execution)
```

---

## 5. State machines

```mermaid
stateDiagram-v2
    direction LR
    state "Sale" as S {
        [*] --> HELD: park bill (reserve stock)
        [*] --> COMPLETED: checkout (atomic)
        HELD --> COMPLETED: resume + pay
        HELD --> [*]: discard (release reservations)
        COMPLETED --> CANCELLED: cancel (same day, permission, reversal rows)
    }
```

| Document | Statuses and allowed transitions |
|---|---|
| Purchase order | `DRAFT → PENDING_APPROVAL → APPROVED → SENT → PARTIALLY_RECEIVED → RECEIVED → CLOSED`; `DRAFT/PENDING_APPROVAL/APPROVED/SENT → CANCELLED`. A PO can be closed short from `PARTIALLY_RECEIVED`. |
| GRN | `DRAFT → POSTED` (creates batches and ledger rows; immutable after), `DRAFT → CANCELLED`. A posted GRN is corrected only through a purchase return. |
| Production order | `DRAFT → PENDING_APPROVAL → APPROVED → IN_PROGRESS → COMPLETED`; `→ CANCELLED` before `IN_PROGRESS`. |
| Production batch | `PLANNED → IN_PROGRESS → COMPLETED`; `COMPLETED → REVERSED` (reversal rows; permission `production.reverse`). |
| Inventory batch | `AVAILABLE ↔ QUARANTINED`; `AVAILABLE/QUARANTINED → EXPIRED` (daily job or on read past `expiry_at`); any → `DEPLETED` when `remaining_qty = 0`. `EXPIRED` and `QUARANTINED` stock can only leave through wastage/disposal or a supplier return. |
| Custom order | `ENQUIRY → CONFIRMED (advance) → IN_PRODUCTION → READY → DELIVERED (final sale)`; `→ CANCELLED` (advance refund/forfeit per policy). |
| Refund | `PENDING_APPROVAL → APPROVED → COMPLETED`, or `→ REJECTED`. Small refunds under a configured threshold skip straight to `COMPLETED`. |
| Wastage record | Created `POSTED` (ledger row written) when the value is under `wastage.approvalThreshold` or the recorder holds `wastage.approve`. Otherwise `PENDING_APPROVAL → POSTED / REJECTED` by a different user. |
| Stock adjustment | `DRAFT → PENDING_APPROVAL → APPROVED → POSTED`; `→ REJECTED/CANCELLED` |
| AI recommendation | `PENDING → ACCEPTED → IN_PROGRESS → COMPLETED`; `PENDING → REJECTED`; `PENDING → EXPIRED` (past `valid_until`). Every change writes an `ai_recommendation_events` row. |
| Cash session | `OPEN → CLOSED` (one open per register) |

---

## 6. Transaction and concurrency rules (for the service layer)

1. **Lock order.** To prevent deadlocks, always lock in this order: `document_sequences` → `stock_balances` (sorted by item_id) → `inventory_batches` (sorted by expiry_date, id) → document rows.
2. **POS checkout** (single DB transaction, `READ COMMITTED` + `SELECT … FOR UPDATE`):
   1. Check the idempotency key; return the stored response if it is already completed.
   2. Lock the `stock_balances` rows for every stock item in the cart. If `available_qty` is too low, roll back with `INSUFFICIENT_STOCK`. This rejects the second of two cashiers selling the last unit.
   3. FEFO-pick `AVAILABLE` batches with `expiry_date >= today` (and `expiry_at > now`), lock them, and write `sale_item_allocations` + `inventory_transactions(SALE)`. Decrement batch and balance quantities.
   4. For on-demand recipes, explode the ingredients and do the same.
   5. Take the next invoice number, insert `sales`, `sale_items` and `payments`. Insert `customer_transactions` for credit and `loyalty_transactions` for points.
   6. Commit, then emit events (analytics refresh, notifications) **after commit** (outbox or `afterCommit` hook).
3. **Cancellation / refund** never updates or deletes rows. It inserts `SALE_REVERSAL` / `CUSTOMER_RETURN` ledger rows that point back via `reversal_of_id`. Restock happens only for `RESALEABLE` items; `UNSAFE` items create a wastage record.
4. **GRN posting:** lock the PO lines, validate `accepted + rejected = received`, create one `inventory_batch` per GRN line, write the `PURCHASE_RECEIPT` ledger row, recompute weighted-average cost, update PO received quantities and status, and record supplier price history.
5. **Production completion:** consume ingredients FEFO (multiple source batches allowed, one `production_consumptions` row each). Reject expired or quarantined batches. Create the output batch with `unit_cost = actual_cost / good output`.
6. **Back-dated postings** to a date with a locked `daily_closings` row are rejected (`PERIOD_LOCKED`).
7. `stock_balances` and `customers.outstanding_balance` / `loyalty_points` are denormalised. A nightly **reconciliation job** recomputes them from the ledgers and raises an alert on any drift.

---

## 7. Indexing strategy

- FEFO pick: `inventory_batches (branch_id, item_id, status, expiry_date, received_at)`
- Expiry dashboard: `inventory_batches (branch_id, status, expiry_date)`
- Stock ledger per item: `inventory_transactions (branch_id, item_id, created_at)`. Document drill-down: `(reference_type, reference_id)`.
- Sales reports: `sales (branch_id, business_date, status)`. Per-variant analytics use `daily_item_sales` (PK branch/date/variant).
- Product search (P95 < 300 ms): unique `sku` and `barcode` on variants and a FULLTEXT index on `products.name`. Add Redis caching of the POS catalog if needed.
- Recommendation inbox: `ai_recommendations (branch_id, status, priority, created_at)`
- Notifications: `notifications (user_id, read_at, created_at)`

**Partitioning (later):** when `inventory_transactions`, `audit_logs` or `ai_tool_invocations` pass about 50M rows, range-partition them by `created_at` month. No partitioning is needed for a single outlet.

---

## 8. Assumptions pending owner confirmation

These are modelled so they can be configured, but the default values must be confirmed (PRD Appendix C):

| Assumption | Where modelled |
|---|---|
| Prices are GST-inclusive for B2C; rates 5% / 18% depending on product | `products.price_includes_tax`, `tax_categories` |
| Credit sales allowed only for flagged customers up to a limit | `customers.allow_credit`, `credit_limit` |
| UPI/card are **recorded** (RRN/auth code), not gateway-integrated, in phase 2 | `payments.gateway` nullable |
| Weighted-average inventory valuation | `stock_balances.avg_unit_cost` |
| Invoice series resets every financial year, format `<BRANCH>/INV/<FY>/<n>` | `document_sequences` |
| Loyalty: X points per ₹100, redeemable at Y ₹/point, expiry N months | `settings` + `loyalty_transactions.expires_on` |
| Expiry warning/critical windows default to 2 days / 1 day for fresh goods | `items.expiry_*_days`, `settings` |
| Labour and overhead allocated as a fixed amount per recipe batch | `recipe_versions.labour_cost_per_batch`, `overhead_cost_per_batch` |
| Refund approval above a ₹ threshold; cancellation allowed same business day only | `settings` |
