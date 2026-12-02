# Smart Bakery AI — Project Requirements & Readiness Document

*Source: Smart Bakery AI Complete Developer PRD v1.0 (02 Dec 2026, 26 pages)*
*Prepared: 02 Dec 2026*

---

## 1. What we are building (one paragraph)

An **AI-first bakery operations + business-intelligence platform** for a single retail bakery outlet (India: Asia/Kolkata, INR, UPI/GST) that must be **multi-branch ready from day one**. It covers the full lifecycle — purchasing raw materials → receiving batches → inventory & expiry (FEFO) → recipes & production → POS sales → customers → expenses/finance → reports — with an AI layer on top that forecasts demand, flags stock/expiry risks, analyses margins, suggests purchases/production/new products, and answers owner questions in plain language.

**Golden rule from the PRD:** deterministic, transactional numbers come first. The LLM only *explains* and *drafts*; it never invents or calculates authoritative financial/inventory figures, and never executes actions without human approval.

---

## 2. Scope at a glance

| In initial scope (build now) | Future scope (design for, don't build) | Out of scope |
|---|---|---|
| Single outlet, users, RBAC | Multiple branches, inter-branch transfers | Factory-grade manufacturing ERP |
| POS, sales, returns, invoices, payments | Centralized purchasing | Franchise management |
| Product catalog, variants, categories, units, taxes | Online ordering, delivery integrations, customer app | Autonomous payments / financial actions |
| Raw material, packaging, semi-finished, finished-goods inventory | WhatsApp / campaigns | Replacing statutory accounting |
| Batch, expiry, FEFO, stock ledger, wastage | Supplier portal, multi-location production | Unreviewed AI pricing/purchasing/production |
| Suppliers, POs, GRN, purchase returns | | |
| Recipes (versioned), production orders/batches, costing | | |
| Customers, loyalty, expenses, P&L summaries, reports | | |
| AI assistant, daily summary, forecasting, recommendations | | |

**Product categories:** cakes, pastries, cookies, bread, patties, pizza, cold drinks, coffee/tea, burgers/sandwiches. Each product has a configurable **type** (`PURCHASED`, `MANUFACTURED`, `PREPARED_ON_DEMAND`, `SERVICE`) and **inventory policy** (`BATCH_TRACKED`, `NON_BATCH`, `NO_INVENTORY`).

---

## 3. Users & roles (7)

Owner/Super Admin · Manager · Cashier · Baker/Production Staff · Inventory Staff · Purchase Manager · Accountant.
RBAC is **enforced in the backend** (guards/policies), and role assignment is **branch-scoped** (`user_roles.branch_id`).

---

## 4. Functional modules (what has to work)

| # | Module | Key must-haves |
|---|---|---|
| 1 | **Owner Dashboard** | KPI cards (sales, gross profit, operating result, orders, AOV, inventory value, wastage, purchases, outstanding balances, expiry-risk value), charts, AI daily summary, filters. Never label "net profit" unless all costs included. |
| 2 | **POS & Sales** | Fast search, barcode, variants, weight-based billing, custom cake orders, hold/resume, discounts, taxes, cash/UPI/card/split/credit, invoice print, refunds/cancel, cashier shifts. **No overselling** (row locks), **atomic** sale+payment+stock, **idempotency keys**, reversals not deletes. |
| 3 | **Inventory** | Raw / semi-finished / finished / packaging; batch-level ledger; reservations; reconciliation; min/max/reorder/safety stock; unit conversions (kg↔g, L↔ml only). Every quantity change = an immutable ledger entry. |
| 4 | **Expiry & Wastage** | Mfg/expiry dates, warning/critical windows, **block expired/quarantined stock** from sale & production, expiry-risk analysis, wastage records with reason/cost/user. |
| 5 | **Purchase & Suppliers** | Supplier master, price history, requisition → (AI draft) → PO → approval → partial GRN (accepted/rejected qty, batch, expiry) → supplier returns → payments & balances. |
| 6 | **Recipes & Production** | Versioned recipes with yield & wastage %, production orders (approval), batches with actual consumption/output/costs, variance reporting, cost snapshots retained historically. |
| 7 | **Finance** | Sales, purchases, expenses (categories), payables/receivables, cash/bank, daily summaries, cash flow, product contribution & margin. Double-entry journal deferred to finance phase. |
| 8 | **Customers** | Profile, history, lifetime spend, favourites, feedback, birthdays (opt-in), loyalty points, segments, marketing consent. |
| 9 | **AI Intelligence** | Stock intelligence, expiry intelligence, demand forecast (7/15/30 days), profit optimisation, new-product ideas, AI assistant, recommendation lifecycle. |
| 10 | **Notifications** | In-app first: low stock, expiry, PO approvals/overdue, material shortage, wastage/cost variance, sales drop, margin decrease, supplier dues. Configurable thresholds. |
| 11 | **Reports & Settings** | Sales/inventory/purchase/production/profitability reports with export; users, roles, taxes, units, business config. |

### Key formulas defined in the PRD
```
Net Sales          = Gross Sales − Discounts − Returns
Gross Profit       = Net Sales − COGS
Operating Profit   = Gross Profit − Operating Expenses
Recipe Cost        = Σ (ingredient qty × unit cost)   (+ labour/packaging/energy/wastage for actual)
Reorder Point      = Lead-time Demand + Safety Stock
Suggested Purchase = Forecast Demand + Safety Stock − Usable/Incoming Stock (timing & reservations handled)
Expiry Risk Qty    = max(0, usable batch qty − forecast consumption before expiry)
```
Inventory valuation: **weighted average** initially, with batch-level cost traceability retained.

---

## 5. AI layer — what we need

**Architecture (5 layers):** MySQL transactions → analytics/calculation engine → predictive models → generative AI (LLM) → approval/action layer.

**LLM tool allowlist (only these, each re-checks user/role/branch):**
`get_sales_summary, get_product_performance, get_inventory_status, get_expiry_risks, get_purchase_history, get_supplier_prices, get_recipe_cost, get_profitability_report, get_demand_forecast, get_wastage_report, get_customer_segments` (read-only) + `create_purchase_draft, create_production_draft` (draft-only, approval required).

**Forecasting:** start with moving averages, weekday baselines, exponential smoothing. Add seasonal/gradient-boosting only when data volume justifies it. Show confidence ranges and "low confidence" for new bakery data. Evaluate with MAE, WAPE, bias.

**Recommendation lifecycle:** detect → evidence → impact & confidence → priority (Critical/High/Medium/Low) → owner accepts/rejects → draft → approved execution → measure actual vs expected → feedback. Statuses: `PENDING, ACCEPTED, REJECTED, IN_PROGRESS, COMPLETED, EXPIRED` (immutable history).

**Safety:** no DB credentials/raw SQL to LLM, structured I/O, treat LLM output as untrusted, state when data is insufficient, never recommend selling expired/unsafe goods, log evidence/model version/confidence.

---

## 6. Technology stack (fixed by PRD)

| Layer | Technology |
|---|---|
| Frontend | React + TypeScript SPA, Tailwind CSS, **shadcn/ui**, TanStack Query, Recharts |
| Mobile app | **Flutter** (Android / iOS), same API and permissions. Added on owner request, 02 Dec 2026 (`apps/mobile`) |
| Backend | **NestJS** + TypeScript, modular monolith, REST `/api/v1` |
| Database | **MySQL 8+**, **TypeORM** migrations, UUID PKs, DECIMAL(14,2) money, UTC storage |
| Jobs / cache | Redis + BullMQ |
| Realtime | Socket.IO (notifications, live updates) |
| AI | LLM API called only from backend (tool-calling) |
| Forecasting | Python + FastAPI microservice *only if justified* (start in Node/SQL) |
| Storage | S3-compatible object storage (images, invoices, attachments) |
| Deployment | Docker + Nginx, environment-based |

UI direction: premium enterprise SaaS, dark navy/slate sidebar, light workspace, indigo primary, green/orange/red status, responsive, keyboard-friendly POS.

---

## 7. What we NEED — checklist

### 7.1 Decisions to get from the bakery owner (blocking — PRD Appendix C)
- [ ] **GST configuration**: GSTIN, tax slabs per category (e.g. 5%/18%), inclusive vs exclusive pricing, HSN/SAC codes, invoice format requirements (B2C / B2B).
- [ ] **Credit sales** / customer dues allowed? Credit limits?
- [ ] **Payments**: cash, UPI (static QR or gateway like Razorpay/PhonePe/Paytm?), card (which POS terminal?). Integrated or record-only?
- [ ] **Shelf-life & storage policy** per product and ingredient; warning/critical windows.
- [ ] **Recipes**: actual recipes, units, yields, standard loss %, how labour/energy are allocated.
- [ ] **Inventory valuation / accounting treatment** (confirm weighted average).
- [ ] **Suppliers**: list, MOQs, pack sizes, lead times, payment terms.
- [ ] **Business hours** (drives "business day closing" and AI daily summary timing).
- [ ] **Invoice numbering format**, receipt printer model (58/80mm thermal?), barcode scanner, weighing scale integration.
- [ ] **Data retention, backup frequency, hosting budget**.
- [ ] **Master data**: product list with variants & prices, categories, existing customer list, opening stock.
- [ ] **Approval thresholds**: who approves POs, production, stock adjustments, refunds, discounts above X%.

### 7.2 Technical decisions we must make
- [ ] **LLM provider & model** (tool calling + streaming; data-residency/privacy check). Budget per month.
- [ ] **Hosting**: VPS (DigitalOcean/AWS Lightsail/Hetzner/AWS Mumbai region) vs managed (AWS RDS MySQL + ElastiCache). India region recommended for latency.
- [ ] **Object storage**: AWS S3 / Cloudflare R2 / MinIO self-hosted.
- [ ] **Auth**: JWT access + refresh in HttpOnly cookies (as specified) — token rotation & revocation store (Redis).
- [ ] **Monorepo layout** (e.g. pnpm workspaces / Nx: `apps/web`, `apps/api`, `packages/shared-types`).
- [ ] **Offline POS?** Not in PRD — but bakeries lose internet. Decide whether POS needs offline mode (major impact).
- [ ] **Thermal printing approach**: browser print (ESC/POS via QZ Tray / WebUSB) vs PDF.
- [ ] **Error tracking/monitoring**: Sentry, uptime monitoring, log aggregation.
- [ ] **CI/CD**: GitHub Actions → Docker registry → server.

### 7.3 Accounts / infrastructure to procure
- [ ] Git repository (GitHub) + CI
- [ ] Cloud server(s) or managed MySQL 8 + Redis
- [ ] Object storage bucket
- [ ] Domain + SSL (Let's Encrypt via Nginx)
- [ ] LLM API key (stored in secrets manager, never in code)
- [ ] Payment gateway account (if UPI/card integration is required)
- [ ] Email/SMS provider (later — notifications phase)
- [ ] Hardware: POS terminal/PC or tablet, thermal printer, barcode scanner, cash drawer, optional weighing scale

### 7.4 Team / roles (suggested)
- Tech lead / backend (NestJS, MySQL, transactions & concurrency)
- Frontend dev (React, shadcn, POS UX)
- AI/data engineer (forecasting, LLM tool orchestration, evaluation) — needed from Phase 5
- QA (manual + automated; edge cases in §16.4)
- Product owner from bakery side for rule confirmation and UAT

---

## 8. Gaps / issues found in the PRD (to resolve before ERD)

The PRD is solid but its schema and API catalog are a **baseline**; these are missing or ambiguous:

**Schema gaps**
1. Tables listed but **fields not defined**: `categories`, `suppliers`, `customers`, `stock_reservations`, `cash_sessions`, `customer_transactions`, `wastage_records`, `notifications`, `audit_logs`, `refunds` items.
2. **Missing tables entirely**: `tax_categories`/tax rates, `custom_orders` (cake design, message, flavour, pickup date, advance), `purchase_requisitions`, `purchase_returns` (+ items), `refund_items` (partial refunds), `supplier_products` / price lists, `price_history`, `loyalty_ledger`, `expense_categories`, `idempotency_keys`, `refresh_tokens`/sessions, `settings`, `invoice_sequences` (per branch), `attachments`, `ai_chat_sessions/messages`, `notification_rules`, `packaging_items` / semi-finished item master.
3. `inventory_batches.item_type + item_id` is polymorphic (no real FK). Decide: single `items` master table (recommended) vs polymorphic with application-level integrity.
4. Most tables lack `branch_id`, `updated_at`, `deleted_at`, `version` (optimistic locking) — add consistently.
5. `raw_materials` has `category_id` but no raw-material category table is defined.
6. Recipes link to `product_variant_id` only — semi-finished goods (cream, dough, fillings) also need recipes.

**API gaps** (no endpoints listed for): branches, units/conversions, tax config, settings, wastage entry, cash sessions (open/close), custom cake orders, hold/resume bills, purchase requisitions, supplier payments, loyalty, notifications, audit log viewing, report exports, file uploads.

**Product/UX gaps**
- Offline POS behaviour not specified.
- Wireframes not provided — PRD expects developer to prepare them.
- Report list (exact reports, columns, export formats) not specified.
- Permission matrix (role × action) not provided — developer deliverable.

---

## 9. Delivery plan (per PRD §17 & §20)

**Phase 0 — Design (do before coding; PRD explicitly forbids "generate everything at once")**
1. Full ERD (columns, keys, cardinality, indexes, constraints)
2. NestJS module architecture + permission matrix
3. OpenAPI contract
4. Navigation, page inventory, wireframes
5. Confirm inventory/FEFO/costing/tax/accounting rules with owner (§7.1)

| Phase | Priority | Scope |
|---|---|---|
| 1. Foundation | P0 | Repo, Docker, CI, auth, RBAC, branch-ready DB, products, categories, units, taxes, audit log |
| 2. Core operations | P0 | POS, sales, payments, refunds, suppliers, PO/GRN, inventory ledger, batches, FEFO, expiry |
| 3. Bakery production | P0 | Recipes (versioned), production orders/batches, consumption/output, wastage, costing |
| 4. Finance & reporting | P1 | Expenses, payments, P&L, cash flow, sales/product profitability reports |
| 5. AI intelligence | P1 | Assistant (tool-calling), daily summary, stock/expiry suggestions, demand forecast, profit analysis |
| 6. Growth intelligence | P2 | Customer insights, loyalty, segments, experiments, recommendation performance |
| 7. Expansion | P3 | Multi-branch, transfers, online orders, mobile, WhatsApp |

**Every phase delivers:** source code + reviewed PRs, migrations + ERD update, API docs with samples, screens + permission matrix, unit & integration test results, deployment docs, backup/restore instructions, completion report with known limitations. *A phase is done only when backend + frontend + DB workflows + tests work together.*

**Background jobs (BullMQ):** stock monitor (30 min + event), expiry monitor (daily + event), demand forecast (daily), purchase & production recommendations (daily/on demand), sales analytics (hourly/event), AI daily summary (after closing), supplier payment reminders (daily), recommendation evaluation (daily/weekly), DB backup (daily).

---

## 10. Quality bar

**Performance targets (P95):** API < 500 ms · dashboard < 2 s · POS transaction < 1 s · product search < 300 ms · heavy reports async · zero overselling.

**Security:** password hashing, secure cookies, session expiry/logout invalidation, backend RBAC + branch isolation, validation, SQL-injection protection, rate limiting, safe file uploads, secrets management, audit logs for stock/price/payment/purchase/recipe/permission changes, AI tool authorisation on every call, tested backups.

**Must-test edge cases:** two cashiers selling the last unit simultaneously; duplicate sale/payment requests; partial GRN with rejections; production consuming multiple batches; cancellation after stock deduction; expired/quarantined batch picked for production; recipe edited after historical sales; server crash mid-sale/GRN; refunds of damaged/unsafe goods.

**Go-live acceptance:** owner manages users · cashier prints invoices · variants & pricing correct · PO + partial GRN correct · all movements update inventory · FEFO & expiry work · expired stock blocked · recipe/production costs correct · wastage in reports · contribution margin accurate · reports reconcile · AI recommendations traceable with uncertainty · forecasts show sufficiency & accuracy · actions require authorisation · critical actions logged · backup/restore tested.

---

## 11. Recommended immediate next steps

1. Send the **owner questionnaire** (§7.1) and collect master data (products, prices, recipes, suppliers, opening stock).
2. Decide the open **technical choices** (§7.2) — especially LLM provider, hosting, offline POS.
3. Resolve the **schema/API gaps** (§8) and produce the ERD + OpenAPI spec + permission matrix + wireframes (Phase 0).
4. Scaffold the monorepo (React + NestJS + MySQL + Redis in Docker Compose) and start Phase 1.
