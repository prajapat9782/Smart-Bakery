# Smart Bakery AI

AI-first bakery operations and business-intelligence platform: POS, inventory with batch/expiry (FEFO), purchasing, recipes and production costing, customers, finance, and an AI layer (forecasting, recommendations, assistant).

Single outlet at launch, multi-branch ready.

## Repository layout

| Path | Contents |
|---|---|
| [`docs/`](docs/README.md) | Phase 0 design: requirements, ERD + MySQL schema, OpenAPI contract, role × permission matrix, wireframes |
| [`apps/mobile/`](apps/mobile/README.md) | **Flutter app** (Android / iOS / web) for owners, managers and floor staff. Runs today in demo mode. |
| [`apps/api/`](apps/api/README.md) | **NestJS API**: Phase 1 done (auth, roles & permissions, branches, settings, catalog, items, audit). Runs on XAMPP (MariaDB) or MySQL 8. |
| `apps/web/` | React web app (phase 1, not started) |

## Stack

| Layer | Technology |
|---|---|
| Mobile app | Flutter 3.50 · Riverpod · go_router · Dio |
| Web app | React + TypeScript + Tailwind + shadcn/ui (PRD §14) |
| API | NestJS + TypeORM + MySQL 8, REST `/api/v1` |
| Jobs / realtime | Redis + BullMQ · Socket.IO |
| AI | LLM through backend tool-calling; forecasting service |
| Deploy | Docker + Nginx |

## Quick start

API on XAMPP: follow [apps/api/README.md](apps/api/README.md) (start MySQL in XAMPP → `npm install` → `npm run db:setup` → `npm run start:dev`).

Mobile demo (no backend needed):

```bash
cd apps/mobile && flutter pub get && flutter run
```

Sign in with any demo role (password `demo1234`) to see that role's tabs and permissions.
