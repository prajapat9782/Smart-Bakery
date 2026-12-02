# Smart Bakery AI — Navigation, page inventory & wireframes

*Version 0.1 (Phase 0) · 02 Dec 2026 · Baseline: PRD v1.0 §13 + [permission matrix](../rbac/PERMISSION_MATRIX.md) + [API spec](../api/ENDPOINTS.md)*

**Two clients, one API.**

| Client | Who uses it | Tech |
|---|---|---|
| **Web app** (desktop-first) | Owner and manager back-office, POS counter PC, accountant | React + shadcn/ui (PRD §14) |
| **Mobile app** (Android / iOS, also runs on a counter tablet) | Owner on the go, approvals, floor staff (baker, inventory, cashier tablet) | **Flutter** (`apps/mobile`) |

Both clients call the same `/api/v1` endpoints and use the same permission codes. The backend is the authority on access; menus are only hidden for convenience.

The wireframes are **low fidelity**: they show layout, content and behaviour, not final visuals. Sources: [`src/web.html`](src/web.html) and [`src/mobile.html`](src/mobile.html), styled by [`src/kit.css`](src/kit.css). Re-export after editing:

```bash
NODE_PATH=$(npm root -g) node docs/wireframes/tools/export.js docs/wireframes/src/web.html docs/wireframes/web 2
```

```bash
NODE_PATH=$(npm root -g) node docs/wireframes/tools/export.js docs/wireframes/src/mobile.html docs/wireframes/mobile 2
```

---

## 1. Navigation

### 1.1 Web sidebar (PRD §13.1)

Each menu item is shown when the user holds **any** of the listed permissions for the active branch.

| Menu | Sub-pages | Shown with |
|---|---|---|
| Dashboard | Overview, AI summary | `dashboard.view` |
| Sales & POS | New sale (POS), Sales, Held bills, Refunds, Custom orders, Cash sessions | `pos.access`, `sales.view`, `custom_orders.view` |
| Products | Products & variants, Categories, Price history | `catalog.view` |
| Inventory | Stock overview, Items, Batches & expiry, Ledger, Adjustments, Counts, Wastage | `inventory.view`, `wastage.view` |
| Purchase | Suppliers, Requisitions, Purchase orders, GRNs, Returns, Payments, Payables | `purchase.view` |
| Production | Plan, Production orders, Batches, Recipes, Variance | `production.view`, `recipes.view` |
| Customers | Customers, Segments, Loyalty | `customers.view` |
| Finance | P&L, Expenses, Cash flow, Receivables, Day closings, GST summary | `finance.view` |
| Reports | Sales, Inventory, Purchase, Production, Profitability, Exports | any `reports.*` |
| AI Intelligence | Recommendations, Assistant, Forecasts, Profit & product analysis, AI performance | `ai.view`, `ai.chat` |
| Settings | Business, Users, Roles & permissions, Taxes, Units, Payment accounts, Notifications, Printers, Audit log | `settings.view`, `users.view`, `audit.view` |

**Landing page after login:** Cashier → POS. Baker → Production plan. Inventory → Batches & expiry. Purchase manager → Purchase orders. Everyone else → Dashboard.

### 1.2 Mobile bottom navigation (per role)

The bottom bar adapts to the user's main role. **More** always lists every other module the user can access (M11), so the whole system can be managed from the app.

| Role | Tab 1 | Tab 2 | Tab 3 | Tab 4 | Tab 5 |
|---|---|---|---|---|---|
| Owner / Manager | Home | Approvals | Stock | AI | More |
| Accountant | Home | Expenses | Payables | Reports | More |
| Cashier | Sell | Orders | Customers | Session | More |
| Baker | Production | Recipes | Stock | Wastage | More |
| Inventory | Stock | Receive | Expiry | Counts | More |
| Purchase manager | Purchase | Suppliers | Stock | Approvals | More |

---

## 2. Page inventory

**Ph** = PRD delivery phase. **W** = web route. **M** = mobile route (Flutter `go_router`). ✱ = wireframed below.

| # | Page | W | M | Permission | Main API | Ph |
|---|---|---|---|---|---|---|
| 1 | Login / branch picker ✱ | `/login` | `/login` | — | `POST /auth/login`, `GET /auth/me` | 1 |
| 2 | Owner dashboard ✱ | `/` | `/home` | `dashboard.view` | `/dashboard/*` | 4 |
| 3 | POS new sale ✱ | `/pos` | `/sell` | `pos.access` | `/pos/catalog`, `/sales/quote`, `POST /sales` | 2 |
| 4 | Payment & receipt ✱ | modal | sheet | `sales.create` | `POST /sales`, `/sales/{id}/invoice` | 2 |
| 5 | Held bills | `/pos/held` | `/sell/held` | `sales.create` | `GET /sales?status=HELD` | 2 |
| 6 | Cash session open / close | `/pos/session` | `/session` | `pos.access` | `/cash-sessions/*` | 2 |
| 7 | Sales list & detail, refund, cancel | `/sales`, `/sales/:id` | `/sales/:id` | `sales.view` | `/sales/*`, `/refunds/*` | 2 |
| 8 | Custom orders (board + form) | `/custom-orders` | `/orders` | `custom_orders.view` | `/custom-orders/*` | 2 |
| 9 | Products & variants, pricing | `/products` | `/products` | `catalog.view` | `/products/*`, `/variants/*` | 1 |
| 10 | Stock items master | `/inventory/items` | `/stock/items` | `inventory.view` | `/items/*` | 1 |
| 11 | Stock overview | `/inventory` | `/stock` ✱ | `inventory.view` | `/inventory/overview`, `/inventory/items` | 2 |
| 12 | Batches & expiry ✱ | `/inventory/batches` | `/stock/expiry` | `inventory.view` | `/inventory/batches`, `/expiry/*` | 2 |
| 13 | Stock ledger | `/inventory/ledger` | — | `inventory.view` | `/inventory/transactions` | 2 |
| 14 | Adjustments & counts | `/inventory/adjustments`, `/inventory/counts` | `/stock/counts` | `inventory.adjust` / `count` | `/inventory/adjustments`, `/inventory/counts` | 2 |
| 15 | Wastage | `/inventory/wastage` | `/wastage` | `wastage.view` | `/wastage/*` | 2 |
| 16 | Suppliers & price lists | `/purchase/suppliers` | `/suppliers` | `purchase.view` | `/suppliers/*` | 2 |
| 17 | Requisitions | `/purchase/requisitions` | `/purchase/requisitions` | `purchase.view` | `/purchase/requisitions/*` | 2 |
| 18 | Purchase orders | `/purchase/orders` | `/purchase` ✱ M04 | `purchase.view` | `/purchase/orders/*` | 2 |
| 19 | Receive goods (GRN) ✱ | `/purchase/orders/:id/receive` | `/receive/:poId` ✱ | `purchase.receive` | `POST /purchase/orders/{id}/receive` | 2 |
| 20 | Supplier payments & payables | `/purchase/payables` | `/payables` | `purchase.payables_view` | `/purchase/supplier-payments`, `/purchase/payables` | 2 |
| 21 | Recipes & version editor ✱ | `/production/recipes/:id` | `/recipes/:id` | `recipes.view` | `/recipes/*` | 3 |
| 22 | Production plan & batches ✱ | `/production` | `/production` ✱ | `production.view` | `/production/*` | 3 |
| 23 | Customers, history, ledger, loyalty | `/customers` | `/customers` | `customers.view` | `/customers/*` | 2 |
| 24 | Expenses | `/finance/expenses` | `/expenses` | `finance.view` | `/expenses/*` | 4 |
| 25 | P&L, cash flow, GST ✱ | `/finance` | `/finance` | `finance.reports` | `/finance/*` | 4 |
| 26 | Day close | `/finance/day-close` | `/finance/day-close` | `finance.day_close` | `POST /finance/day-close` | 4 |
| 27 | Reports & exports | `/reports/*` | `/reports` | `reports.*` | `/sales/reports/*`, `/reports/*` | 4 |
| 28 | Approvals inbox | (badges in each module) | `/approvals` ✱ | any `*.approve` / `ai.review` | aggregates pending items | 2 |
| 29 | AI recommendations ✱ | `/ai/recommendations` | `/ai/recommendations/:id` ✱ | `ai.view` | `/ai/recommendations/*` | 5 |
| 30 | AI assistant ✱ | `/ai/assistant` | `/ai` ✱ | `ai.chat` | `POST /ai/chat` (SSE) | 5 |
| 31 | Forecasts & analysis | `/ai/forecasts`, `/ai/analysis` | `/ai/forecasts` | `ai.view` / `ai.financials` | `/ai/forecast/*`, `/ai/analysis/*` | 5 |
| 32 | Notifications ✱ | drawer | `/notifications` ✱ | — | `/notifications/*` + Socket.IO | 2 |
| 33 | Settings: users, roles ✱ | `/settings/*` | `/settings` | `settings.view`, `users.view` | `/users`, `/roles`, `/settings` | 1 |
| 34 | Audit log | `/settings/audit` | — | `audit.view` | `/audit-logs` | 1 |

**Every list page** has a search box, filters, server-side pagination, sorting, CSV export (`reports.export`) and the full set of states: loading skeleton, empty state with a primary action, error with retry, and "no permission". These are not drawn separately.

---

## 3. Web wireframes

### W01 · Login
![W01](web/w01-login.png)

### W02 · Owner dashboard
KPI tiles use clearly defined metric names. "Operating result" carries a *partial* badge until all expense categories for the period are recorded, so it is never labelled net profit (PRD §5.1). The AI summary is generated only from verified day-close numbers, and each figure links to its report.
![W02](web/w02-dashboard.png)

### W03 · POS — new sale
Keyboard-first: F2 search, F4 weight entry, F6 hold, F8/F9 cash/UPI, F12 charge. The sidebar collapses to icons to give the counter more space. Totals come from the server (`/sales/quote`).
![W03](web/w03-pos.png)

### W04 · POS — split payment & receipt
Shows the concurrency edge case from PRD §16.4: another counter sold the last units, so the API returns `INSUFFICIENT_STOCK` and the cashier edits the cart. The receipt preview is GST-compliant (HSN, CGST/SGST split) and prints on an 80 mm thermal printer.
![W04](web/w04-payment.png)

### W05 · Inventory — batches & expiry
Expired batches are greyed and can only be disposed. Quarantined batches are blocked from sale and production. "Risk" is the forecast unused quantity before expiry (PRD §5.4 formula).
![W05](web/w05-inventory.png)

### W06 · Purchase — receive goods (GRN)
Partial receipt, rejected quantity with reason, batch and expiry capture (expiry is mandatory for perishables), price-change warning, and a payable with due date.
![W06](web/w06-grn.png)

### W07 · Recipe — version editor & costing
Draft v4 next to active v3. Cost is calculated by the server and shows each ingredient's share, contribution per cake, and the margin change against the active version.
![W07](web/w07-recipe.png)

### W08 · Production — plan & complete batch
The AI-suggested plan shows forecast range, confirmed orders, stock and confidence, and flags ingredient shortages. Completing a batch records actual consumption per FEFO batch and computes the actual unit cost.
![W08](web/w08-production.png)

### W09 · AI — recommendations inbox
Follows the PRD Appendix B card: evidence with sources, recommendation, assumptions, confidence, estimated impact, the proposed action with the permission it needs, accept/reject, and outcome tracking.
![W09](web/w09-ai-reco.png)

### W10 · AI — assistant
Shows which tools were used, the source period, data sufficiency and a link to the report. Suggested prompts come from PRD Appendix A. Feedback buttons write to `ai_feedback`.
![W10](web/w10-ai-chat.png)

### W11 · Finance — P&L
Operational P&L with an explicit "not included" line, a period comparison, a margin bridge, and an AI explanation that links to the profit analysis.
![W11](web/w11-finance.png)

### W12 · Settings — roles & permissions
An editable version of the permission matrix. The Owner column is locked. Changes are reviewed in a diff before saving and recorded in the audit log.
![W12](web/w12-roles.png)

---

## 4. Mobile wireframes (Flutter)

| | | | |
|---|---|---|---|
| **M01 · Login & branch**<br>![M01](mobile/m01-login.png) | **M02 · Home (owner)**<br>![M02](mobile/m02-home.png) | **M03 · Approvals inbox**<br>![M03](mobile/m03-approvals.png) | **M04 · Approve PO**<br>![M04](mobile/m04-po-approve.png) |
| **M05 · Stock & expiry**<br>![M05](mobile/m05-stock.png) | **M06 · Receive goods (scan)**<br>![M06](mobile/m06-receive.png) | **M07 · Production run**<br>![M07](mobile/m07-production.png) | **M08 · AI assistant**<br>![M08](mobile/m08-ai-chat.png) |
| **M09 · Quick sale**<br>![M09](mobile/m09-sell.png) | **M10 · Recommendation**<br>![M10](mobile/m10-reco.png) | **M11 · More (all modules)**<br>![M11](mobile/m11-more.png) | **M12 · Notifications**<br>![M12](mobile/m12-notifications.png) |

Mobile-specific behaviour:

- **Approvals inbox (M03)** combines pending POs, production orders, refunds, adjustments, wastage and AI recommendations into one list. Items the user created are shown but can't be approved (SOD-1).
- **Camera scanning** is used for barcodes at POS and GRN, and for batch labels (`mobile_scanner`). Invoice photos upload through `/attachments`.
- **Biometric unlock (M01)** re-uses the refresh token from secure storage. The password is never stored.
- **Offline:** the app shows cached data with a "last updated" stamp but blocks money and stock writes when offline. Offline POS stays an open decision (PROJECT_REQUIREMENTS §7.2).

---

## 5. Design tokens (shared by web and Flutter)

| Token | Value | Use |
|---|---|---|
| `navy` | `#1E2A44` | Sidebar, app bar on dark surfaces |
| `indigo` (primary) | `#4F46E5` | Primary actions, AI accent |
| `success` | `#16A34A` | Positive change, OK status |
| `warning` | `#EA8A0C` | Warning expiry / low stock / High priority |
| `critical` | `#DC2626` | Expired, critical, destructive |
| `surface` / `surface-alt` | `#FFFFFF` / `#F6F7F9` | Workspace |
| radius | 6 (inputs) · 8 (cards) · 16 (sheets) | |
| type | Inter: 20/700 page title, 14/700 section, 13/400 body, 11 labels | |

The Flutter theme (`apps/mobile/lib/core/theme/app_theme.dart`) implements these tokens.
