# Smart Bakery AI

AI-first bakery operations and business-intelligence platform: POS, inventory with batch/expiry (FEFO), purchasing, recipes and production costing, customers, finance, and an AI layer (forecasting, recommendations, assistant).

Single outlet at launch, multi-branch ready.

## Repository layout

| Path | Contents |
|---|---|
| `docs/` | Phase 0 design: requirements digest, ERD + MySQL schema, OpenAPI contract. Start at [`docs/README.md`](docs/README.md). |

## Stack (PRD v1.0 §14)

React + TypeScript + shadcn/ui (web) · NestJS + TypeORM + MySQL 8 (API) · Redis + BullMQ · Socket.IO · LLM via backend tool-calling · Docker + Nginx.
