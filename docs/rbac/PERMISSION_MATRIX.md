# Smart Bakery AI — Role × Permission Matrix

> Generated from [`permissions.yaml`](./permissions.yaml) by `tools/gen_matrix.py`. Do not edit by hand.

These are the **default grants for the seven system roles** (PRD §3). The owner can create custom roles. Every grant is **per branch** (`user_roles.branch_id`). The backend enforces every cell with guards; the web and mobile apps only use the same data to hide menus and buttons.

**88 permissions**: 83 guard whole endpoints (`x-permission` in the API spec) and 5 are checked inside business rules (marked ⚙).

## Summary by role

| Role | Scope | Permissions | Can do (headline) |
|---|---|---|---|
| **Owner / Super Admin** (`OWNER`) | all branches | 88 | Everything: settings, users, pricing, recipe approval, finance, AI administration |
| **Manager** (`MANAGER`) | assigned branch | 69 | Runs daily operations: approvals (purchase, production, refunds, adjustments), stock, reports. No pricing, users or P&L by default |
| **Cashier** (`CASHIER`) | assigned branch | 11 | POS: bills, held bills, customers, custom orders, refund requests, own sales only. Records display wastage |
| **Baker / Production Staff** (`BAKER`) | assigned branch | 13 | Recipes (drafts), production planning and execution, ingredient requisitions, wastage, quarantine |
| **Inventory Staff** (`INVENTORY`) | assigned branch | 15 | Goods receiving, batches, adjustments, stock counts, expiry and disposal, requisitions |
| **Purchase Manager** (`PURCHASE_MANAGER`) | assigned branch | 14 | Suppliers, price lists, requisitions, POs, receiving, returns, payables view |
| **Accountant** (`ACCOUNTANT`) | assigned branch | 32 | Expenses, supplier payments, receivables, P&L, cash flow, GST summary, audit log, day close |

## Matrix

✅ granted · blank = not granted · ⚙ = checked inside a business rule rather than guarding a whole endpoint

### Administration

| Permission | Owner | Mgr | Cashier | Baker | Inv. | Purch. | Acct. | Allows |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|---|
| `users.view` | ✅ | ✅ |  |  |  |  |  | View staff accounts |
| `users.manage` | ✅ |  |  |  |  |  |  | Create/disable users, assign roles, reset passwords |
| `roles.view` | ✅ | ✅ |  |  |  |  |  | View roles and their permissions |
| `roles.manage` | ✅ |  |  |  |  |  |  | Create custom roles and change role permissions |
| `branches.manage` | ✅ |  |  |  |  |  |  | Create and edit branches |
| `settings.view` | ✅ | ✅ |  |  |  |  |  | View business settings and notification rules |
| `settings.manage` | ✅ |  |  |  |  |  |  | Change settings, units, taxes, thresholds, notification rules |
| `audit.view` | ✅ |  |  |  |  |  | ✅ | Search the audit log |

### Dashboard & reports

| Permission | Owner | Mgr | Cashier | Baker | Inv. | Purch. | Acct. | Allows |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|---|
| `dashboard.view` | ✅ | ✅ |  |  |  |  | ✅ | Owner dashboard (sales, stock, expiry, wastage widgets) |
| `dashboard.financials` | ✅ |  |  |  |  |  | ✅ | Profit KPIs and profit trend on the dashboard, field-level |
| `reports.sales` | ✅ | ✅ |  |  |  |  | ✅ | Sales reports (daily, product-wise, hourly) |
| `reports.purchase` | ✅ | ✅ |  |  |  | ✅ | ✅ | Purchase analytics |
| `reports.production` | ✅ | ✅ |  | ✅ |  |  |  | Production yield and cost variance |
| `reports.profitability` | ✅ |  |  |  |  |  | ✅ | Product contribution and margin report |
| `reports.export` | ✅ | ✅ |  |  |  |  | ✅ | Export reports (CSV/XLSX/PDF) |

### Catalog

| Permission | Owner | Mgr | Cashier | Baker | Inv. | Purch. | Acct. | Allows |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|---|
| `catalog.view` | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | View products, variants, categories |
| `catalog.manage` | ✅ | ✅ |  |  |  |  |  | Create/edit products, variants, categories |
| `catalog.price_change` | ✅ |  |  |  |  |  |  | Change selling prices (audited, with reason) |

### POS & sales

| Permission | Owner | Mgr | Cashier | Baker | Inv. | Purch. | Acct. | Allows |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|---|
| `pos.access` | ✅ | ✅ | ✅ |  |  |  |  | Open the POS, cash sessions, customer lookup |
| `pos.cash_movement` | ✅ | ✅ |  |  |  |  |  | Pay-in / pay-out from the cash drawer |
| `pos.sessions_view` | ✅ | ✅ |  |  |  |  | ✅ | View all cash sessions and variances |
| `pos.price_override` ⚙ | ✅ | ✅ |  |  |  |  |  | Override a line price at the POS |
| `sales.create` | ✅ | ✅ | ✅ |  |  |  |  | Create, hold and complete sales |
| `sales.view` | ✅ | ✅ | ✅ |  |  |  | ✅ | View sales (cashiers see only their own) |
| `sales.view_all` ⚙ | ✅ | ✅ |  |  |  |  | ✅ | See every user's sales |
| `sales.collect_payment` | ✅ | ✅ | ✅ |  |  |  | ✅ | Collect due payments on sales / customer accounts |
| `sales.discount_override` ⚙ | ✅ | ✅ |  |  |  |  |  | Discount above pos.maxDiscountPercent |
| `sales.refund` | ✅ | ✅ | ✅ |  |  |  |  | Raise a refund / credit note |
| `sales.refund_approve` | ✅ | ✅ |  |  |  |  |  | Approve refunds above threshold (not own) |
| `sales.cancel` | ✅ | ✅ |  |  |  |  |  | Cancel a completed sale within the cancel window |
| `custom_orders.view` | ✅ | ✅ | ✅ | ✅ |  |  |  | View custom cake orders |
| `custom_orders.manage` | ✅ | ✅ | ✅ |  |  |  |  | Take, confirm, update custom orders |
| `custom_orders.cancel` | ✅ | ✅ |  |  |  |  |  | Cancel custom orders and refund/forfeit advances |

### Customers

| Permission | Owner | Mgr | Cashier | Baker | Inv. | Purch. | Acct. | Allows |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|---|
| `customers.view` | ✅ | ✅ | ✅ |  |  |  | ✅ | View customer profiles and history |
| `customers.manage` | ✅ | ✅ | ✅ |  |  |  |  | Create/edit customers, record feedback |
| `customers.manage_credit` ⚙ | ✅ |  |  |  |  |  | ✅ | Enable credit and set credit limits |
| `customers.credit_view` | ✅ | ✅ |  |  |  |  | ✅ | Customer account statements |
| `customers.loyalty_adjust` | ✅ | ✅ |  |  |  |  |  | Manual loyalty point adjustments |
| `customers.insights` | ✅ | ✅ |  |  |  |  |  | Customer segments and insights |

### Inventory, expiry & wastage

| Permission | Owner | Mgr | Cashier | Baker | Inv. | Purch. | Acct. | Allows |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|---|
| `inventory.view` | ✅ | ✅ |  | ✅ | ✅ | ✅ | ✅ | Stock levels, batches, ledger, reservations |
| `inventory.manage_items` | ✅ | ✅ |  |  | ✅ | ✅ |  | Create/edit stock items and reorder settings |
| `inventory.adjust` | ✅ | ✅ |  |  | ✅ |  |  | Raise stock adjustments |
| `inventory.adjust_approve` | ✅ | ✅ |  |  |  |  |  | Approve adjustments and stock-count variances |
| `inventory.count` | ✅ | ✅ |  |  | ✅ |  |  | Physical stock counts |
| `inventory.opening_stock` | ✅ |  |  |  |  |  |  | Record opening stock at go-live |
| `inventory.valuation` | ✅ | ✅ |  |  |  |  | ✅ | Inventory valuation |
| `inventory.quarantine` | ✅ | ✅ |  | ✅ | ✅ |  |  | Quarantine an unsafe/suspect batch (food safety, so broad) |
| `inventory.quarantine_release` | ✅ | ✅ |  |  |  |  |  | Release a batch from quarantine |
| `inventory.dispose` | ✅ | ✅ |  |  | ✅ |  |  | Dispose expired/unsafe stock |
| `inventory.transfer` | ✅ | ✅ |  |  | ✅ |  |  | Inter-branch transfers (phase 7) |
| `wastage.view` | ✅ | ✅ |  | ✅ | ✅ |  | ✅ | Wastage records and report |
| `wastage.record` | ✅ | ✅ | ✅ | ✅ | ✅ |  |  | Record wastage (display, production, storage) |
| `wastage.approve` | ✅ | ✅ |  |  |  |  |  | Approve wastage above threshold |

### Suppliers & purchasing

| Permission | Owner | Mgr | Cashier | Baker | Inv. | Purch. | Acct. | Allows |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|---|
| `purchase.view` | ✅ | ✅ |  |  | ✅ | ✅ | ✅ | Suppliers, requisitions, POs, GRNs, price history |
| `suppliers.manage` | ✅ | ✅ |  |  |  | ✅ |  | Create/edit suppliers and price lists |
| `purchase.requisition` | ✅ | ✅ |  | ✅ | ✅ | ✅ |  | Raise purchase requisitions |
| `purchase.create` | ✅ | ✅ |  |  |  | ✅ |  | Create/edit/submit/send purchase orders |
| `purchase.approve` | ✅ | ✅ |  |  |  |  |  | Approve POs/requisitions, close short (not own) |
| `purchase.cancel` | ✅ | ✅ |  |  |  | ✅ |  | Cancel purchase orders |
| `purchase.receive` | ✅ | ✅ |  |  | ✅ | ✅ |  | Receive goods against a PO (GRN) |
| `purchase.receive_without_po` | ✅ | ✅ |  |  |  |  |  | Direct receipt without PO |
| `purchase.return` | ✅ | ✅ |  |  |  | ✅ |  | Supplier returns |
| `purchase.payables_view` | ✅ | ✅ |  |  |  | ✅ | ✅ | Payables, aging, supplier statements |
| `purchase.pay` | ✅ |  |  |  |  |  | ✅ | Record supplier payments |
| `purchase.pay_void` | ✅ |  |  |  |  |  |  | Void a supplier payment |

### Recipes & production

| Permission | Owner | Mgr | Cashier | Baker | Inv. | Purch. | Acct. | Allows |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|---|
| `recipes.view` | ✅ | ✅ |  | ✅ |  |  |  | View recipes and versions |
| `recipes.manage` | ✅ | ✅ |  | ✅ |  |  |  | Create recipes and draft versions |
| `recipes.approve` | ✅ |  |  |  |  |  |  | Activate a recipe version (changes costing) |
| `recipes.view_cost` | ✅ | ✅ |  |  |  |  | ✅ | Recipe costing |
| `production.view` | ✅ | ✅ |  | ✅ | ✅ |  |  | Production orders, batches, plan |
| `production.plan` | ✅ | ✅ |  | ✅ |  |  |  | Create/edit/submit production orders |
| `production.approve` | ✅ | ✅ |  |  |  |  |  | Approve or cancel production orders |
| `production.execute` | ✅ | ✅ |  | ✅ |  |  |  | Start/complete production, record consumption and output |
| `production.reverse` | ✅ | ✅ |  |  |  |  |  | Reverse a completed production batch |

### Finance

| Permission | Owner | Mgr | Cashier | Baker | Inv. | Purch. | Acct. | Allows |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|---|
| `finance.view` | ✅ | ✅ |  |  |  |  | ✅ | Expenses, receivables, day closings, payment accounts |
| `finance.view_costs` ⚙ | ✅ | ✅ |  |  |  |  | ✅ | See unit costs/COGS/margins on sales screens |
| `finance.manage` | ✅ |  |  |  |  |  | ✅ | Manage payment accounts |
| `finance.expense_create` | ✅ | ✅ |  |  |  |  | ✅ | Record expenses |
| `finance.expense_void` | ✅ |  |  |  |  |  | ✅ | Void expenses |
| `finance.reports` | ✅ |  |  |  |  |  | ✅ | P&L, cash flow, GST summary |
| `finance.day_close` | ✅ | ✅ |  |  |  |  | ✅ | Close the business day |
| `finance.day_reopen` | ✅ |  |  |  |  |  |  | Reopen a closed day |

### AI

| Permission | Owner | Mgr | Cashier | Baker | Inv. | Purch. | Acct. | Allows |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|---|
| `ai.view` | ✅ | ✅ |  |  | ✅ | ✅ | ✅ | AI summary, recommendations, forecasts |
| `ai.chat` | ✅ | ✅ |  |  |  | ✅ | ✅ | Use the AI assistant (tools still check each permission) |
| `ai.financials` | ✅ |  |  |  |  |  | ✅ | AI profit analysis and product intelligence |
| `ai.review` | ✅ | ✅ |  |  |  |  |  | Accept/reject AI recommendations |
| `ai.execute` | ✅ | ✅ |  |  |  |  |  | Turn an accepted recommendation into a draft document |
| `ai.admin` | ✅ |  |  |  |  |  |  | AI performance and model accuracy |

## Segregation of duties & scoping rules

| ID | Rule |
|---|---|
| SOD-1 | The approver of a purchase order, requisition, stock adjustment, refund or production order must differ from its creator. OWNER is exempt. Violations return SELF_APPROVAL_NOT_ALLOWED. |
| SOD-2 | Purchase orders above setting purchase.ownerApprovalLimit can only be approved by OWNER. |
| SOD-3 | The person who records a supplier payment (purchase.pay) cannot be the person who received the goods for the same GRN, unless OWNER. |
| SOD-4 | Refunds above refund.approvalThreshold and wastage above wastage.approvalThreshold stay pending until a different user approves. |
| SOD-5 | An AI recommendation can only be executed by a user who also holds the permission named in proposedAction.requiresPermission. The result is always a DRAFT document that goes through normal approval. |
| SCOPE-1 | Without sales.view_all, sales lists, cash-session totals and reports are filtered to the caller's own records. |
| SCOPE-2 | Without finance.view_costs, unit costs, COGS and margins are removed from API responses (field-level), not just hidden in the UI. |
| SCOPE-3 | Without dashboard.financials, profit KPIs in /dashboard/overview are null and /dashboard/profit-trend is forbidden. |
| SCOPE-4 | Every grant is per branch (user_roles.branch_id). OWNER rows have branch_id NULL = all branches. |

## Default notification routing

Seeds `notification_rules.recipient_role_ids`. The owner can change it in Settings → Notifications.

| Event | Owner | Mgr | Cashier | Baker | Inv. | Purch. | Acct. |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| `LOW_STOCK` | 🔔 | 🔔 |  |  | 🔔 | 🔔 |  |
| `STOCKOUT_RISK` | 🔔 | 🔔 |  |  |  | 🔔 |  |
| `NEAR_EXPIRY` |  | 🔔 |  | 🔔 | 🔔 |  |  |
| `CRITICAL_EXPIRY` | 🔔 | 🔔 |  | 🔔 | 🔔 |  |  |
| `EXPIRED_STOCK` | 🔔 | 🔔 |  |  | 🔔 |  |  |
| `PO_PENDING_APPROVAL` | 🔔 | 🔔 |  |  |  |  |  |
| `PO_OVERDUE` |  | 🔔 |  |  |  | 🔔 |  |
| `PRODUCTION_SHORTAGE` |  | 🔔 |  | 🔔 |  | 🔔 |  |
| `WASTAGE_SPIKE` | 🔔 | 🔔 |  |  |  |  |  |
| `COST_VARIANCE` | 🔔 | 🔔 |  |  |  |  | 🔔 |
| `SALES_DROP` | 🔔 | 🔔 |  |  |  |  |  |
| `UNUSUAL_EXPENSE` | 🔔 |  |  |  |  |  | 🔔 |
| `MARGIN_DECREASE` | 🔔 |  |  |  |  |  | 🔔 |
| `SUPPLIER_PAYMENT_DUE` | 🔔 |  |  |  |  |  | 🔔 |
| `CUSTOM_ORDER_DUE` |  | 🔔 | 🔔 | 🔔 |  |  |  |
| `CASH_VARIANCE` | 🔔 | 🔔 |  |  |  |  | 🔔 |
| `AI_RECOMMENDATION` | 🔔 | 🔔 |  |  |  |  |  |

## Endpoints open to every signed-in user

No permission is needed for `/auth/*`, `/branches` (the list is filtered to the user's own branches), `/units`, `/unit-conversions`, `/tax-categories`, `/categories` (read), `/attachments`, `/notifications/*` (own only) and `/health`.
