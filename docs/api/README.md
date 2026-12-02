# Smart Bakery AI — API Specification

*Version 0.1.0 (Phase 0 design draft) · 02 Dec 2026 · Baseline: Developer PRD v1.0 §9*

| File | What it is |
|---|---|
| [`openapi.yaml`](./openapi.yaml) | **Source contract.** OpenAPI 3.1, **248 operations / 201 paths / 204 schemas**. Lints clean with Redocly's recommended ruleset. Generated, so don't edit by hand. |
| [`api-reference.html`](./api-reference.html) | Browsable reference (Redoc), single self-contained file. Open it in a browser. |
| [`ENDPOINTS.md`](./ENDPOINTS.md) | One-page catalog: every endpoint with its permission and delivery phase, plus the 88 permission codes. |
| [`tools/build_openapi.py`](./tools/build_openapi.py) | Builder that produces `openapi.yaml`. Edit this file, then regenerate. |
| [`tools/gen_endpoints.py`](./tools/gen_endpoints.py) | Produces `ENDPOINTS.md` from the spec. |

```bash
python3 docs/api/tools/build_openapi.py > docs/api/openapi.yaml
```

```bash
python3 docs/api/tools/gen_endpoints.py docs/api/openapi.yaml > docs/api/ENDPOINTS.md
```

```bash
npx @redocly/cli lint docs/api/openapi.yaml
```

```bash
npx @redocly/cli build-docs docs/api/openapi.yaml -o docs/api/api-reference.html
```

In the NestJS app the spec should later be **checked against the code**: either generate DTO types from it (`openapi-typescript`) or diff it against `@nestjs/swagger` output in CI.

---

## 1. Coverage vs the PRD

All **94** endpoints listed in PRD §9.2–9.10 are included **with the same paths** (verified by script). Added to close the gaps found in the requirements review:

| Area | Added endpoints |
|---|---|
| Auth | `pin-login` (cashier switch), `change-password` |
| Admin | `/branches`, `/settings`, `/units`, `/unit-conversions`, `/tax-categories`, `/payment-accounts`, `/attachments`, `/audit-logs`, user role assignment, role permissions |
| Items | `/items` master (raw / packaging / semi-finished / finished) and per-branch reorder settings |
| POS | `/pos/catalog`, `/variants/lookup` (barcode), `/cash-sessions` open / move / close, `/sales/quote`, held bills (`/sales/{id}/complete`, `/discard`) |
| Sales | refund approval flow, hourly report, invoice as JSON / PDF / ESC-POS |
| Custom orders | full lifecycle: enquiry → confirm (advance) → production → ready → deliver (invoice) / cancel |
| Inventory | opening stock, adjustment approval, physical stock counts, reservations, release from quarantine |
| Wastage | `/wastage` CRUD and report |
| Purchase | requisitions (incl. AI-sourced) → convert to POs, submit / reject / send / cancel / close-short, direct GRN, supplier price lists, payments with allocation, payables aging, supplier statement and performance |
| Recipes / production | version activation, availability check, cancel, batch reversal, variance report |
| Customers | phone lookup, account ledger, due collection, loyalty, feedback |
| Finance | receivables, GST summary, day close / reopen |
| Dashboard / reports | category revenue, hourly sales, payment-method split, product profitability, async exports |
| AI | chat sessions / history, SSE streaming, product intelligence and new-product ideas |
| Notifications | inbox, unread count, mark read, configurable rules |

---

## 2. Conventions (summary; full text in the spec's `info.description`)

- **Envelope**: `{ success, message?, data, meta? }`. Errors: `{ success:false, message, errorCode, details[], requestId }`.
- **Money and quantities are strings** (`"1250.00"`, `"0.5000"`) so JavaScript floats never round them. The frontend displays them; it never calculates authoritative totals. `POST /sales/quote` prices the cart on the server.
- **Branch**: the `X-Branch-Id` header on every branch-scoped call. The guard checks `user_roles` for that branch.
- **Permissions**: each operation has `x-permission`. NestJS: a `@RequirePermission('sales.refund')` decorator + `PermissionsGuard` + `BranchGuard`. Row-level scoping (e.g. cashiers see only their own sales) happens in the service layer.
- **Delivery phase**: each operation has `x-phase` (1–7) so the team can filter the spec per milestone.

---

## 3. Authentication flow

```mermaid
sequenceDiagram
    participant SPA
    participant API
    participant Redis
    SPA->>API: POST /auth/login {login, password}
    API->>API: argon2id verify, lockout check
    API-->>SPA: 200 CurrentUser + Set-Cookie sb_at (15m), sb_rt (7d, path=/api/v1/auth), sb_csrf
    SPA->>API: GET /dashboard/overview (cookie sb_at, X-Branch-Id)
    API-->>SPA: 200
    Note over SPA,API: access token expires
    SPA->>API: any call
    API-->>SPA: 401 TOKEN_EXPIRED
    SPA->>API: POST /auth/refresh (cookie sb_rt)
    API->>Redis: rotate token, detect reuse (family)
    API-->>SPA: 200 + new cookies
    SPA->>API: retry original call
```

- **Mobile (Flutter) uses token mode** instead of cookies: it sends `X-Client-Type: mobile` on `/auth/login` and `/auth/refresh`, receives `tokens` in the body, and sends `Authorization: Bearer <accessToken>`. The refresh token is kept only in Keychain/Keystore. Rotation and reuse detection are the same as on the web. See `apps/mobile/lib/core/network/api_client.dart`.
- Cookies are `HttpOnly; Secure; SameSite=Strict`. CSRF uses the double-submit pattern: the `X-CSRF-Token` header must equal the `sb_csrf` cookie on non-GET requests.
- Reusing an already-rotated refresh token revokes the whole family (theft detection).
- Logout, password change and user deactivation revoke sessions. Access JWTs carry a `sessionVersion` checked against Redis, so revocation takes effect immediately.

---

## 4. Error codes → HTTP status

| HTTP | `errorCode` | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | DTO validation (class-validator). `details[]` has `field` + `message`. |
| 401 | `UNAUTHENTICATED`, `INVALID_CREDENTIALS`, `TOKEN_EXPIRED`, `ACCOUNT_LOCKED` | Auth |
| 403 | `FORBIDDEN`, `BRANCH_ACCESS_DENIED`, `SELF_APPROVAL_NOT_ALLOWED`, `AI_ACTION_NOT_ALLOWED` | RBAC / segregation of duties |
| 404 | `NOT_FOUND` | Missing, or outside the caller's branch (never reveal existence) |
| 409 | `VERSION_CONFLICT`, `INVALID_STATE_TRANSITION`, `DUPLICATE`, `CONFLICT`, `IDEMPOTENCY_IN_PROGRESS`, `CASH_SESSION_ALREADY_OPEN` | Concurrency / state |
| 422 | `INSUFFICIENT_STOCK`, `BATCH_EXPIRED`, `BATCH_QUARANTINED`, `PRODUCT_NOT_SELLABLE`, `UNIT_CONVERSION_NOT_FOUND`, `PAYMENT_MISMATCH`, `CREDIT_NOT_ALLOWED`, `CREDIT_LIMIT_EXCEEDED`, `DISCOUNT_LIMIT_EXCEEDED`, `CASH_SESSION_REQUIRED`, `REFUND_EXCEEDS_SALE`, `CANCELLATION_WINDOW_CLOSED`, `DUPLICATE_SUPPLIER_INVOICE`, `RECEIPT_EXCEEDS_ORDER`, `RECIPE_VERSION_LOCKED`, `RECIPE_NOT_ACTIVE`, `APPROVAL_REQUIRED`, `PERIOD_LOCKED`, `FILE_REJECTED`, `INSUFFICIENT_DATA`, `RECOMMENDATION_EXPIRED`, `IDEMPOTENCY_KEY_REUSED`, `IDEMPOTENCY_KEY_REQUIRED` | Business rules |
| 429 | `RATE_LIMITED` | `Retry-After` header |
| 503 | `AI_PROVIDER_UNAVAILABLE` | LLM down. Non-AI features keep working. |
| 500 | `INTERNAL_ERROR` | Unexpected. The message is generic; details stay in the logs under `requestId`. |

---

## 5. Idempotency (PRD §5.2 rule 6)

Required on every POST that creates money or stock effects: sales, payments, refunds, cancel, cash sessions, GRN / receive, returns, supplier payments, adjustments, wastage, disposal, production start / complete / reverse, custom-order confirm / deliver, day close, AI execute (marked 🔁 in `ENDPOINTS.md`).

1. The client generates a UUID **per user action** (not per retry) and reuses it on network retries.
2. The server inserts `idempotency_keys(user, key, request_hash, IN_PROGRESS)` in its own transaction. A unique-key violation means the same request is either already done or still running.
3. **Done** with the same hash: replay the stored status and body. **Different hash**: 422 `IDEMPOTENCY_KEY_REUSED`. **In progress**: 409 `IDEMPOTENCY_IN_PROGRESS`.
4. Keys expire after 24 h (cleanup job).

This is what makes "duplicate sale request / duplicate payment" (PRD §16.4) safe.

---

## 6. AI tool contract (PRD §6.8)

The LLM never sees SQL or credentials. `POST /ai/chat` runs a tool-calling loop on the backend. Each tool has a strict JSON-schema input (zod/class-validator) and runs **with the caller's identity**, so the same permission and branch checks apply as on the REST endpoint. Every call is logged to `ai_tool_invocations`.

| LLM tool | Backed by service (same logic as endpoint) | Permission checked | Type |
|---|---|---|---|
| `get_sales_summary` | `/sales/reports/daily`, `/dashboard/sales-trend` | `reports.sales` | read |
| `get_product_performance` | `/sales/reports/product-wise`, `/dashboard/top-products` | `reports.sales` | read |
| `get_inventory_status` | `/inventory/items`, `/inventory/low-stock` | `inventory.view` | read |
| `get_expiry_risks` | `/expiry/risk-analysis` | `inventory.view` | read |
| `get_purchase_history` | `/purchase/orders`, `/purchase/reports` | `purchase.view` | read |
| `get_supplier_prices` | `/purchase/price-history`, `/suppliers/{id}/items` | `purchase.view` | read |
| `get_recipe_cost` | `/recipes/{id}/cost` | `recipes.view_cost` | read |
| `get_profitability_report` | `/reports/product-profitability`, `/finance/profit-loss` | `reports.profitability` | read |
| `get_demand_forecast` | `/ai/forecast/demand` | `ai.view` | read |
| `get_wastage_report` | `/wastage/report` | `wastage.view` | read |
| `get_customer_segments` | `/customers/segments` | `customers.insights` | read |
| `create_purchase_draft` | creates a **PENDING** `ai_recommendation` (type PURCHASE) | `purchase.requisition` | draft |
| `create_production_draft` | creates a **PENDING** `ai_recommendation` (type PRODUCTION) | `production.plan` | draft |

Rules enforced in code, not just in the prompt:

- Tool output carries `{period, metric, value, source}`. The answer's `sources[]` and `sourcePeriod` are built from tool results. A post-check rejects answers whose numbers don't appear in the tool outputs (hallucination guard, PRD §16.3).
- Draft tools only create recommendations. Turning one into a real document requires `POST /ai/recommendations/{id}/accept` then `/execute` by a user holding the target permission. Even then it creates a **DRAFT** requisition or production order that goes through normal approval.
- No tool can price, pay, approve, or sell or use expired, quarantined or unsafe stock.
- When a tool reports insufficient history, the answer must set `dataSufficiency` to INSUFFICIENT or LOW and say so.

**Streaming:** with `Accept: text/event-stream`, `/ai/chat` emits SSE events: `token` (text delta), `tool_call` (`{name, status}` for "checking wastage report…" UI), `answer` (final `AiChatAnswer` JSON) and `error`.

---

## 7. Realtime (Socket.IO)

Namespace `/ws`, authenticated with the same cookie. The client joins rooms `branch:<id>` and `user:<id>`.

| Event | Payload | Emitted when |
|---|---|---|
| `notification` | `Notification` | New notification for the user |
| `stock.changed` | `{itemId, availableQty}` | After commit of any stock movement (refreshes the POS catalog cache) |
| `sale.completed` | `{saleId, netSales}` | Live dashboard tick |
| `recommendation.created` | `{id, priority, title}` | New HIGH or CRITICAL recommendation |
| `export.ready` | `{exportId, downloadUrl}` | Async report export finished |

---

## 8. Background jobs → endpoints they feed (PRD §11)

| Job (BullMQ) | Schedule | Writes | Read via |
|---|---|---|---|
| stock-monitor | every 30 min + on stock events | notifications, ai_recommendations(PURCHASE) | `/inventory/low-stock`, `/ai/forecast/stock` |
| expiry-monitor | daily 05:00 IST + on GRN/production | batch status EXPIRED, notifications | `/expiry/*` |
| demand-forecast | daily after day close | forecast_runs, demand_forecasts | `/ai/forecast/demand`, `/production/forecast` |
| purchase / production recommendations | daily + on demand | ai_recommendations | `/ai/recommendations` |
| sales-analytics | hourly + on sale | daily_item_sales | `/dashboard/*` |
| ai-daily-summary | after `POST /finance/day-close` | ai_daily_summaries | `/dashboard/ai-summary` |
| supplier-payment-reminders | daily | notifications | `/purchase/payables` |
| recommendation-evaluation | daily / weekly | ai_recommendations.actual_impact, ai_prediction_logs.actual_result | `/ai/performance` |
| ledger-reconciliation | nightly | alerts on drift between `stock_balances` and the ledger | — |
| db-backup | daily with retention | — | — |

Stock and money state is always updated **synchronously** in the request transaction. Jobs only do alerts, analytics and predictions (PRD §11).
