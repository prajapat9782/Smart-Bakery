# Smart Bakery AI — Endpoint catalog

> Generated from `openapi.yaml` by `tools/gen_endpoints.py`. Base URL `/api/v1`. 🔁 = needs an `Idempotency-Key` header. Phase = PRD roadmap phase (§17). Full schemas: `api-reference.html`.

**248 operations** across 23 modules.

| Module | Operations |
|---|---|
| [System](#system) | 1 |
| [Auth](#auth) | 6 |
| [Users & Roles](#users--roles) | 13 |
| [Settings](#settings) | 16 |
| [Files](#files) | 2 |
| [Audit](#audit) | 1 |
| [Catalog](#catalog) | 15 |
| [Items](#items) | 7 |
| [POS](#pos) | 7 |
| [Sales](#sales) | 16 |
| [Custom Orders](#custom-orders) | 8 |
| [Inventory](#inventory) | 22 |
| [Expiry & Wastage](#expiry--wastage) | 12 |
| [Suppliers](#suppliers) | 8 |
| [Purchase](#purchase) | 29 |
| [Recipes](#recipes) | 9 |
| [Production](#production) | 15 |
| [Customers](#customers) | 13 |
| [Finance](#finance) | 12 |
| [Dashboard](#dashboard) | 11 |
| [Reports](#reports) | 3 |
| [AI](#ai) | 16 |
| [Notifications](#notifications) | 6 |

## System

Health and metadata

| Method | Path | Purpose | Permission | Phase |
|---|---|---|---|---|
| `GET` | `/health` | Health check | — | 1 Foundation |

## Auth

Login, sessions and current user (PRD §9.2).

**Web (cookie mode):** `sb_at` access JWT (15 min, HttpOnly, Secure, SameSite=Strict, Path=/api) and `sb_rt` refresh token (7 days, Path=/api/v1/auth). State-changing requests send `X-CSRF-Token` matching the non-HttpOnly `sb_csrf` cookie.

**Mobile (token mode, Flutter app):** send `X-Client-Type: mobile` on login/refresh. Tokens come back in `tokens`; send `Authorization: Bearer <accessToken>` on every call (no CSRF header needed). Store the refresh token only in Keychain/Keystore (flutter_secure_storage). Refresh rotation and reuse detection are identical in both modes.

| Method | Path | Purpose | Permission | Phase |
|---|---|---|---|---|
| `POST` | `/auth/login` | Login | — | 1 Foundation |
| `POST` | `/auth/pin-login` | Quick POS user switch with PIN | `pos.access` | 1 Foundation |
| `POST` | `/auth/logout` | Logout | — | 1 Foundation |
| `POST` | `/auth/refresh` | Refresh session | — | 1 Foundation |
| `GET` | `/auth/me` | Current user | — | 1 Foundation |
| `POST` | `/auth/change-password` | Change own password | — | 1 Foundation |

## Users & Roles

User administration and RBAC (PRD §3, §9.2)

| Method | Path | Purpose | Permission | Phase |
|---|---|---|---|---|
| `GET` | `/users` | List users | `users.view` | 1 Foundation |
| `POST` | `/users` | Create user | `users.manage` | 1 Foundation |
| `GET` | `/users/{id}` | Get user | `users.view` | 1 Foundation |
| `PATCH` | `/users/{id}` | Update user | `users.manage` | 1 Foundation |
| `PUT` | `/users/{id}/roles` | Replace user's branch roles | `users.manage` | 1 Foundation |
| `POST` | `/users/{id}/reset-password` | Reset user password | `users.manage` | 1 Foundation |
| `GET` | `/roles` | List roles | `roles.view` | 1 Foundation |
| `POST` | `/roles` | Create role | `roles.manage` | 1 Foundation |
| `GET` | `/roles/{id}` | Get role | `roles.view` | 1 Foundation |
| `PATCH` | `/roles/{id}` | Update role | `roles.manage` | 1 Foundation |
| `DELETE` | `/roles/{id}` | Delete custom role | `roles.manage` | 1 Foundation |
| `PUT` | `/roles/{id}/permissions` | Replace role permissions | `roles.manage` | 1 Foundation |
| `GET` | `/permissions` | List permissions | `roles.view` | 1 Foundation |

## Settings

Branches, business configuration, units, taxes, payment accounts

| Method | Path | Purpose | Permission | Phase |
|---|---|---|---|---|
| `GET` | `/branches` | List branches | — | 1 Foundation |
| `POST` | `/branches` | Create branch | `branches.manage` | 7 Expansion |
| `GET` | `/branches/{id}` | Get branch | — | 1 Foundation |
| `PATCH` | `/branches/{id}` | Update branch | `branches.manage` | 1 Foundation |
| `GET` | `/settings` | Get effective settings | `settings.view` | 1 Foundation |
| `PATCH` | `/settings` | Update settings | `settings.manage` | 1 Foundation |
| `GET` | `/units` | List units | — | 1 Foundation |
| `POST` | `/units` | Create unit | `settings.manage` | 1 Foundation |
| `GET` | `/unit-conversions` | List unit conversions | — | 1 Foundation |
| `POST` | `/unit-conversions` | Create unit conversion | `settings.manage` | 1 Foundation |
| `GET` | `/tax-categories` | List tax categories | — | 1 Foundation |
| `POST` | `/tax-categories` | Create tax category | `settings.manage` | 1 Foundation |
| `PATCH` | `/tax-categories/{id}` | Update tax category | `settings.manage` | 1 Foundation |
| `GET` | `/payment-accounts` | List payment accounts | `finance.view` | 1 Foundation |
| `POST` | `/payment-accounts` | Create payment account | `finance.manage` | 1 Foundation |
| `PATCH` | `/payment-accounts/{id}` | Update payment account | `finance.manage` | 1 Foundation |

## Files

Uploads to S3-compatible storage

| Method | Path | Purpose | Permission | Phase |
|---|---|---|---|---|
| `POST` | `/attachments` | Upload attachment | — | 1 Foundation |
| `GET` | `/attachments/{id}` | Get attachment (signed URL) | — | 1 Foundation |

## Audit

Audit trail (PRD §15.1)

| Method | Path | Purpose | Permission | Phase |
|---|---|---|---|---|
| `GET` | `/audit-logs` | Search audit logs | `audit.view` | 1 Foundation |

## Catalog

Categories, products, variants, pricing (PRD §4, §9.4)

| Method | Path | Purpose | Permission | Phase |
|---|---|---|---|---|
| `GET` | `/categories` | List categories | — | 1 Foundation |
| `POST` | `/categories` | Create category | `catalog.manage` | 1 Foundation |
| `PATCH` | `/categories/{id}` | Update category | `catalog.manage` | 1 Foundation |
| `DELETE` | `/categories/{id}` | Deactivate category | `catalog.manage` | 1 Foundation |
| `GET` | `/products` | List products | `catalog.view` | 1 Foundation |
| `POST` | `/products` | Create product | `catalog.manage` | 1 Foundation |
| `GET` | `/products/{id}` | Get product | `catalog.view` | 1 Foundation |
| `PATCH` | `/products/{id}` | Update product | `catalog.manage` | 1 Foundation |
| `DELETE` | `/products/{id}` | Deactivate product | `catalog.manage` | 1 Foundation |
| `GET` | `/products/{id}/variants` | List variants | `catalog.view` | 1 Foundation |
| `POST` | `/products/{id}/variants` | Create variant | `catalog.manage` | 1 Foundation |
| `PATCH` | `/variants/{id}` | Update variant | `catalog.manage` | 1 Foundation |
| `POST` | `/variants/{id}/price` | Change selling price | `catalog.price_change` | 1 Foundation |
| `GET` | `/variants/{id}/price-history` | Variant price history | `catalog.view` | 1 Foundation |
| `GET` | `/variants/lookup` | Lookup variant by barcode/SKU | `pos.access` | 1 Foundation |

## Items

Stockable item master: raw materials, packaging, semi-finished and finished goods

| Method | Path | Purpose | Permission | Phase |
|---|---|---|---|---|
| `GET` | `/items` | List items | `inventory.view` | 1 Foundation |
| `POST` | `/items` | Create item | `inventory.manage_items` | 1 Foundation |
| `GET` | `/items/{id}` | Get item | `inventory.view` | 1 Foundation |
| `PATCH` | `/items/{id}` | Update item | `inventory.manage_items` | 1 Foundation |
| `DELETE` | `/items/{id}` | Deactivate item | `inventory.manage_items` | 1 Foundation |
| `PUT` | `/items/{id}/branch-settings` | Set reorder settings for active branch | `inventory.manage_items` | 1 Foundation |
| `GET` | `/items/{id}/suppliers` | Suppliers offering this item | `purchase.view` | 1 Foundation |

## POS

Counter operations: catalog, cash sessions (PRD §5.2)

| Method | Path | Purpose | Permission | Phase |
|---|---|---|---|---|
| `GET` | `/pos/catalog` | POS catalog with live availability | `pos.access` | 2 Core ops |
| `GET` | `/cash-sessions` | List cash sessions | `pos.sessions_view` | 2 Core ops |
| `POST` | `/cash-sessions` | Open cash session 🔁 | `pos.access` | 2 Core ops |
| `GET` | `/cash-sessions/current` | Current open session for register | `pos.access` | 2 Core ops |
| `GET` | `/cash-sessions/{id}` | Get cash session | `pos.access` | 2 Core ops |
| `POST` | `/cash-sessions/{id}/movements` | Record cash pay-in / pay-out 🔁 | `pos.cash_movement` | 2 Core ops |
| `POST` | `/cash-sessions/{id}/close` | Close cash session 🔁 | `pos.access` | 2 Core ops |

## Sales

Sales, payments, refunds, invoices (PRD §9.5, §10.3)

| Method | Path | Purpose | Permission | Phase |
|---|---|---|---|---|
| `POST` | `/sales/quote` | Price a cart (no save) | `pos.access` | 2 Core ops |
| `POST` | `/sales` | Create sale 🔁 | `sales.create` | 2 Core ops |
| `GET` | `/sales` | List sales | `sales.view` | 2 Core ops |
| `GET` | `/sales/{id}` | Get sale | `sales.view` | 2 Core ops |
| `POST` | `/sales/{id}/complete` | Complete a held sale 🔁 | `sales.create` | 2 Core ops |
| `POST` | `/sales/{id}/discard` | Discard a held sale | `sales.create` | 2 Core ops |
| `POST` | `/sales/{id}/payments` | Add payment to sale 🔁 | `sales.collect_payment` | 2 Core ops |
| `POST` | `/sales/{id}/refunds` | Process refund 🔁 | `sales.refund` | 2 Core ops |
| `POST` | `/sales/{id}/cancel` | Cancel sale 🔁 | `sales.cancel` | 2 Core ops |
| `GET` | `/sales/{id}/invoice` | Invoice data (JSON or PDF) | `sales.view` | 2 Core ops |
| `GET` | `/refunds` | List refunds | `sales.view` | 2 Core ops |
| `POST` | `/refunds/{id}/approve` | Approve refund 🔁 | `sales.refund_approve` | 2 Core ops |
| `POST` | `/refunds/{id}/reject` | Reject refund | `sales.refund_approve` | 2 Core ops |
| `GET` | `/sales/reports/daily` | Daily sales report | `reports.sales` | 2 Core ops |
| `GET` | `/sales/reports/product-wise` | Product-wise sales | `reports.sales` | 2 Core ops |
| `GET` | `/sales/reports/hourly` | Hourly sales pattern | `reports.sales` | 2 Core ops |

## Custom Orders

Custom cake and advance orders (PRD §4.3)

| Method | Path | Purpose | Permission | Phase |
|---|---|---|---|---|
| `GET` | `/custom-orders` | List custom orders | `custom_orders.view` | 2 Core ops |
| `POST` | `/custom-orders` | Create custom order (enquiry) 🔁 | `custom_orders.manage` | 2 Core ops |
| `GET` | `/custom-orders/{id}` | Get custom order | `custom_orders.view` | 2 Core ops |
| `PATCH` | `/custom-orders/{id}` | Update custom order | `custom_orders.manage` | 2 Core ops |
| `POST` | `/custom-orders/{id}/confirm` | Confirm with advance 🔁 | `custom_orders.manage` | 2 Core ops |
| `POST` | `/custom-orders/{id}/status` | Update production status | `custom_orders.manage` | 2 Core ops |
| `POST` | `/custom-orders/{id}/deliver` | Deliver and invoice 🔁 | `sales.create` | 2 Core ops |
| `POST` | `/custom-orders/{id}/cancel` | Cancel custom order 🔁 | `custom_orders.cancel` | 2 Core ops |

## Inventory

Stock overview, batches, ledger, adjustments, counts (PRD §5.3, §9.6)

| Method | Path | Purpose | Permission | Phase |
|---|---|---|---|---|
| `GET` | `/inventory/overview` | Stock overview | `inventory.view` | 2 Core ops |
| `GET` | `/inventory/items` | Inventory listing | `inventory.view` | 2 Core ops |
| `GET` | `/inventory/batches` | Batch listing | `inventory.view` | 2 Core ops |
| `GET` | `/inventory/batches/{id}` | Batch details | `inventory.view` | 2 Core ops |
| `GET` | `/inventory/transactions` | Stock ledger | `inventory.view` | 2 Core ops |
| `POST` | `/inventory/opening-stock` | Record opening stock 🔁 | `inventory.opening_stock` | 2 Core ops |
| `GET` | `/inventory/adjustments` | List stock adjustments | `inventory.view` | 2 Core ops |
| `POST` | `/inventory/adjustments` | Create stock adjustment 🔁 | `inventory.adjust` | 2 Core ops |
| `GET` | `/inventory/adjustments/{id}` | Get stock adjustment | `inventory.view` | 2 Core ops |
| `POST` | `/inventory/adjustments/{id}/approve` | Approve & post adjustment 🔁 | `inventory.adjust_approve` | 2 Core ops |
| `POST` | `/inventory/adjustments/{id}/reject` | Reject adjustment | `inventory.adjust_approve` | 2 Core ops |
| `GET` | `/inventory/counts` | List stock counts | `inventory.view` | 2 Core ops |
| `POST` | `/inventory/counts` | Start stock count | `inventory.count` | 2 Core ops |
| `GET` | `/inventory/counts/{id}` | Get stock count | `inventory.view` | 2 Core ops |
| `PUT` | `/inventory/counts/{id}/lines` | Enter counted quantities | `inventory.count` | 2 Core ops |
| `POST` | `/inventory/counts/{id}/submit` | Submit count for approval | `inventory.count` | 2 Core ops |
| `POST` | `/inventory/counts/{id}/approve` | Approve & post count variances 🔁 | `inventory.adjust_approve` | 2 Core ops |
| `GET` | `/inventory/reservations` | Active reservations | `inventory.view` | 2 Core ops |
| `GET` | `/inventory/low-stock` | Low-stock items | `inventory.view` | 2 Core ops |
| `GET` | `/inventory/valuation` | Inventory valuation | `inventory.valuation` | 2 Core ops |
| `POST` | `/inventory/transfers` | Create stock transfer 🔁 | `inventory.transfer` | 7 Expansion |
| `GET` | `/inventory/transfers` | List stock transfers | `inventory.view` | 7 Expansion |

## Expiry & Wastage

Expiry monitoring, quarantine, disposal, wastage (PRD §5.4, §9.6)

| Method | Path | Purpose | Permission | Phase |
|---|---|---|---|---|
| `GET` | `/expiry/overview` | Expiry summary | `inventory.view` | 2 Core ops |
| `GET` | `/expiry/upcoming` | Upcoming expiry | `inventory.view` | 2 Core ops |
| `GET` | `/expiry/expired` | Expired stock | `inventory.view` | 2 Core ops |
| `GET` | `/expiry/risk-analysis` | Expiry risk analysis | `inventory.view` | 2 Core ops |
| `POST` | `/expiry/quarantine` | Quarantine batch 🔁 | `inventory.quarantine` | 2 Core ops |
| `POST` | `/expiry/release` | Release batch from quarantine 🔁 | `inventory.quarantine_release` | 2 Core ops |
| `POST` | `/expiry/dispose` | Record disposal 🔁 | `inventory.dispose` | 2 Core ops |
| `GET` | `/wastage` | List wastage records | `wastage.view` | 2 Core ops |
| `POST` | `/wastage` | Record wastage 🔁 | `wastage.record` | 2 Core ops |
| `POST` | `/wastage/{id}/approve` | Approve pending wastage 🔁 | `wastage.approve` | 2 Core ops |
| `POST` | `/wastage/{id}/reject` | Reject pending wastage | `wastage.approve` | 2 Core ops |
| `GET` | `/wastage/report` | Wastage report | `wastage.view` | 2 Core ops |

## Suppliers

Supplier master, items and performance (PRD §5.5, §9.7)

| Method | Path | Purpose | Permission | Phase |
|---|---|---|---|---|
| `GET` | `/suppliers` | List suppliers | `purchase.view` | 2 Core ops |
| `POST` | `/suppliers` | Create supplier | `suppliers.manage` | 2 Core ops |
| `GET` | `/suppliers/{id}` | Get supplier | `purchase.view` | 2 Core ops |
| `PATCH` | `/suppliers/{id}` | Update supplier | `suppliers.manage` | 2 Core ops |
| `GET` | `/suppliers/{id}/items` | Supplier price list | `purchase.view` | 2 Core ops |
| `PUT` | `/suppliers/{id}/items` | Replace supplier price list | `suppliers.manage` | 2 Core ops |
| `GET` | `/suppliers/{id}/ledger` | Supplier statement | `purchase.payables_view` | 2 Core ops |
| `GET` | `/suppliers/{id}/performance` | Supplier delivery & price performance | `purchase.view` | 2 Core ops |

## Purchase

Requisitions, purchase orders, GRN, returns, supplier payments (PRD §9.7, §10.1)

| Method | Path | Purpose | Permission | Phase |
|---|---|---|---|---|
| `GET` | `/purchase/requisitions` | List requisitions | `purchase.view` | 2 Core ops |
| `POST` | `/purchase/requisitions` | Create requisition 🔁 | `purchase.requisition` | 2 Core ops |
| `GET` | `/purchase/requisitions/{id}` | Get requisition | `purchase.view` | 2 Core ops |
| `POST` | `/purchase/requisitions/{id}/submit` | Submit requisition | `purchase.requisition` | 2 Core ops |
| `POST` | `/purchase/requisitions/{id}/approve` | Approve requisition | `purchase.approve` | 2 Core ops |
| `POST` | `/purchase/requisitions/{id}/reject` | Reject requisition | `purchase.approve` | 2 Core ops |
| `POST` | `/purchase/requisitions/{id}/convert` | Convert to purchase orders 🔁 | `purchase.create` | 2 Core ops |
| `GET` | `/purchase/orders` | List purchase orders | `purchase.view` | 2 Core ops |
| `POST` | `/purchase/orders` | Create purchase order 🔁 | `purchase.create` | 2 Core ops |
| `GET` | `/purchase/orders/{id}` | Purchase order details | `purchase.view` | 2 Core ops |
| `PATCH` | `/purchase/orders/{id}` | Update draft purchase order | `purchase.create` | 2 Core ops |
| `POST` | `/purchase/orders/{id}/submit` | Submit for approval | `purchase.create` | 2 Core ops |
| `POST` | `/purchase/orders/{id}/approve` | Approve purchase | `purchase.approve` | 2 Core ops |
| `POST` | `/purchase/orders/{id}/reject` | Reject purchase | `purchase.approve` | 2 Core ops |
| `POST` | `/purchase/orders/{id}/send` | Mark as sent to supplier | `purchase.create` | 2 Core ops |
| `POST` | `/purchase/orders/{id}/cancel` | Cancel purchase order | `purchase.cancel` | 2 Core ops |
| `POST` | `/purchase/orders/{id}/close` | Close short | `purchase.approve` | 2 Core ops |
| `POST` | `/purchase/orders/{id}/receive` | Receive goods / GRN 🔁 | `purchase.receive` | 2 Core ops |
| `POST` | `/purchase/orders/{id}/return` | Supplier return 🔁 | `purchase.return` | 2 Core ops |
| `GET` | `/purchase/grns` | List GRNs | `purchase.view` | 2 Core ops |
| `POST` | `/purchase/grns` | Direct receipt without PO 🔁 | `purchase.receive_without_po` | 2 Core ops |
| `GET` | `/purchase/grns/{id}` | GRN details | `purchase.view` | 2 Core ops |
| `GET` | `/purchase/returns` | List supplier returns | `purchase.view` | 2 Core ops |
| `GET` | `/purchase/supplier-payments` | List supplier payments | `purchase.payables_view` | 2 Core ops |
| `POST` | `/purchase/supplier-payments` | Record supplier payment 🔁 | `purchase.pay` | 2 Core ops |
| `POST` | `/purchase/supplier-payments/{id}/void` | Void supplier payment | `purchase.pay_void` | 2 Core ops |
| `GET` | `/purchase/payables` | Outstanding payables & aging | `purchase.payables_view` | 2 Core ops |
| `GET` | `/purchase/price-history` | Supplier price history | `purchase.view` | 2 Core ops |
| `GET` | `/purchase/reports` | Purchase analytics | `reports.purchase` | 2 Core ops |

## Recipes

Versioned recipes and costing (PRD §5.6, §9.8)

| Method | Path | Purpose | Permission | Phase |
|---|---|---|---|---|
| `GET` | `/recipes` | List recipes | `recipes.view` | 3 Production |
| `POST` | `/recipes` | Create recipe | `recipes.manage` | 3 Production |
| `GET` | `/recipes/{id}` | Get recipe | `recipes.view` | 3 Production |
| `PATCH` | `/recipes/{id}` | Rename / activate / deactivate recipe | `recipes.manage` | 3 Production |
| `GET` | `/recipes/{id}/versions` | List recipe versions | `recipes.view` | 3 Production |
| `POST` | `/recipes/{id}/versions` | Create recipe version | `recipes.manage` | 3 Production |
| `GET` | `/recipes/{id}/versions/{versionId}` | Get recipe version | `recipes.view` | 3 Production |
| `POST` | `/recipes/{id}/versions/{versionId}/activate` | Activate version | `recipes.approve` | 3 Production |
| `GET` | `/recipes/{id}/cost` | Calculate recipe cost | `recipes.view_cost` | 3 Production |

## Production

Production planning, orders and batches (PRD §9.8, §10.2)

| Method | Path | Purpose | Permission | Phase |
|---|---|---|---|---|
| `GET` | `/production/orders` | List production orders | `production.view` | 3 Production |
| `POST` | `/production/orders` | Create production order 🔁 | `production.plan` | 3 Production |
| `GET` | `/production/orders/{id}` | Get production order | `production.view` | 3 Production |
| `PATCH` | `/production/orders/{id}` | Update draft production order | `production.plan` | 3 Production |
| `POST` | `/production/orders/{id}/check-availability` | Check ingredient availability (FEFO) | `production.view` | 3 Production |
| `POST` | `/production/orders/{id}/submit` | Submit for approval | `production.plan` | 3 Production |
| `POST` | `/production/orders/{id}/approve` | Approve production | `production.approve` | 3 Production |
| `POST` | `/production/orders/{id}/start` | Start production 🔁 | `production.execute` | 3 Production |
| `POST` | `/production/orders/{id}/complete` | Complete production 🔁 | `production.execute` | 3 Production |
| `POST` | `/production/orders/{id}/cancel` | Cancel production order | `production.approve` | 3 Production |
| `GET` | `/production/batches` | List production batches | `production.view` | 3 Production |
| `GET` | `/production/batches/{id}` | Get production batch | `production.view` | 3 Production |
| `POST` | `/production/batches/{id}/reverse` | Reverse completed batch 🔁 | `production.reverse` | 3 Production |
| `GET` | `/production/forecast` | Production forecast / suggested plan | `production.view` | 3 Production |
| `GET` | `/production/reports/variance` | Yield & cost variance report | `reports.production` | 3 Production |

## Customers

Profiles, history, credit, loyalty, segments (PRD §5.8, §9.9)

| Method | Path | Purpose | Permission | Phase |
|---|---|---|---|---|
| `GET` | `/customers` | List customers | `customers.view` | 2 Core ops |
| `POST` | `/customers` | Create customer | `customers.manage` | 2 Core ops |
| `GET` | `/customers/lookup` | Find customer by phone | `pos.access` | 2 Core ops |
| `GET` | `/customers/segments` | Customer segments | `customers.insights` | 2 Core ops |
| `GET` | `/customers/{id}` | Get customer | `customers.view` | 2 Core ops |
| `PATCH` | `/customers/{id}` | Update customer | `customers.manage` | 2 Core ops |
| `GET` | `/customers/{id}/history` | Customer purchase history | `customers.view` | 2 Core ops |
| `GET` | `/customers/{id}/ledger` | Customer account statement | `customers.credit_view` | 2 Core ops |
| `POST` | `/customers/{id}/payments` | Collect outstanding dues 🔁 | `sales.collect_payment` | 2 Core ops |
| `GET` | `/customers/{id}/loyalty` | Loyalty transactions | `customers.view` | 2 Core ops |
| `POST` | `/customers/{id}/loyalty/adjust` | Adjust loyalty points 🔁 | `customers.loyalty_adjust` | 2 Core ops |
| `GET` | `/customers/{id}/feedback` | List customer feedback | `customers.view` | 2 Core ops |
| `POST` | `/customers/{id}/feedback` | Record feedback | `customers.manage` | 2 Core ops |

## Finance

Expenses, P&L, cash flow, day close (PRD §5.7, §9.9)

| Method | Path | Purpose | Permission | Phase |
|---|---|---|---|---|
| `GET` | `/expenses` | List expenses | `finance.view` | 4 Finance |
| `POST` | `/expenses` | Create expense 🔁 | `finance.expense_create` | 4 Finance |
| `GET` | `/expenses/{id}` | Get expense | `finance.view` | 4 Finance |
| `PATCH` | `/expenses/{id}` | Update expense | `finance.expense_create` | 4 Finance |
| `POST` | `/expenses/{id}/void` | Void expense | `finance.expense_void` | 4 Finance |
| `GET` | `/finance/profit-loss` | P&L report | `finance.reports` | 4 Finance |
| `GET` | `/finance/cash-flow` | Cash flow | `finance.reports` | 4 Finance |
| `GET` | `/finance/receivables` | Customer receivables & aging | `finance.view` | 4 Finance |
| `GET` | `/finance/gst-summary` | GST summary helper | `finance.reports` | 4 Finance |
| `GET` | `/finance/day-closings` | List day closings | `finance.view` | 4 Finance |
| `POST` | `/finance/day-close` | Close business day 🔁 | `finance.day_close` | 4 Finance |
| `POST` | `/finance/day-closings/{id}/reopen` | Reopen a closed day | `finance.day_reopen` | 4 Finance |

## Dashboard

Owner dashboard (PRD §5.1, §9.3)

| Method | Path | Purpose | Permission | Phase |
|---|---|---|---|---|
| `GET` | `/dashboard/overview` | KPI summary | `dashboard.view` | 4 Finance |
| `GET` | `/dashboard/sales-trend` | Sales chart | `dashboard.view` | 4 Finance |
| `GET` | `/dashboard/profit-trend` | Profit trend | `dashboard.financials` | 4 Finance |
| `GET` | `/dashboard/top-products` | Top products | `dashboard.view` | 4 Finance |
| `GET` | `/dashboard/category-revenue` | Revenue by category | `dashboard.view` | 4 Finance |
| `GET` | `/dashboard/hourly-sales` | Hourly sales | `dashboard.view` | 4 Finance |
| `GET` | `/dashboard/payment-methods` | Payment method split | `dashboard.view` | 4 Finance |
| `GET` | `/dashboard/stock-alerts` | Stock alerts | `dashboard.view` | 4 Finance |
| `GET` | `/dashboard/expiry-alerts` | Expiry alerts | `dashboard.view` | 4 Finance |
| `GET` | `/dashboard/wastage` | Wastage summary | `dashboard.view` | 4 Finance |
| `GET` | `/dashboard/ai-summary` | AI daily summary | `ai.view` | 4 Finance |

## Reports

Cross-module reports and exports (PRD §13.1)

| Method | Path | Purpose | Permission | Phase |
|---|---|---|---|---|
| `GET` | `/reports/product-profitability` | Product contribution & margin | `reports.profitability` | 4 Finance |
| `POST` | `/reports/exports` | Request report export | `reports.export` | 4 Finance |
| `GET` | `/reports/exports/{id}` | Get export status | `reports.export` | 4 Finance |

## AI

AI assistant, recommendations, forecasts and analysis (PRD §6, §7, §9.10). The LLM only calls allow-listed tools, and each tool re-checks the user's permission and branch. Numbers always come from backend calculations.

| Method | Path | Purpose | Permission | Phase |
|---|---|---|---|---|
| `POST` | `/ai/chat` | Ask AI assistant | `ai.chat` | 5 AI |
| `GET` | `/ai/chat/sessions` | List my chat sessions | `ai.chat` | 5 AI |
| `GET` | `/ai/chat/sessions/{id}/messages` | Chat session messages | `ai.chat` | 5 AI |
| `GET` | `/ai/summary` | Business summary | `ai.view` | 5 AI |
| `GET` | `/ai/recommendations` | Recommendation listing | `ai.view` | 5 AI |
| `GET` | `/ai/recommendations/{id}` | Recommendation detail | `ai.view` | 5 AI |
| `POST` | `/ai/recommendations/{id}/accept` | Accept recommendation | `ai.review` | 5 AI |
| `POST` | `/ai/recommendations/{id}/reject` | Reject recommendation | `ai.review` | 5 AI |
| `POST` | `/ai/recommendations/{id}/execute` | Execute approved action 🔁 | `ai.execute` | 5 AI |
| `GET` | `/ai/forecast/demand` | Demand forecast | `ai.view` | 5 AI |
| `GET` | `/ai/forecast/stock` | Stock forecast & purchase suggestion | `ai.view` | 5 AI |
| `GET` | `/ai/forecast/expiry` | Expiry risk forecast | `ai.view` | 5 AI |
| `GET` | `/ai/analysis/profit` | Profit analysis | `ai.financials` | 5 AI |
| `GET` | `/ai/analysis/products` | Product intelligence & new product ideas | `ai.financials` | 6 Growth |
| `POST` | `/ai/feedback` | Submit AI feedback | `ai.view` | 5 AI |
| `GET` | `/ai/performance` | Prediction accuracy & recommendation outcomes | `ai.admin` | 5 AI |

## Notifications

In-app notifications and rules (PRD §12). Real-time push via Socket.IO namespace `/ws`, event `notification`.

| Method | Path | Purpose | Permission | Phase |
|---|---|---|---|---|
| `GET` | `/notifications` | My notifications | — | 2 Core ops |
| `GET` | `/notifications/unread-count` | Unread count | — | 2 Core ops |
| `POST` | `/notifications/{id}/read` | Mark as read | — | 2 Core ops |
| `POST` | `/notifications/read-all` | Mark all as read | — | 2 Core ops |
| `GET` | `/notification-rules` | List notification rules | `settings.view` | 2 Core ops |
| `PATCH` | `/notification-rules/{id}` | Update notification rule | `settings.manage` | 2 Core ops |

## Permission codes

88 permission codes to seed into `permissions`: 83 guard whole endpoints (`x-permission`), and 5 are checked inside business rules (marked ⚙). The role-to-permission matrix is the next Phase-0 deliverable.

- **ai**: `ai.admin`, `ai.chat`, `ai.execute`, `ai.financials`, `ai.review`, `ai.view`
- **audit**: `audit.view`
- **branches**: `branches.manage`
- **catalog**: `catalog.manage`, `catalog.price_change`, `catalog.view`
- **custom_orders**: `custom_orders.cancel`, `custom_orders.manage`, `custom_orders.view`
- **customers**: `customers.credit_view`, `customers.insights`, `customers.loyalty_adjust`, `customers.manage`, `customers.manage_credit` ⚙, `customers.view`
- **dashboard**: `dashboard.financials`, `dashboard.view`
- **finance**: `finance.day_close`, `finance.day_reopen`, `finance.expense_create`, `finance.expense_void`, `finance.manage`, `finance.reports`, `finance.view`, `finance.view_costs` ⚙
- **inventory**: `inventory.adjust`, `inventory.adjust_approve`, `inventory.count`, `inventory.dispose`, `inventory.manage_items`, `inventory.opening_stock`, `inventory.quarantine`, `inventory.quarantine_release`, `inventory.transfer`, `inventory.valuation`, `inventory.view`
- **pos**: `pos.access`, `pos.cash_movement`, `pos.price_override` ⚙, `pos.sessions_view`
- **production**: `production.approve`, `production.execute`, `production.plan`, `production.reverse`, `production.view`
- **purchase**: `purchase.approve`, `purchase.cancel`, `purchase.create`, `purchase.pay`, `purchase.pay_void`, `purchase.payables_view`, `purchase.receive`, `purchase.receive_without_po`, `purchase.requisition`, `purchase.return`, `purchase.view`
- **recipes**: `recipes.approve`, `recipes.manage`, `recipes.view`, `recipes.view_cost`
- **reports**: `reports.export`, `reports.production`, `reports.profitability`, `reports.purchase`, `reports.sales`
- **roles**: `roles.manage`, `roles.view`
- **sales**: `sales.cancel`, `sales.collect_payment`, `sales.create`, `sales.discount_override` ⚙, `sales.refund`, `sales.refund_approve`, `sales.view`, `sales.view_all` ⚙
- **settings**: `settings.manage`, `settings.view`
- **suppliers**: `suppliers.manage`
- **users**: `users.manage`, `users.view`
- **wastage**: `wastage.approve`, `wastage.record`, `wastage.view`
